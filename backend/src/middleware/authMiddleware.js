/**
 * Authentication Middleware
 * Validates admin session from HttpOnly cookies
 */

const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const PLACEHOLDER_SECRET = 'your-super-secret-key-change-in-production';
const MIN_SECRET_LENGTH = 32;

/**
 * Resolve the JWT signing secret.
 * - Production: JWT_SECRET is mandatory; refuse to start without it (a known
 *   fallback would let anyone forge an admin session cookie).
 * - Development: if unset, use a random per-process secret (admin sessions
 *   reset on restart, but the key is never guessable).
 */
function resolveJwtSecret() {
    const secret = (process.env.JWT_SECRET || '').trim();
    const isProduction = process.env.NODE_ENV === 'production';

    if (!secret || secret === PLACEHOLDER_SECRET) {
        if (isProduction) {
            throw new Error(
                'JWT_SECRET is not set (or is the placeholder value). ' +
                'Refusing to start in production. Generate one with: ' +
                "node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\""
            );
        }
        console.warn('⚠️  JWT_SECRET not set — using a random dev-only secret (admin sessions reset on restart).');
        return crypto.randomBytes(48).toString('hex');
    }

    if (secret.length < MIN_SECRET_LENGTH) {
        console.warn(`⚠️  JWT_SECRET is shorter than ${MIN_SECRET_LENGTH} characters — consider a longer random value.`);
    }
    return secret;
}

const JWT_SECRET_OR_FALLBACK = resolveJwtSecret();
const SESSION_DURATION = 24 * 60 * 60 * 1000; // 24 hours in milliseconds

/**
 * Generate JWT token for admin session
 * @param {object} payload - Data to encode in token
 * @returns {string} JWT token
 */
function generateToken(payload) {
    return jwt.sign(payload, JWT_SECRET_OR_FALLBACK, {
        algorithm: 'HS256',
        expiresIn: '24h',
        issuer: 'hamikdash-admin',
        audience: 'hamikdash-panel'
    });
}

/**
 * Verify JWT token
 * @param {string} token - JWT token to verify
 * @returns {object|null} Decoded payload or null if invalid
 */
/**
 * Sessions issued before this moment (ms) are rejected. Moved forward when the admin
 * changes the login, so other open sessions are signed out.
 */
let sessionsValidAfterMs = 0;

function setSessionsValidAfter(date) {
    const ms = new Date(date).getTime();
    // JWT `iat` is in whole seconds — round down so a token issued in the same second stays valid
    if (Number.isFinite(ms)) sessionsValidAfterMs = Math.max(sessionsValidAfterMs, Math.floor(ms / 1000) * 1000);
}

function verifyToken(token) {
    try {
        const decoded = jwt.verify(token, JWT_SECRET_OR_FALLBACK, {
            algorithms: ['HS256'],
            issuer: 'hamikdash-admin',
            audience: 'hamikdash-panel'
        });
        if (sessionsValidAfterMs && (decoded.iat || 0) * 1000 < sessionsValidAfterMs) {
            return null;
        }
        return decoded;
    } catch (error) {
        console.error('❌ Token verification failed:', error.message);
        return null;
    }
}

/**
 * Middleware to check if request has valid admin session
 */
function requireAuth(req, res, next) {
    try {
        // Get token from HttpOnly cookie
        const token = req.cookies?.admin_session;

        if (!token) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required'
            });
        }

        // Verify token
        const decoded = verifyToken(token);

        if (!decoded) {
            return res.status(401).json({
                success: false,
                message: 'Invalid or expired session'
            });
        }

        // Attach user data to request
        req.admin = decoded;
        next();
    } catch (error) {
        console.error('❌ Auth middleware error:', error);
        return res.status(500).json({
            success: false,
            message: 'Authentication error'
        });
    }
}

/**
 * Set authentication cookie with HttpOnly flag
 * @param {object} res - Express response object
 * @param {string} token - JWT token
 */
function setAuthCookie(res, token) {
    const isProduction = process.env.NODE_ENV === 'production';
    // SameSite=None so cookie is sent when admin panel is on a different origin (e.g. bmikdash.com → backend on Render)
    res.cookie('admin_session', token, {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? 'none' : 'lax',  // 'none' allows cookie on cross-origin requests (required for presign from different domain)
        maxAge: SESSION_DURATION,
        path: '/',
        domain: isProduction ? process.env.COOKIE_DOMAIN : undefined
    });
}

/**
 * Clear authentication cookie
 * @param {object} res - Express response object
 */
function clearAuthCookie(res) {
    const isProduction = process.env.NODE_ENV === 'production';
    res.clearCookie('admin_session', {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? 'none' : 'lax',
        path: '/'
    });
}

module.exports = {
    generateToken,
    verifyToken,
    setSessionsValidAfter,
    requireAuth,
    setAuthCookie,
    clearAuthCookie,
    SESSION_DURATION
};

