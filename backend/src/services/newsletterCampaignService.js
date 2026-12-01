/**
 * Newsletter campaigns: content preparation, preview, test sends and the batch sender.
 *
 * Sending: recipients are snapshotted when "send" is confirmed, then sent in batches of
 * up to 100 with Resend's batch API. Right before each batch every recipient's current
 * status is re-checked, so someone who unsubscribed meanwhile is skipped. Rows are marked
 * 'sending' before the API call and 'unknown' after a crash, so nobody gets a duplicate.
 */
const { Resend } = require('resend');
const databaseController = require('../controllers/databaseController');
const campaigns = require('../controllers/newsletterCampaignsController');
const { renderCampaignEmail, UNSUBSCRIBE_PLACEHOLDER } = require('../utils/campaignEmail');
const { emailSafeImageUrl } = require('../utils/emailSafeImage');
const { computeProductPricing } = require('../utils/productPricing');
const { getProductSlug } = require('../utils/productSlug');
const { getStorageUrl } = require('../utils/storageUtils');
const { siteOrigin, apiOrigin } = require('./newsletterService');

const BATCH_SIZE = 100;
const BATCH_PAUSE_MS = 700; // Resend allows a few requests per second
const MAX_BATCH_RETRIES = 3;
const AD_PREFIX = 'פרסומת | ';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function config() {
    const name = (process.env.NEWSLETTER_FROM_NAME || process.env.RESEND_FROM_NAME || 'חנות המקדש').trim();
    const email = (process.env.NEWSLETTER_FROM_EMAIL || 'news@bmikdash.com').trim();
    return {
        apiKey: (process.env.RESEND_API_KEY || '').trim(),
        from: name ? `${name} <${email}>` : email,
        replyTo: (process.env.NEWSLETTER_REPLY_TO || 'hamikdash.today@gmail.com').trim(),
        // Resend free plan: 100 emails/day (order emails count too)
        dailyLimit: Number.parseInt(process.env.NEWSLETTER_DAILY_LIMIT || '100', 10) || 0
    };
}

let resendClient = null;
function resend() {
    const { apiKey } = config();
    if (!apiKey) throw Object.assign(new Error('RESEND_API_KEY is not set'), { code: 'not_configured' });
    if (!resendClient) resendClient = new Resend(apiKey);
    return resendClient;
}

function emailSubject(campaign) {
    const subject = String(campaign.subject || '').trim();
    return campaign.mark_as_ad && !subject.startsWith('פרסומת') ? `${AD_PREFIX}${subject}` : subject;
}

/**
 * Campaign links must always reach the live API, even when a campaign is sent from a
 * local admin (local .env uses the live database, so recipients are real people).
 */
function linkApiOrigin() {
    if (process.env.NEWSLETTER_LINK_ORIGIN) return String(process.env.NEWSLETTER_LINK_ORIGIN).replace(/\/$/, '');
    return process.env.NODE_ENV === 'production' ? apiOrigin() : 'https://api.bmikdash.com';
}

