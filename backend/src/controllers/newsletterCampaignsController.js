/**
 * Newsletter campaigns: drafts, recipient snapshots and per-recipient delivery state.
 * Subscribers stay in newsletter_subscribers (no duplicate list); recipients keep an
 * email copy so history survives a subscriber being deleted.
 */
const databaseController = require('./databaseController');

const { pool } = databaseController;

const RECIPIENT_STATUSES = ['queued', 'sending', 'sent', 'delivered', 'bounced', 'complained', 'failed', 'skipped', 'unknown'];

let schemaReady = null;

function ensureCampaignSchema() {
    if (!schemaReady) {
        schemaReady = (async () => {
            await databaseController.ensureNewsletterSchema();
            await pool.query(`
                CREATE TABLE IF NOT EXISTS newsletter_campaigns (
                    id SERIAL PRIMARY KEY,
                    name VARCHAR(200) NOT NULL DEFAULT '',
                    subject VARCHAR(250) NOT NULL DEFAULT '',
                    preheader VARCHAR(250) NOT NULL DEFAULT '',
                    mark_as_ad BOOLEAN NOT NULL DEFAULT TRUE,
                    content JSONB NOT NULL DEFAULT '{}'::jsonb,
                    audience JSONB NOT NULL DEFAULT '{"type":"all","includePending":false,"subscriberIds":[]}'::jsonb,
                    status VARCHAR(20) NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft', 'sending', 'sent', 'failed')),
                    recipient_count INTEGER NOT NULL DEFAULT 0,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    started_at TIMESTAMPTZ,
                    sent_at TIMESTAMPTZ
                )
            `);
            await pool.query(`
                CREATE TABLE IF NOT EXISTS newsletter_campaign_recipients (
                    id SERIAL PRIMARY KEY,
                    campaign_id INTEGER NOT NULL REFERENCES newsletter_campaigns(id) ON DELETE CASCADE,
                    subscriber_id INTEGER REFERENCES newsletter_subscribers(id) ON DELETE SET NULL,
                    email VARCHAR(254) NOT NULL,
                    status VARCHAR(20) NOT NULL DEFAULT 'queued'
                        CHECK (status IN (${RECIPIENT_STATUSES.map((s) => `'${s}'`).join(', ')})),
                    resend_id VARCHAR(100),
                    error TEXT,
                    sent_at TIMESTAMPTZ,
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    UNIQUE (campaign_id, email)
                )
            `);
            await pool.query(`CREATE INDEX IF NOT EXISTS newsletter_campaign_recipients_resend_id_idx ON newsletter_campaign_recipients (resend_id)`);
            await pool.query(`CREATE INDEX IF NOT EXISTS newsletter_campaign_recipients_campaign_status_idx ON newsletter_campaign_recipients (campaign_id, status)`);
            await pool.query(`CREATE INDEX IF NOT EXISTS newsletter_campaign_recipients_subscriber_idx ON newsletter_campaign_recipients (subscriber_id)`);
            await pool.query(`CREATE INDEX IF NOT EXISTS newsletter_campaign_recipients_sent_at_idx ON newsletter_campaign_recipients (sent_at)`);
        })().catch((err) => {
            schemaReady = null;
            throw err;
        });
    }
    return schemaReady;
}

const STATS_SQL = `
    COUNT(r.id)::int AS total,
    COUNT(r.id) FILTER (WHERE r.status IN ('sent', 'delivered', 'bounced', 'complained'))::int AS sent,
    COUNT(r.id) FILTER (WHERE r.status = 'delivered')::int AS delivered,
    COUNT(r.id) FILTER (WHERE r.status = 'bounced')::int AS bounced,
    COUNT(r.id) FILTER (WHERE r.status = 'complained')::int AS complained,
    COUNT(r.id) FILTER (WHERE r.status IN ('failed', 'unknown'))::int AS failed,
    COUNT(r.id) FILTER (WHERE r.status = 'skipped')::int AS skipped,
    COUNT(r.id) FILTER (WHERE r.status IN ('queued', 'sending'))::int AS pending`;

