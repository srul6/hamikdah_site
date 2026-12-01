const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const bcrypt = require('bcrypt');
const { generateToken, setAuthCookie, clearAuthCookie, requireAuth, setSessionsValidAfter } = require('../middleware/authMiddleware');
const databaseController = require('../controllers/databaseController');

// Admin credentials - MUST be hashed in production
// To generate a hash: bcrypt.hashSync('your-password', 10)
const ADMIN_USERS = [
    {
        username: process.env.ADMIN_USERNAME || 'admin',
        // This is a hashed version of 'hamikdash2024'
        // In production, set ADMIN_PASSWORD_HASH in .env with your own bcrypt hash
        passwordHash: process.env.ADMIN_PASSWORD_HASH ?? null
    }
];

/**
 * The login in force: the one saved from the admin panel (admin_credentials table) if any,
 * otherwise ADMIN_USERNAME / ADMIN_PASSWORD_HASH from the environment.
 * Recovery if the saved login is lost: delete the admin_credentials row → env login works again.
 */
async function getActiveAdmin() {
    const stored = await databaseController.getAdminCredentials();
    if (stored) {
        return { username: stored.username, passwordHash: stored.password_hash, source: 'database' };
    }
    return { ...ADMIN_USERS[0], source: 'env' };
}

// Sessions issued before the last credentials change are invalid (signs out other devices)
databaseController.getAdminCredentials()
    .then((stored) => { if (stored?.updated_at) setSessionsValidAfter(stored.updated_at); })
    .catch((err) => console.warn('admin credentials check:', err?.message || err));

// Generic message for all login failures/lockouts (do not reveal if email exists)
const LOGIN_ERROR_MESSAGE = 'Invalid credentials or account locked.';

// IP-only lockout (server-side, persists across refresh): 5 attempts → 1h, then 24h if locked again
const MAX_LOGIN_ATTEMPTS = 5;
const FIRST_LOCKOUT_MINUTES = 60;
const SUBSEQUENT_LOCKOUT_MINUTES = 24 * 60;

// IP-based rate limit for login: 10 requests per 15 min per IP (blocks brute force before DB)
const loginRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { success: false, message: LOGIN_ERROR_MESSAGE },
    standardHeaders: true,
    legacyHeaders: false
});

/** Get client IP (respects proxy X-Forwarded-For). */
function getClientIp(req) {
    const forwarded = req.headers['x-forwarded-for'];
    if (forwarded) {
        const first = typeof forwarded === 'string' ? forwarded.split(',')[0] : forwarded[0];
        return (first || '').trim() || req.ip || req.socket?.remoteAddress || '';
    }
    return req.ip || req.socket?.remoteAddress || '';
}

/**
 * Admin login endpoint
 * IP rate limit → IP-only lockout (DB-backed, survives refresh). No per-username tracking.
 */
