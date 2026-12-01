// backend/src/utils/storageKeys.js
//
// Folder layout for files in R2 (cdn.bmikdash.com). Keys are always built on
// the server from whitelisted parts — the client only says what the image is
// for (folder/role), never the key itself.
//
//   products/<id>-<english-name>/homepage/
//                               /gallery/
//                               /hero/
//                               /included/
//                               /children-playing/
//                               /colors/<color-name>/
//   products/unsorted/<role>/          (product not saved yet)
//   bundles/
//   reviews/
//   gifts/
//   banners/
//   promo-slides/
//   pages/homepage-text/
//   newsletter/                        (campaign email images, JPG/PNG)
//   uploads/<user>/                    (legacy / unknown folder)

const crypto = require('crypto');

/** Uploader `folder` values that belong to a single product → subfolder name. */
const PRODUCT_ROLES = {
    homepage: 'homepage',
    gallery: 'gallery',
    hero: 'hero',
    included: 'included',
    children: 'children-playing',
    'children-playing': 'children-playing',
    colors: 'colors'
};

/** Uploader `folder` values that are site-wide → top-level path. */
const SITE_FOLDERS = {
    bundles: 'bundles',
    comments: 'reviews',
    reviews: 'reviews',
    gifts: 'gifts',
    banners: 'banners',
    'promo-slides': 'promo-slides',
    'homepage-text': 'pages/homepage-text',
    newsletter: 'newsletter'
};

/** Lowercase ASCII slug for one path segment ("Beige/Light Blue" → "beige-light-blue"). */
function slugifySegment(value, maxLength = 60) {
    return String(value ?? '')
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, maxLength)
        .replace(/-+$/g, '');
}

/** "1-ariel-hamikdash-kit" — id keeps it unique and stable if the name changes. */
function productFolderName(product) {
    const id = Number(product?.id);
    if (!Number.isInteger(id) || id <= 0) return 'unsorted';
    const name = slugifySegment(product?.name_en || product?.nameEn || '');
    return name ? `${id}-${name}` : String(id);
}

/** Color subfolder: English name if available, else "color-<n>". */
function colorFolderName(color, index = 0) {
    const name = slugifySegment(color?.name_en || color?.nameEn || color?.name || '');
    return name || `color-${Number(index) + 1}`;
}

/**
 * Directory (no trailing slash) for an upload.
 * @param {object} p
 * @param {string} [p.folder]      uploader role, e.g. "gallery", "comments"
 * @param {object} [p.product]     { id, name_en } when the image belongs to a saved product
 * @param {string} [p.colorName]   for folder "colors"
 * @param {string} [p.userId]      fallback for unknown folders
 */
function buildUploadDir({ folder, product, colorName, userId } = {}) {
    const f = String(folder || '').trim().toLowerCase();

    if (Object.prototype.hasOwnProperty.call(PRODUCT_ROLES, f)) {
        const role = PRODUCT_ROLES[f];
        const base = `products/${product ? productFolderName(product) : 'unsorted'}/${role}`;
        if (role === 'colors') {
            const color = slugifySegment(colorName || '');
            return color ? `${base}/${color}` : base;
        }
        return base;
    }

    if (Object.prototype.hasOwnProperty.call(SITE_FOLDERS, f)) {
        return SITE_FOLDERS[f];
    }

    const user = String(userId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'anonymous';
    return `uploads/${user}`;
}

/** Full object key with a random file name. */
function buildUploadKey({ ext, uuid = crypto.randomUUID(), ...dirOptions } = {}) {
    const safeExt = String(ext || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
    return `${buildUploadDir(dirOptions)}/${uuid}.${safeExt}`;
}

/** True if `key` is a key this app would generate for this admin (used by /upload/confirm). */
function isManagedUploadKey(key, userId) {
    const k = String(key || '');
    if (!k || k.includes('..') || k.startsWith('/') || !/^[a-zA-Z0-9_./-]+$/.test(k)) return false;
    const user = String(userId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'anonymous';
    if (k.startsWith(`uploads/${user}/`)) return true;
    const roots = ['products/', ...new Set(Object.values(SITE_FOLDERS).map((d) => `${d}/`))];
    return roots.some((r) => k.startsWith(r));
}

module.exports = {
    isManagedUploadKey,
    PRODUCT_ROLES,
    SITE_FOLDERS,
    slugifySegment,
    productFolderName,
    colorFolderName,
    buildUploadDir,
    buildUploadKey
};