function mapCampaign(row) {
    if (!row) return null;
    const { total, sent, delivered, bounced, complained, failed, skipped, pending, ...rest } = row;
    return {
        ...rest,
        stats: total === undefined ? undefined : { total, sent, delivered, bounced, complained, failed, skipped, pending }
    };
}

async function listCampaigns() {
    await ensureCampaignSchema();
    const r = await pool.query(`
        SELECT c.id, c.name, c.subject, c.status, c.recipient_count, c.created_at, c.updated_at, c.started_at, c.sent_at,
               ${STATS_SQL}
        FROM newsletter_campaigns c
        LEFT JOIN newsletter_campaign_recipients r ON r.campaign_id = c.id
        GROUP BY c.id
        ORDER BY COALESCE(c.sent_at, c.updated_at) DESC, c.id DESC
    `);
    return r.rows.map(mapCampaign);
}

async function getCampaign(id) {
    await ensureCampaignSchema();
    const r = await pool.query(`
        SELECT c.*, ${STATS_SQL}
        FROM newsletter_campaigns c
        LEFT JOIN newsletter_campaign_recipients r ON r.campaign_id = c.id
        WHERE c.id = $1
        GROUP BY c.id
    `, [id]);
    return mapCampaign(r.rows[0]);
}

async function createCampaign({ name, subject, preheader, markAsAd, content, audience }) {
    await ensureCampaignSchema();
    const r = await pool.query(
        `INSERT INTO newsletter_campaigns (name, subject, preheader, mark_as_ad, content, audience)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [name, subject, preheader, markAsAd, JSON.stringify(content), JSON.stringify(audience)]
    );
    return getCampaign(r.rows[0].id);
}

/** Only drafts can be edited. Returns null when not found, false when not a draft. */
async function updateDraft(id, { name, subject, preheader, markAsAd, content, audience }) {
    await ensureCampaignSchema();
    const r = await pool.query(
        `UPDATE newsletter_campaigns SET
            name = $2, subject = $3, preheader = $4, mark_as_ad = $5, content = $6, audience = $7, updated_at = NOW()
         WHERE id = $1 AND status = 'draft'
         RETURNING id`,
        [id, name, subject, preheader, markAsAd, JSON.stringify(content), JSON.stringify(audience)]
    );
    if (r.rowCount) return getCampaign(id);
    const exists = await pool.query('SELECT 1 FROM newsletter_campaigns WHERE id = $1', [id]);
    return exists.rowCount ? false : null;
}

/** Drafts and finished campaigns can be deleted; one that is sending cannot. */
async function deleteCampaign(id) {
    await ensureCampaignSchema();
    const r = await pool.query(`DELETE FROM newsletter_campaigns WHERE id = $1 AND status <> 'sending'`, [id]);
    return r.rowCount > 0;
}

/** Subscribers a campaign audience would reach right now. */
async function resolveAudience(audience, client = pool) {
    const statuses = audience?.includePending ? ['verified', 'pending'] : ['verified'];
    if (audience?.type === 'selected') {
        const ids = (Array.isArray(audience.subscriberIds) ? audience.subscriberIds : [])
            .map((n) => Number.parseInt(n, 10))
            .filter((n) => Number.isInteger(n) && n > 0);
        if (!ids.length) return [];
        const r = await client.query(
            `SELECT id, email, unsubscribe_token FROM newsletter_subscribers
             WHERE status = ANY($1) AND id = ANY($2) ORDER BY id`,
            [statuses, ids]
        );
        return r.rows;
    }
    const r = await client.query(
        `SELECT id, email, unsubscribe_token FROM newsletter_subscribers WHERE status = ANY($1) ORDER BY id`,
        [statuses]
    );
    return r.rows;
}

/** Campaign emails handed to Resend in the last 24 hours (for the daily quota). */
async function countSentLast24h(client = pool) {
    await ensureCampaignSchema();
    const r = await client.query(
        `SELECT COUNT(*)::int AS n FROM newsletter_campaign_recipients
         WHERE sent_at > NOW() - INTERVAL '24 hours'`
    );
    return r.rows[0].n;
}

/**
 * Atomically move a draft to 'sending' and snapshot its recipients.
 * Throws an Error with `code` for the caller to map to a message.
 */
async function startSending(id, { expectedCount, dailyLimit }) {
    await ensureCampaignSchema();
    return databaseController.withTransaction(async (client) => {
        const c = await client.query('SELECT * FROM newsletter_campaigns WHERE id = $1 FOR UPDATE', [id]);
        const campaign = c.rows[0];
        const fail = (code) => Object.assign(new Error(code), { code });
        if (!campaign) throw fail('not_found');
        if (campaign.status !== 'draft') throw fail('not_draft');
        if (!String(campaign.subject || '').trim()) throw fail('no_subject');

        const recipients = await resolveAudience(campaign.audience, client);
        if (!recipients.length) throw fail('no_recipients');
        if (expectedCount !== recipients.length) throw Object.assign(fail('count_changed'), { count: recipients.length });

        const used = await countSentLast24h(client);
        if (dailyLimit > 0 && used + recipients.length > dailyLimit) {
            throw Object.assign(fail('over_daily_limit'), { remaining: Math.max(0, dailyLimit - used) });
        }

        await client.query(
            `INSERT INTO newsletter_campaign_recipients (campaign_id, subscriber_id, email)
             SELECT $1, s.id, s.email FROM UNNEST($2::int[], $3::text[]) AS s(id, email)
             ON CONFLICT (campaign_id, email) DO NOTHING`,
            [id, recipients.map((r) => r.id), recipients.map((r) => r.email)]
        );
        await client.query(
            `UPDATE newsletter_campaigns SET status = 'sending', started_at = NOW(), updated_at = NOW(), recipient_count = $2
             WHERE id = $1`,
            [id, recipients.length]
        );
        return recipients.length;
    });
}

/**
 * Next queued recipients with their subscriber's *current* status and token.
 * Marks them 'sending' so a crash never re-sends them.
 */
async function claimBatch(campaignId, size) {
    return databaseController.withTransaction(async (client) => {
        const r = await client.query(
            `SELECT r.id, r.email, r.subscriber_id, s.status AS subscriber_status, s.unsubscribe_token
             FROM newsletter_campaign_recipients r
             LEFT JOIN newsletter_subscribers s ON s.id = r.subscriber_id
             WHERE r.campaign_id = $1 AND r.status = 'queued'
             ORDER BY r.id
             LIMIT $2
             FOR UPDATE OF r SKIP LOCKED`,
            [campaignId, size]
        );
        if (r.rows.length) {
            await client.query(
                `UPDATE newsletter_campaign_recipients SET status = 'sending', updated_at = NOW() WHERE id = ANY($1)`,
                [r.rows.map((x) => x.id)]
            );
        }
        return r.rows;
    });
}

async function setRecipientStatus(ids, status, { error = null } = {}) {
    if (!ids.length) return;
    await pool.query(
        `UPDATE newsletter_campaign_recipients SET status = $2, error = $3, updated_at = NOW() WHERE id = ANY($1)`,
        [ids, status, error]
    );
}

async function markRecipientsSent(pairs) {
    if (!pairs.length) return;
    await pool.query(
        `UPDATE newsletter_campaign_recipients AS r SET status = 'sent', resend_id = v.resend_id, sent_at = NOW(), error = NULL, updated_at = NOW()
         FROM UNNEST($1::int[], $2::text[]) AS v(id, resend_id)
         WHERE r.id = v.id`,
        [pairs.map((p) => p.id), pairs.map((p) => p.resendId)]
    );
}

async function finishCampaign(id) {
    const r = await pool.query(
        `SELECT COUNT(*) FILTER (WHERE status IN ('sent', 'delivered', 'bounced', 'complained'))::int AS ok
         FROM newsletter_campaign_recipients WHERE campaign_id = $1`,
        [id]
    );
    const status = r.rows[0].ok > 0 ? 'sent' : 'failed';
    await pool.query(
        `UPDATE newsletter_campaigns SET status = $2, sent_at = NOW(), updated_at = NOW() WHERE id = $1 AND status = 'sending'`,
        [id, status]
    );
    return status;
}

/** After a restart: rows caught mid-send are marked 'unknown' (never re-sent); returns campaigns to resume. */
async function recoverInterrupted() {
    await ensureCampaignSchema();
    await pool.query(
        `UPDATE newsletter_campaign_recipients SET status = 'unknown', error = 'השרת הופעל מחדש באמצע השליחה', updated_at = NOW()
         WHERE status = 'sending'`
    );
    const r = await pool.query(`SELECT id FROM newsletter_campaigns WHERE status = 'sending'`);
    return r.rows.map((x) => x.id);
}

async function listRecipients(campaignId, { status, limit = 50, offset = 0 } = {}) {
    await ensureCampaignSchema();
    const params = [campaignId];
    let where = 'r.campaign_id = $1';
    const groups = {
        sent: ['sent', 'delivered'],
        delivered: ['delivered'],
        problems: ['bounced', 'complained', 'failed', 'unknown'],
        skipped: ['skipped']
    };
    if (groups[status]) {
        params.push(groups[status]);
        where += ` AND r.status = ANY($${params.length})`;
    }
    const total = await pool.query(`SELECT COUNT(*)::int AS n FROM newsletter_campaign_recipients r WHERE ${where}`, params);
    params.push(Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200), Math.max(parseInt(offset, 10) || 0, 0));
    const rows = await pool.query(
        `SELECT r.id, r.email, r.status, r.error, r.sent_at, r.updated_at, s.name
         FROM newsletter_campaign_recipients r
         LEFT JOIN newsletter_subscribers s ON s.id = r.subscriber_id
         WHERE ${where}
         ORDER BY r.id
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
    );
    return { recipients: rows.rows, total: total.rows[0].n };
}

