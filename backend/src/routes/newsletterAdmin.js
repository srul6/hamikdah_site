const express = require('express');
const databaseController = require('../controllers/databaseController');
const { NewsletterService } = require('../services/newsletterService');
const clientMessages = require('../utils/clientFacingMessages');
const { requireAuth } = require('../middleware/authMiddleware');
const { toCsv } = require('../utils/csv');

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

module.exports = router;
