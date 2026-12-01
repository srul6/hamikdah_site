const express = require('express');
const databaseController = require('../controllers/databaseController');
const { NewsletterService } = require('../services/newsletterService');
const clientMessages = require('../utils/clientFacingMessages');
const { requireAuth } = require('../middleware/authMiddleware');
const { toCsv } = require('../utils/csv');
const campaigns = require('../controllers/newsletterCampaignsController');
const campaignService = require('../services/newsletterCampaignService');
const { normalizeAndValidateEmail } = require('../utils/emailValidation');

const router = express.Router();
const newsletterService = new NewsletterService();

function requireAdmin(req, res, next) {
    if (!req.admin) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    if (req.admin.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Forbidden: admin access required' });
    }
    return next();
}

router.use(requireAuth, requireAdmin);

const STATUS_LABELS = { verified: 'מאושר', pending: 'ממתין לאישור', unsubscribed: 'הוסר' };

function parseId(raw) {
    const id = Number.parseInt(raw, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function listOptions(query) {
    return {
        status: query.status,
        q: typeof query.q === 'string' ? query.q : '',
        sort: query.sort,
        dir: query.dir
    };
}

/** GET /subscribers?status=&q=&sort=&dir=&limit=&offset= */
router.get('/subscribers', async (req, res) => {
    try {
        const [list, stats] = await Promise.all([
            databaseController.listNewsletterSubscribersAdmin({
                ...listOptions(req.query),
                limit: req.query.limit,
                offset: req.query.offset
            }),
            databaseController.getNewsletterSubscriberStats()
        ]);
        return res.json({ success: true, ...list, stats });
    } catch (error) {
        console.error('❌ GET /newsletter/admin/subscribers:', error);
        return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
    }
});

/** GET /subscribers/export.csv — same filters as the list, no paging */
router.get('/subscribers/export.csv', async (req, res) => {
    try {
        const { subscribers } = await databaseController.listNewsletterSubscribersAdmin({
            ...listOptions(req.query),
            limit: 0
        });
        const date = (v) => (v ? new Date(v).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' }) : '');
        const csv = toCsv(subscribers, [
            { header: 'שם', value: (s) => s.name },
            { header: 'אימייל', value: (s) => s.email },
            { header: 'טלפון', value: (s) => s.phone },
            { header: 'סטטוס', value: (s) => STATUS_LABELS[s.status] || s.status },
            { header: 'תאריך הרשמה', value: (s) => date(s.created_at) },
            { header: 'תאריך אישור', value: (s) => date(s.verified_at) },
            { header: 'תאריך הסרה', value: (s) => date(s.unsubscribed_at) }
        ]);
        const stamp = new Date().toISOString().slice(0, 10);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="newsletter-subscribers-${stamp}.csv"`);
        res.setHeader('Cache-Control', 'no-store');
        return res.send(csv);
    } catch (error) {
        console.error('❌ GET /newsletter/admin/subscribers/export.csv:', error);
        return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
    }
});

/** POST /subscribers/remind-pending — fresh confirmation link to every pending subscriber */
router.post('/subscribers/remind-pending', async (req, res) => {
    try {
        const { subscribers } = await databaseController.listNewsletterSubscribersAdmin({ status: 'pending', limit: 0 });
        let sent = 0;
        let skipped = 0;
        for (const s of subscribers) {
            // eslint-disable-next-line no-await-in-loop
            const result = await newsletterService.resendVerification(s.id);
            if (result.success) sent += 1;
            else skipped += 1;
            // Stay under Resend's request-rate limit
            // eslint-disable-next-line no-await-in-loop
            await new Promise((r) => setTimeout(r, 600));
        }
        return res.json({ success: true, sent, skipped });
    } catch (error) {
        console.error('❌ POST /newsletter/admin/subscribers/remind-pending:', error);
        return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
    }
});

router.get('/subscribers/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: clientMessages.BAD_REQUEST });
    try {
        const subscriber = await databaseController.getNewsletterSubscriberAdmin(id);
        if (!subscriber) return res.status(404).json({ success: false, message: 'המנוי לא נמצא' });
        subscriber.campaigns = await campaigns.listCampaignsForSubscriber(id);
        return res.json({ success: true, subscriber });
    } catch (error) {
        console.error('❌ GET /newsletter/admin/subscribers/:id:', error);
        return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
    }
});

router.post('/subscribers/:id/unsubscribe', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: clientMessages.BAD_REQUEST });
    try {
        const row = await databaseController.markNewsletterUnsubscribed(id);
        if (!row) return res.status(404).json({ success: false, message: 'המנוי לא נמצא' });
        return res.json({ success: true });
    } catch (error) {
        console.error('❌ POST /newsletter/admin/subscribers/:id/unsubscribe:', error);
        return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
    }
});

router.post('/subscribers/:id/remind', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: clientMessages.BAD_REQUEST });
    try {
        const result = await newsletterService.resendVerification(id);
        if (!result.success) {
            const status = result.error === 'not_found' ? 404 : result.error === 'rate_limited' ? 429 : 400;
            return res.status(status).json({ success: false, message: result.message });
        }
        return res.json({ success: true });
    } catch (error) {
        console.error('❌ POST /newsletter/admin/subscribers/:id/remind:', error);
        return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
    }
});

router.delete('/subscribers/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: clientMessages.BAD_REQUEST });
    try {
        const deleted = await databaseController.deleteNewsletterSubscriberById(id);
        if (!deleted) return res.status(404).json({ success: false, message: 'המנוי לא נמצא' });
        return res.json({ success: true });
    } catch (error) {
        console.error('❌ DELETE /newsletter/admin/subscribers/:id:', error);
        return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
    }
});


// ===================== Campaigns =====================

const MAX_CONTENT_BYTES = 300 * 1024;

/** Validate + normalise the editable fields of a campaign. Returns { value } or { error }. */
function campaignInput(body) {
    const b = body || {};
    const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const content = b.content && typeof b.content === 'object' ? b.content : { settings: {}, blocks: [] };
    if (!Array.isArray(content.blocks)) content.blocks = [];
    if (content.blocks.length > 80) return { error: 'יותר מדי בלוקים (עד 80)' };
    if (Buffer.byteLength(JSON.stringify(content)) > MAX_CONTENT_BYTES) return { error: 'התוכן גדול מדי' };
    const a = b.audience && typeof b.audience === 'object' ? b.audience : {};
    const audience = {
        type: a.type === 'selected' ? 'selected' : 'all',
        includePending: a.includePending === true,
        subscriberIds: Array.isArray(a.subscriberIds)
            ? [...new Set(a.subscriberIds.map((n) => Number.parseInt(n, 10)).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 20000)
            : []
    };
    return {
        value: {
            name: str(b.name, 200),
            subject: str(b.subject, 250),
            preheader: str(b.preheader, 250),
            markAsAd: b.markAsAd !== false,
            content,
            audience
        }
    };
}

const fail500 = (label) => (error, res) => {
    console.error(`❌ ${label}:`, error);
    return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
};

router.get('/campaigns', async (req, res) => {
    try {
        const [list, quota] = await Promise.all([campaigns.listCampaigns(), campaignService.quota()]);
        return res.json({ success: true, campaigns: list, quota });
    } catch (error) {
        return fail500('GET /newsletter/admin/campaigns')(error, res);
    }
});

router.post('/campaigns', async (req, res) => {
    const input = campaignInput(req.body);
    if (input.error) return res.status(400).json({ success: false, message: input.error });
    try {
        const campaign = await campaigns.createCampaign(input.value);
        return res.status(201).json({ success: true, campaign });
    } catch (error) {
        return fail500('POST /newsletter/admin/campaigns')(error, res);
    }
});

/** POST /campaigns/preview — { subject, preheader, content } → { html } (no DB write) */
router.post('/campaigns/preview', async (req, res) => {
    const input = campaignInput(req.body);
    if (input.error) return res.status(400).json({ success: false, message: input.error });
    try {
        const { html } = await campaignService.preview(input.value);
        return res.json({ success: true, html });
    } catch (error) {
        return fail500('POST /newsletter/admin/campaigns/preview')(error, res);
    }
});

/** Audience size for the given audience settings (before sending). */
router.post('/campaigns/audience-count', async (req, res) => {
    const input = campaignInput({ audience: req.body?.audience });
    try {
        const recipients = await campaigns.resolveAudience(input.value.audience);
        return res.json({ success: true, count: recipients.length });
    } catch (error) {
        return fail500('POST /newsletter/admin/campaigns/audience-count')(error, res);
    }
});

router.get('/campaigns/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: clientMessages.BAD_REQUEST });
    try {
        const campaign = await campaigns.getCampaign(id);
        if (!campaign) return res.status(404).json({ success: false, message: 'הקמפיין לא נמצא' });
        return res.json({ success: true, campaign });
    } catch (error) {
        return fail500('GET /newsletter/admin/campaigns/:id')(error, res);
    }
});

router.put('/campaigns/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: clientMessages.BAD_REQUEST });
    const input = campaignInput(req.body);
    if (input.error) return res.status(400).json({ success: false, message: input.error });
    try {
        const campaign = await campaigns.updateDraft(id, input.value);
        if (campaign === null) return res.status(404).json({ success: false, message: 'הקמפיין לא נמצא' });
        if (campaign === false) return res.status(409).json({ success: false, message: 'אי אפשר לערוך קמפיין שכבר נשלח' });
        return res.json({ success: true, campaign });
    } catch (error) {
        return fail500('PUT /newsletter/admin/campaigns/:id')(error, res);
    }
});

router.delete('/campaigns/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: clientMessages.BAD_REQUEST });
    try {
        const deleted = await campaigns.deleteCampaign(id);
        if (!deleted) return res.status(409).json({ success: false, message: 'אי אפשר למחוק קמפיין בזמן שליחה' });
        return res.json({ success: true });
    } catch (error) {
        return fail500('DELETE /newsletter/admin/campaigns/:id')(error, res);
    }
});

/** POST /campaigns/:id/test — { to } sends one "[בדיקה]" copy */
router.post('/campaigns/:id/test', async (req, res) => {
    const id = parseId(req.params.id);
    const email = normalizeAndValidateEmail(req.body?.to);
    if (!id || !email.ok) return res.status(400).json({ success: false, message: 'כתובת אימייל לא תקינה' });
    try {
        const campaign = await campaigns.getCampaign(id);
        if (!campaign) return res.status(404).json({ success: false, message: 'הקמפיין לא נמצא' });
        if (!campaign.subject.trim()) return res.status(400).json({ success: false, message: 'צריך להוסיף נושא לפני שליחה' });
        await campaignService.sendTest(campaign, email.email);
        return res.json({ success: true });
    } catch (error) {
        if (error.code === 'not_configured' || error.code === 'send_failed') {
            console.error('❌ Campaign test send:', error.message);
            return res.status(502).json({ success: false, message: `שליחת הבדיקה נכשלה: ${error.message}` });
        }
        return fail500('POST /newsletter/admin/campaigns/:id/test')(error, res);
    }
});

const SEND_ERRORS = {
    not_found: [404, () => 'הקמפיין לא נמצא'],
    not_draft: [409, () => 'הקמפיין הזה כבר נשלח'],
    no_subject: [400, () => 'צריך להוסיף נושא לפני שליחה'],
    no_recipients: [400, () => 'אין נמענים לשליחה'],
    count_changed: [409, (e) => `מספר הנמענים השתנה (עכשיו ${e.count}). פתחו שוב את חלון השליחה.`],
    over_daily_limit: [429, (e) => `זה עובר את מכסת השליחה היומית. אפשר לשלוח עוד ${e.remaining} מיילים ב-24 השעות הקרובות.`],
    not_configured: [503, () => 'שירות המייל לא מוגדר בשרת']
};

/** POST /campaigns/:id/send — { expectedCount } (must match the confirmed number) */
router.post('/campaigns/:id/send', async (req, res) => {
    const id = parseId(req.params.id);
    const expectedCount = Number.parseInt(req.body?.expectedCount, 10);
    if (!id || !Number.isInteger(expectedCount)) return res.status(400).json({ success: false, message: clientMessages.BAD_REQUEST });
    try {
        const count = await campaignService.startSend(id, expectedCount);
        return res.json({ success: true, count });
    } catch (error) {
        const known = SEND_ERRORS[error.code];
        if (known) return res.status(known[0]).json({ success: false, message: known[1](error), code: error.code, count: error.count });
        return fail500('POST /newsletter/admin/campaigns/:id/send')(error, res);
    }
});

router.get('/campaigns/:id/recipients', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: clientMessages.BAD_REQUEST });
    try {
        const data = await campaigns.listRecipients(id, {
            status: req.query.status,
            limit: req.query.limit,
            offset: req.query.offset
        });
        return res.json({ success: true, ...data });
    } catch (error) {
        return fail500('GET /newsletter/admin/campaigns/:id/recipients')(error, res);
    }
});

module.exports = router;