/** Campaigns one subscriber received (for the subscriber details panel). */
async function listCampaignsForSubscriber(subscriberId) {
    await ensureCampaignSchema();
    const r = await pool.query(
        `SELECT c.id, c.name, c.subject, r.status, r.sent_at
         FROM newsletter_campaign_recipients r
         JOIN newsletter_campaigns c ON c.id = r.campaign_id
         WHERE r.subscriber_id = $1
         ORDER BY r.id DESC
         LIMIT 50`,
        [subscriberId]
    );
    return r.rows;
}

/**
 * Apply a Resend webhook event. Statuses only move forward
 * (sent → delivered → bounced/complained), so late or repeated events are harmless.
 * Returns the recipient's subscriber_id when the event should unsubscribe them.
 */
async function applyDeliveryEvent(resendId, status) {
    await ensureCampaignSchema();
    const allowedFrom = {
        delivered: ['sent', 'unknown'],
        bounced: ['sent', 'delivered', 'unknown'],
        complained: ['sent', 'delivered', 'unknown']
    }[status];
    if (!allowedFrom) return null;
    const r = await pool.query(
        `UPDATE newsletter_campaign_recipients SET status = $2, updated_at = NOW()
         WHERE resend_id = $1 AND status = ANY($3)
         RETURNING subscriber_id`,
        [resendId, status, allowedFrom]
    );
    if (r.rowCount) return r.rows[0].subscriber_id;
    const any = await pool.query('SELECT subscriber_id FROM newsletter_campaign_recipients WHERE resend_id = $1', [resendId]);
    return any.rows[0]?.subscriber_id ?? null;
}

module.exports = {
    ensureCampaignSchema,
    listCampaigns,
    getCampaign,
    createCampaign,
    updateDraft,
    deleteCampaign,
    resolveAudience,
    countSentLast24h,
    startSending,
    claimBatch,
    setRecipientStatus,
    markRecipientsSent,
    finishCampaign,
    recoverInterrupted,
    listRecipients,
    listCampaignsForSubscriber,
    applyDeliveryEvent
};
