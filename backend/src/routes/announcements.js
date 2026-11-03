const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/authMiddleware');
const { databaseController } = require('../config/database');
const clientMessages = require('../utils/clientFacingMessages');

const TEXT_MAX = 120;

function requireAdmin(req, res, next) {
    if (!req.admin) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    if (req.admin.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Forbidden: admin access required' });
    }
    next();
}

function isValidAnnouncementUrl(url) {
    const u = String(url || '').trim();
    if (!u) return false;
    if (/^javascript:/i.test(u)) return false;
    if (u === 'newsletter') return true;
    if (u.startsWith('/')) return true;
    if (/^mailto:[^\s]+$/i.test(u)) return true;
    if (/^https?:\/\//i.test(u)) return true;
    return false;
}

/**
 * Validates announcement payload. Returns { ok, message, data } with normalized fields.
 */
function validateAnnouncementPayload(body, { partial = false } = {}) {
    const data = body || {};
    const text = data.text != null ? String(data.text).trim() : null;
    const textEn = data.textEn != null || data.text_en != null
        ? String(data.textEn || data.text_en || '').trim()
        : null;

    if (!partial || data.text != null) {
        if (!text) {
            return { ok: false, message: 'יש להזין טקסט להודעה' };
        }
        if (text.length > TEXT_MAX) {
            return { ok: false, message: `הטקסט ארוך מדי (מקסימום ${TEXT_MAX} תווים)` };
        }
    }

    if (textEn != null && textEn.length > TEXT_MAX) {
        return { ok: false, message: `הטקסט באנגלית ארוך מדי (מקסימום ${TEXT_MAX} תווים)` };
    }

    let links = null;
    if (data.links != null) {
        if (!Array.isArray(data.links)) {
            return { ok: false, message: 'קישורים חייבים להיות מערך' };
        }
        const sourceText = text != null ? text : String(data._existingText || '');
        links = [];
        for (let i = 0; i < data.links.length; i += 1) {
            const raw = data.links[i] || {};
            const linkText = String(raw.linkText || raw.link_text || '').trim();
            const url = String(raw.url || '').trim();
            if (!url && !linkText) continue;
            if (!url) {
                return { ok: false, message: `קישור ${i + 1}: חסרה כתובת URL` };
            }
            if (!isValidAnnouncementUrl(url)) {
                return {
                    ok: false,
                    message: `קישור ${i + 1}: כתובת לא חוקית (מותר http(s), mailto:, נתיב שמתחיל ב־/, או newsletter)`
                };
            }
            if (linkText && sourceText && !sourceText.includes(linkText)) {
                return {
                    ok: false,
                    message: `קישור ${i + 1}: המילים "${linkText}" לא מופיעות במשפט במדויק`
                };
            }
            links.push({ linkText, url });
        }
    }

    const icon = data.icon != null ? String(data.icon).trim() : null;
    const action = data.action != null ? String(data.action).trim() : null;
    if (action != null && action !== '' && action !== 'newsletter') {
        return { ok: false, message: 'פעולה לא חוקית (מותר רק newsletter או ריק)' };
    }

    const parseDate = (v) => {
        if (v === undefined) return undefined;
        if (v === null || v === '') return null;
        const d = new Date(v);
        if (Number.isNaN(d.getTime())) return Number.NaN;
        return d.toISOString();
    };

    const startDate = data.startDate !== undefined || data.start_date !== undefined
        ? parseDate(data.startDate != null ? data.startDate : data.start_date)
        : undefined;
    const endDate = data.endDate !== undefined || data.end_date !== undefined
        ? parseDate(data.endDate != null ? data.endDate : data.end_date)
        : undefined;

    if (startDate !== undefined && Number.isNaN(startDate)) {
        return { ok: false, message: 'תאריך התחלה לא חוקי' };
    }
    if (endDate !== undefined && Number.isNaN(endDate)) {
        return { ok: false, message: 'תאריך סיום לא חוקי' };
    }

    return {
        ok: true,
        data: {
            ...(text != null ? { text } : {}),
            ...(textEn != null ? { textEn } : {}),
            ...(links != null ? { links } : {}),
            ...(icon != null ? { icon } : {}),
            ...(action != null ? { action } : {}),
            ...(data.isActive != null || data.is_active != null
                ? { isActive: !!(data.isActive != null ? data.isActive : data.is_active) }
                : {}),
            ...(data.sortOrder != null || data.sort_order != null
                ? {
                    sortOrder: parseInt(
                        data.sortOrder != null ? data.sortOrder : data.sort_order,
                        10
                    ) || 0
                }
                : {}),
            ...(startDate !== undefined ? { startDate } : {}),
            ...(endDate !== undefined ? { endDate } : {})
        }
    };
}

/** GET /api/announcements — public active, in-date messages */
router.get('/', async (req, res) => {
    try {
        const items = await databaseController.getPublicAnnouncements();
        res.set('Cache-Control', 'public, max-age=60');
        return res.json({ success: true, items });
    } catch (error) {
        console.error('❌ GET /announcements:', error);
        return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
    }
});

router.get('/admin/all', requireAuth, requireAdmin, async (req, res) => {
    try {
        const items = await databaseController.getAllAnnouncements();
        return res.json({ success: true, items });
    } catch (error) {
        console.error('❌ GET /announcements/admin/all:', error);
        return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
    }
});

router.post('/admin', requireAuth, requireAdmin, async (req, res) => {
    try {
        const result = validateAnnouncementPayload(req.body || {});
        if (!result.ok) {
            return res.status(400).json({ success: false, message: result.message });
        }
        const item = await databaseController.createAnnouncement(result.data);
        return res.status(201).json({ success: true, item });
    } catch (error) {
        console.error('❌ POST /announcements/admin:', error);
        return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
    }
});

router.put('/admin/reorder', requireAuth, requireAdmin, async (req, res) => {
    try {
        const ids = req.body?.ids;
        if (!Array.isArray(ids)) {
            return res.status(400).json({ success: false, message: 'ids חייב להיות מערך' });
        }
        const items = await databaseController.reorderAnnouncements(ids);
        return res.json({ success: true, items });
    } catch (error) {
        console.error('❌ PUT /announcements/admin/reorder:', error);
        return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
    }
});

router.put('/admin/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        const existing = await databaseController.getAnnouncementById(req.params.id);
        if (!existing) {
            return res.status(404).json({ success: false, message: 'לא נמצא' });
        }
        const result = validateAnnouncementPayload(
            { ...(req.body || {}), _existingText: existing.text },
            { partial: true }
        );
        if (!result.ok) {
            return res.status(400).json({ success: false, message: result.message });
        }
        // Re-validate linkText against the text that will be saved
        const nextText = result.data.text != null ? result.data.text : existing.text;
        if (result.data.links) {
            for (let i = 0; i < result.data.links.length; i += 1) {
                const { linkText } = result.data.links[i];
                if (linkText && !nextText.includes(linkText)) {
                    return res.status(400).json({
                        success: false,
                        message: `קישור ${i + 1}: המילים "${linkText}" לא מופיעות במשפט במדויק`
                    });
                }
            }
        }
        const item = await databaseController.updateAnnouncement(req.params.id, result.data);
        return res.json({ success: true, item });
    } catch (error) {
        console.error('❌ PUT /announcements/admin:', error);
        return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
    }
});

router.delete('/admin/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
        await databaseController.deleteAnnouncement(req.params.id);
        return res.json({ success: true });
    } catch (error) {
        console.error('❌ DELETE /announcements/admin:', error);
        return res.status(500).json({ success: false, message: clientMessages.BAD_REQUEST });
    }
});

module.exports = router;
