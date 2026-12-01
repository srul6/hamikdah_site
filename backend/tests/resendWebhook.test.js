const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { verifyResendWebhook, deliveryStatusForEvent, shouldUnsubscribe } = require('../src/utils/resendWebhook');

const key = crypto.randomBytes(24);
const secret = `whsec_${key.toString('base64')}`;
const now = 1_800_000_000;

function sign(body, { id = 'msg_1', ts = now, k = key } = {}) {
    const sig = crypto.createHmac('sha256', k).update(`${id}.${ts}.${body}`).digest('base64');
    return { 'svix-id': id, 'svix-timestamp': String(ts), 'svix-signature': `v1,${sig}` };
}

test('accepts a correctly signed webhook', () => {
    const body = '{"type":"email.delivered"}';
    assert.equal(verifyResendWebhook({ secret, headers: sign(body), rawBody: Buffer.from(body), nowSeconds: now }), true);
});

test('accepts when any one of several signatures matches', () => {
    const body = '{}';
    const h = sign(body);
    h['svix-signature'] = `v1,AAAA ${h['svix-signature']}`;
    assert.equal(verifyResendWebhook({ secret, headers: h, rawBody: body, nowSeconds: now }), true);
});

test('rejects a changed body, wrong key, old timestamp or missing headers', () => {
    const body = '{"a":1}';
    assert.equal(verifyResendWebhook({ secret, headers: sign(body), rawBody: '{"a":2}', nowSeconds: now }), false);
    assert.equal(verifyResendWebhook({ secret, headers: sign(body, { k: crypto.randomBytes(24) }), rawBody: body, nowSeconds: now }), false);
    assert.equal(verifyResendWebhook({ secret, headers: sign(body, { ts: now - 600 }), rawBody: body, nowSeconds: now }), false);
    assert.equal(verifyResendWebhook({ secret, headers: {}, rawBody: body, nowSeconds: now }), false);
    assert.equal(verifyResendWebhook({ secret: '', headers: sign(body), rawBody: body, nowSeconds: now }), false);
});

test('maps events and decides when to unsubscribe', () => {
    assert.equal(deliveryStatusForEvent('email.delivered'), 'delivered');
    assert.equal(deliveryStatusForEvent('email.opened'), null);
    assert.equal(shouldUnsubscribe({ type: 'email.complained' }), true);
    assert.equal(shouldUnsubscribe({ type: 'email.bounced', data: { bounce: { type: 'Permanent' } } }), true);
    assert.equal(shouldUnsubscribe({ type: 'email.bounced', data: { bounce: { type: 'Transient' } } }), false);
    assert.equal(shouldUnsubscribe({ type: 'email.delivered' }), false);
});
