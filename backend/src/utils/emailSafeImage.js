// backend/src/utils/emailSafeImage.js
//
// Site images are stored as WebP, but some email clients (Outlook for Windows)
// cannot display WebP. For emails, prefer the original JPG/PNG that was kept
// next to the WebP in storage (same key, different extension).

const FALLBACK_EXTENSIONS = ['jpg', 'jpeg', 'png'];
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6h
const cache = new Map(); // webpUrl -> { url, at }

async function urlExists(url, fetchImpl) {
    try {
        const res = await fetchImpl(url, { method: 'HEAD' });
        return res.ok;
    } catch (_) {
        return false;
    }
}

/**
 * Returns an email-friendly image URL: the original JPG/PNG sibling if one
 * exists, otherwise the given URL unchanged. Never throws.
 */
async function emailSafeImageUrl(url, { fetchImpl = globalThis.fetch } = {}) {
    if (!url || typeof url !== 'string') return url;
    const [base, query = ''] = url.split('?');
    if (!/\.webp$/i.test(base) || typeof fetchImpl !== 'function') return url;

    const hit = cache.get(url);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.url;

    const stem = base.replace(/\.webp$/i, '');
    let result = url;
    for (const ext of FALLBACK_EXTENSIONS) {
        const candidate = `${stem}.${ext}${query ? `?${query}` : ''}`;
        // eslint-disable-next-line no-await-in-loop
        if (await urlExists(candidate, fetchImpl)) {
            result = candidate;
            break;
        }
    }
    cache.set(url, { url: result, at: Date.now() });
    return result;
}

module.exports = { emailSafeImageUrl, _cache: cache };