function unsubscribeUrl(token) {
    return `${linkApiOrigin()}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
}

/**
 * Fill server-side data into the content: product cards are always rebuilt from the
 * database (never trusted from the client) and WebP images get their JPG/PNG sibling.
 */
async function prepareContent(content) {
    const blocks = Array.isArray(content?.blocks) ? content.blocks : [];
    const needsProducts = blocks.some((b) => b?.type === 'product' && b.productId);
    let products = [];
    if (needsProducts) {
        try {
            products = await databaseController.getAllProducts();
        } catch (err) {
            console.error('Campaign products fetch failed:', err?.message || err);
        }
    }
    const origin = siteOrigin();

    const prepared = await Promise.all(blocks.map(async (block) => {
        if (!block || typeof block !== 'object') return null;
        const b = { ...block };
        delete b.product;
        if (b.type === 'product' && b.productId) {
            const p = products.find((x) => String(x.id) === String(b.productId));
            if (p) {
                const pricing = computeProductPricing(p);
                const rawImage = getStorageUrl(p.homepageimage || p.homepageImage || '') || '';
                b.product = {
                    name: p.name_he || p.name_en || '',
                    price: pricing.regularPrice || null,
                    salePrice: pricing.hasDiscount ? pricing.finalPrice : null,
                    imageUrl: rawImage ? await emailSafeImageUrl(String(rawImage).replace(/\?t=\d+$/, '')) : '',
                    url: `${origin}/product/${encodeURIComponent(getProductSlug(p, products))}`
                };
            }
        }
        if ((b.type === 'image' || b.type === 'imageText') && typeof b.url === 'string') {
            b.url = await emailSafeImageUrl(b.url);
        }
        return b;
    }));
    return { settings: content?.settings || {}, blocks: prepared.filter(Boolean) };
}

async function renderCampaign(campaign, { unsubscribe = UNSUBSCRIBE_PLACEHOLDER } = {}) {
    const content = await prepareContent(campaign.content);
    return renderCampaignEmail({
        subject: emailSubject(campaign),
        preheader: campaign.preheader,
        content,
        siteOrigin: siteOrigin(),
        unsubscribeUrl: unsubscribe,
        fontBaseUrl: `${linkApiOrigin()}/fonts`
    });
}

async function preview({ subject, preheader, content }) {
    return renderCampaign({ subject, preheader, content, mark_as_ad: false }, { unsubscribe: '#' });
}

async function sendTest(campaign, to) {
    const { from, replyTo } = config();
    const { html, text } = await renderCampaign(campaign, { unsubscribe: `${siteOrigin()}/newsletter/unsubscribe` });
    const { error } = await resend().emails.send({
        from,
        to,
        replyTo,
        subject: `[בדיקה] ${emailSubject(campaign)}`,
        html,
        text
    });
    if (error) throw Object.assign(new Error(error.message || 'send failed'), { code: 'send_failed' });
}

// ---------- Background sender ----------

const running = new Set();

function describeError(error) {
    return String(error?.message || error?.name || error || 'unknown error').slice(0, 500);
}

async function processCampaign(campaignId) {
    if (running.has(campaignId)) return;
    running.add(campaignId);
    try {
        const campaign = await campaigns.getCampaign(campaignId);
        if (!campaign || campaign.status !== 'sending') return;

        const { from, replyTo } = config();
        const subject = emailSubject(campaign);
        const allowed = campaign.audience?.includePending ? ['verified', 'pending'] : ['verified'];
        const template = await renderCampaign(campaign);

        for (;;) {
            // eslint-disable-next-line no-await-in-loop
            const batch = await campaigns.claimBatch(campaignId, BATCH_SIZE);
            if (!batch.length) break;

            // Re-check consent right before sending
            const skip = batch.filter((r) => !r.subscriber_id || !allowed.includes(r.subscriber_status) || !r.unsubscribe_token);
            const send = batch.filter((r) => !skip.includes(r));
            // eslint-disable-next-line no-await-in-loop
            await campaigns.setRecipientStatus(skip.map((r) => r.id), 'skipped', { error: 'הוסר/ה מהרשימה לפני השליחה' });
            if (!send.length) continue;

            const emails = send.map((r) => {
                const url = unsubscribeUrl(r.unsubscribe_token);
                return {
                    from,
                    to: [r.email],
                    replyTo,
                    subject,
                    html: template.html.split(UNSUBSCRIBE_PLACEHOLDER).join(url),
                    text: template.text.split(UNSUBSCRIBE_PLACEHOLDER).join(url),
                    headers: {
                        'List-Unsubscribe': `<${url}>`,
                        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
                    },
                    tags: [{ name: 'campaign_id', value: String(campaignId) }]
                };
            });

            let attempt = 0;
            for (;;) {
                attempt += 1;
                let result;
                try {
                    // eslint-disable-next-line no-await-in-loop
                    result = await resend().batch.send(emails);
                } catch (err) {
                    result = { data: null, error: err };
                }
                const ids = result?.data?.data;
                if (!result?.error && Array.isArray(ids)) {
                    const pairs = send.map((r, i) => ({ id: r.id, resendId: ids[i]?.id || null }));
                    // eslint-disable-next-line no-await-in-loop
                    await campaigns.markRecipientsSent(pairs);
                    break;
                }
                const name = result?.error?.name || '';
                const retryable = name === 'rate_limit_exceeded' || name === 'internal_server_error' || !name;
                if (retryable && attempt < MAX_BATCH_RETRIES) {
                    // eslint-disable-next-line no-await-in-loop
                    await sleep(2000 * attempt);
                    continue;
                }
                console.error(`❌ Campaign ${campaignId} batch failed:`, result?.error);
                // eslint-disable-next-line no-await-in-loop
                await campaigns.setRecipientStatus(send.map((r) => r.id), 'failed', { error: describeError(result?.error) });
                break;
            }
            // eslint-disable-next-line no-await-in-loop
            await sleep(BATCH_PAUSE_MS);
        }
        const status = await campaigns.finishCampaign(campaignId);
        console.log(`📨 Campaign ${campaignId} finished: ${status}`);
    } catch (err) {
        console.error(`❌ Campaign ${campaignId} sender crashed:`, err);
    } finally {
        running.delete(campaignId);
    }
}

/** Confirm + start sending. Resolves once recipients are saved; sending continues in the background. */
async function startSend(campaignId, expectedCount) {
    resend(); // fail fast if not configured
    const count = await campaigns.startSending(campaignId, { expectedCount, dailyLimit: config().dailyLimit });
    setImmediate(() => { processCampaign(campaignId); });
    return count;
}

/** On server start: finish campaigns that were interrupted by a restart. */
async function resumeInterrupted() {
    // Only the live server resumes: a local backend shares the live database and must
    // never take over (or mark as interrupted) a send that production is running.
    if (process.env.NODE_ENV !== 'production') return;
    try {
        const ids = await campaigns.recoverInterrupted();
        ids.forEach((id) => setImmediate(() => { processCampaign(id); }));
        if (ids.length) console.log(`📨 Resuming ${ids.length} newsletter campaign(s)`);
    } catch (err) {
        console.warn('newsletter campaign resume:', err?.message || err);
    }
}

async function quota() {
    const { dailyLimit, from, replyTo } = config();
    const used = await campaigns.countSentLast24h();
    return {
        dailyLimit,
        usedLast24h: used,
        remaining: dailyLimit > 0 ? Math.max(0, dailyLimit - used) : null,
        sender: from,
        replyTo
    };
}

module.exports = {
    preview,
    sendTest,
    startSend,
    resumeInterrupted,
    quota,
    emailSubject,
    config
};
