/**
 * Verify Resend webhooks (Resend signs them the Svix way):
 *   signed content = `${svix-id}.${svix-timestamp}.${raw body}`
 *   signature      = base64(HMAC-SHA256(base64-decoded secret without "whsec_", signed content))
 *   header         = "v1,<sig> v1,<sig2>" (any one may match)
 */
const crypto = require('crypto');

const TOLERANCE_SECONDS = 5 * 60;

function verifyResendWebhook({ secret, headers, rawBody, nowSeconds = Math.floor(Date.now() / 1000) }) {
    if (!secret || !rawBody) return false;
    const id = headers['svix-id'];
    const timestamp = headers['svix-timestamp'];
    const signatureHeader = headers['svix-signature'];
    if (!id || !timestamp || !signatureHeader) return false;

    const ts = Number.parseInt(timestamp, 10);
    if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > TOLERANCE_SECONDS) return false;

    let key;
    try {
        key = Buffer.from(String(secret).replace(/^whsec_/, ''), 'base64');
    } catch (_) {
        return false;
    }
    if (!key.length) return false;

    const body = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
    const expected = crypto.createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest();

    return String(signatureHeader).split(' ').some((part) => {
        const [version, sig] = part.split(',');
        if (version !== 'v1' || !sig) return false;
        let given;
        try {
            given = Buffer.from(sig, 'base64');
        } catch (_) {
            return false;
        }
        return given.length === expected.length && crypto.timingSafeEqual(given, expected);
    });
}

/** Map a Resend event to our recipient status (null = ignore). */
function deliveryStatusForEvent(type) {
    return {
        'email.delivered': 'delivered',
        'email.bounced': 'bounced',
        'email.complained': 'complained'
    }[type] || null;
}

/** Hard bounces and spam complaints should take the address off the list. */
function shouldUnsubscribe(event) {
    if (event?.type === 'email.complained') return true;
    if (event?.type !== 'email.bounced') return false;
    const bounceType = String(event?.data?.bounce?.type || '').toLowerCase();
    return !bounceType || bounceType === 'permanent' || bounceType === 'hard';
}

module.exports = { verifyResendWebhook, deliveryStatusForEvent, shouldUnsubscribe };
