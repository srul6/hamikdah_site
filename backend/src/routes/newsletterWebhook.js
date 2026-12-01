/**
 * POST /api/newsletter/resend-webhook
 * Resend delivery events (delivered / bounced / complained) for campaign emails.
 * Set RESEND_WEBHOOK_SECRET (the "whsec_…" signing secret from the Resend dashboard).
 */
const express = require('express');
const campaigns = require('../controllers/newsletterCampaignsController');
const databaseController = require('../controllers/databaseController');
const { verifyResendWebhook, deliveryStatusForEvent, shouldUnsubscribe } = require('../utils/resendWebhook');

const router = express.Router();

router.post('/', async (req, res) => {
    const secret = (process.env.RESEND_WEBHOOK_SECRET || '').trim();
    if (!secret) return res.status(503).json({ success: false });

    if (!verifyResendWebhook({ secret, headers: req.headers, rawBody: req.rawBody })) {
        return res.status(401).json({ success: false });
    }

    try {
        const event = req.body || {};
        const status = deliveryStatusForEvent(event.type);
        const resendId = event?.data?.email_id;
        if (!status || !resendId) return res.json({ success: true, ignored: true });

        const subscriberId = await campaigns.applyDeliveryEvent(String(resendId), status);
        if (subscriberId && shouldUnsubscribe(event)) {
            await databaseController.markNewsletterUnsubscribed(subscriberId);
            console.log(`📭 Newsletter subscriber ${subscriberId} unsubscribed after ${event.type}`);
        }
        return res.json({ success: true });
    } catch (error) {
        console.error('❌ Resend webhook error:', error);
        // 500 makes Resend retry later
        return res.status(500).json({ success: false });
    }
});

module.exports = router;