router.post('/login', loginRateLimiter, async (req, res) => {
    try {
        const { username, password } = req.body;
        const clientIp = getClientIp(req);

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                message: 'Username and password required'
            });
        }

        const identifier = String(username).trim();
        if (!identifier) {
            return res.status(400).json({
                success: false,
                message: 'Username and password required'
            });
        }

        const ipLockStatus = await databaseController.getLoginLockStatusByIp(clientIp);
        if (ipLockStatus.isLocked) {
            return res.status(423).json({
                success: false,
                message: LOGIN_ERROR_MESSAGE,
                locked: true,
                lockedUntil: ipLockStatus.lockedUntil ? ipLockStatus.lockedUntil.toISOString() : null,
                remainingTime: ipLockStatus.remainingTime || null
            });
        }

        const activeAdmin = await getActiveAdmin();
        const admin = activeAdmin.username === identifier ? activeAdmin : null;

        if (!admin) {
            const ipResult = await databaseController.recordLoginFailureByIp(clientIp, MAX_LOGIN_ATTEMPTS, FIRST_LOCKOUT_MINUTES, SUBSEQUENT_LOCKOUT_MINUTES);
            if (ipResult.shouldLock) {
                const ipLock = await databaseController.getLoginLockStatusByIp(clientIp);
                return res.status(423).json({
                    success: false,
                    message: LOGIN_ERROR_MESSAGE,
                    locked: true,
                    lockedUntil: ipLock.lockedUntil ? ipLock.lockedUntil.toISOString() : null,
                    remainingTime: ipLock.remainingTime || null
                });
            }
            return res.status(401).json({
                success: false,
                message: LOGIN_ERROR_MESSAGE
            });
        }

        if (!admin.passwordHash) {
            console.warn('⚠️  ADMIN_PASSWORD_HASH not set. Set it in .env (use generate-password-hash.js).');
            return res.status(503).json({
                success: false,
                message: 'Server misconfiguration. Admin login is disabled.'
            });
        }

        let isValidPassword = false;
        if (admin.passwordHash.startsWith('$2b$')) {
            isValidPassword = await bcrypt.compare(password, admin.passwordHash);
        } else {
            // Plain password (development only - NOT secure!)
            isValidPassword = password === admin.passwordHash;
            if (process.env.NODE_ENV === 'production') {
                return res.status(503).json({
                    success: false,
                    message: 'Server misconfiguration. Use bcrypt hash in production.'
                });
            }
            console.warn('⚠️  WARNING: Using plain text password - NOT secure for production!');
        }

        if (!isValidPassword) {
            const ipResult = await databaseController.recordLoginFailureByIp(clientIp, MAX_LOGIN_ATTEMPTS, FIRST_LOCKOUT_MINUTES, SUBSEQUENT_LOCKOUT_MINUTES);
            if (ipResult.shouldLock) {
                const ipLock = await databaseController.getLoginLockStatusByIp(clientIp);
                return res.status(423).json({
                    success: false,
                    message: LOGIN_ERROR_MESSAGE,
                    locked: true,
                    lockedUntil: ipLock.lockedUntil ? ipLock.lockedUntil.toISOString() : null,
                    remainingTime: ipLock.remainingTime || null
                });
            }
            return res.status(401).json({
                success: false,
                message: LOGIN_ERROR_MESSAGE
            });
        }

        await databaseController.clearLoginAttemptsByIp(clientIp);

        const token = generateToken({
            username: admin.username,
            role: 'admin',
            loginTime: new Date().toISOString()
        });
        setAuthCookie(res, token);

        console.log(`✅ Admin logged in: ${identifier}`);

        res.json({
            success: true,
            message: 'Login successful',
            user: { username: admin.username }
        });

    } catch (error) {
        console.error('❌ Login error:', error);
        res.status(500).json({
            success: false,
            message: 'Login failed'
        });
    }
});

/**
 * Admin logout endpoint
 * Clears the HttpOnly cookie
 */
router.post('/logout', (req, res) => {
    clearAuthCookie(res);

    res.json({
        success: true,
        message: 'Logged out successfully'
    });
});

/**
 * Verify admin session
 * Protected route - requires valid session cookie
 */
router.get('/verify', requireAuth, (req, res) => {
    res.json({
        success: true,
        message: 'Session valid',
        user: {
            username: req.admin.username,
            role: req.admin.role
        }
    });
});

// ===== Change the admin login from the panel =====

const credentialsRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { success: false, message: 'יותר מדי ניסיונות. נסו שוב מאוחר יותר.' },
    standardHeaders: true,
    legacyHeaders: false
});

const USERNAME_RE = /^[^\s]{3,64}$/;
const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores anything longer

async function passwordMatches(admin, password) {
    if (!admin?.passwordHash || typeof password !== 'string') return false;
    if (admin.passwordHash.startsWith('$2')) return bcrypt.compare(password, admin.passwordHash);
    // Plain env password (development only)
    return process.env.NODE_ENV !== 'production' && password === admin.passwordHash;
}

