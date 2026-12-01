const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-the-check-1234567890';
const { generateToken, verifyToken, setSessionsValidAfter } = require('../src/middleware/authMiddleware');

const sign = (iatSeconds) => jwt.sign(
    { username: 'admin', role: 'admin', iat: iatSeconds },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '24h', issuer: 'hamikdash-admin', audience: 'hamikdash-panel' }
);

describe('session invalidation after a credentials change', () => {
    it('accepts tokens before any change', () => {
        assert.ok(verifyToken(generateToken({ username: 'admin', role: 'admin' })));
    });

    it('rejects tokens issued before the change and keeps ones issued in the same second or later', () => {
        const nowSec = Math.floor(Date.now() / 1000);
        const older = sign(nowSec - 60);
        setSessionsValidAfter(new Date(nowSec * 1000 + 500)); // mid-second change
        assert.equal(verifyToken(older), null);
        assert.ok(verifyToken(sign(nowSec)), 'token from the same second as the change stays valid');
        assert.ok(verifyToken(generateToken({ username: 'new-name', role: 'admin' })));
    });

    it('never moves the cutoff backwards', () => {
        const nowSec = Math.floor(Date.now() / 1000);
        setSessionsValidAfter(new Date((nowSec - 3600) * 1000));
        assert.equal(verifyToken(sign(nowSec - 60)), null);
    });
});