router.get('/credentials', requireAuth, async (req, res) => {
    try {
        const admin = await getActiveAdmin();
        res.json({ success: true, username: admin.username, source: admin.source });
    } catch (error) {
        console.error('❌ Get credentials error:', error);
        res.status(500).json({ success: false, message: 'טעינת פרטי ההתחברות נכשלה' });
    }
});

router.put('/credentials', requireAuth, credentialsRateLimiter, async (req, res) => {
    try {
        const { currentPassword, username, newPassword } = req.body || {};
        const clientIp = getClientIp(req);

        const ipLockStatus = await databaseController.getLoginLockStatusByIp(clientIp);
        if (ipLockStatus.isLocked) {
            return res.status(423).json({ success: false, message: 'יותר מדי ניסיונות שגויים. נסו שוב מאוחר יותר.' });
        }

        const admin = await getActiveAdmin();
        if (!(await passwordMatches(admin, currentPassword))) {
            await databaseController.recordLoginFailureByIp(clientIp, MAX_LOGIN_ATTEMPTS, FIRST_LOCKOUT_MINUTES, SUBSEQUENT_LOCKOUT_MINUTES);
            return res.status(403).json({ success: false, message: 'הסיסמה הנוכחית שגויה' });
        }

        const nextUsername = String(username ?? admin.username).trim();
        if (!USERNAME_RE.test(nextUsername)) {
            return res.status(400).json({ success: false, message: 'שם המשתמש חייב להכיל 3–64 תווים, ללא רווחים' });
        }

        const wantsNewPassword = typeof newPassword === 'string' && newPassword.length > 0;
        if (wantsNewPassword) {
            if (newPassword.length < MIN_PASSWORD_LENGTH) {
                return res.status(400).json({ success: false, message: `הסיסמה החדשה חייבת להכיל לפחות ${MIN_PASSWORD_LENGTH} תווים` });
            }
            if (Buffer.byteLength(newPassword, 'utf8') > MAX_PASSWORD_BYTES) {
                return res.status(400).json({ success: false, message: 'הסיסמה החדשה ארוכה מדי' });
            }
        }

        if (!wantsNewPassword && nextUsername === admin.username) {
            return res.status(400).json({ success: false, message: 'לא בוצע שינוי' });
        }

        const passwordHash = wantsNewPassword
            ? await bcrypt.hash(newPassword, 12)
            : (admin.passwordHash.startsWith('$2') ? admin.passwordHash : await bcrypt.hash(currentPassword, 12));

        const changedAt = new Date();
        await databaseController.saveAdminCredentials(nextUsername, passwordHash, changedAt);
        await databaseController.clearLoginAttemptsByIp(clientIp);

        // Sign out every other session, then give this one a fresh token
        setSessionsValidAfter(changedAt);
        setAuthCookie(res, generateToken({
            username: nextUsername,
            role: 'admin',
            loginTime: new Date().toISOString()
        }));

        console.log(`🔐 Admin credentials updated (username: ${nextUsername}${wantsNewPassword ? ', password changed' : ''})`);
        res.json({ success: true, username: nextUsername, source: 'database' });
    } catch (error) {
        console.error('❌ Update credentials error:', error);
        res.status(500).json({ success: false, message: 'עדכון פרטי ההתחברות נכשל' });
    }
});

/**
 * Check session status without requiring auth
 * Used by frontend to check if still logged in
 */
router.get('/check-session', (req, res) => {
    const token = req.cookies?.admin_session;

    if (!token) {
        return res.json({
            authenticated: false
        });
    }

    const { verifyToken } = require('../middleware/authMiddleware');
    const decoded = verifyToken(token);

    res.json({
        authenticated: !!decoded,
        user: decoded ? { username: decoded.username } : null
    });
});

module.exports = router;
