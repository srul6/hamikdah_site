/**
 * Client-side WebP conversion for admin uploads.
 * Re-encodes images as WebP *before* upload, at their ORIGINAL dimensions
 * (never resized), with gentle compression so sharpness is preserved.
 *
 * Returns { file, converted, reason, originalSize, newSize }.
 * `reason` explains why a file was not converted; see BLOCKING_REASONS.
 */

// Lossy quality for photos (JPEG etc.). High on purpose: visually indistinguishable
// from the original while still much smaller than JPEG at the same quality.
export const WEBP_QUALITY = 0.92;
// Graphics (PNG/BMP: text, logos, transparency) are encoded losslessly — lossy WebP
// smears coloured edges and text. Chrome/Firefox/Edge treat quality 1 as lossless.
const LOSSLESS_QUALITY = 1;
const LOSSLESS_SOURCE_TYPES = ['image/png', 'image/bmp'];

/** Reasons that mean "could not produce a WebP" — the uploader refuses these. */
export const BLOCKING_REASONS = ['no-webp-support', 'decode-failed', 'encode-failed'];

let webpSupportPromise = null;

/** Whether this browser can *encode* WebP via canvas (Safari cannot). */
export function canEncodeWebp() {
    if (!webpSupportPromise) {
        webpSupportPromise = new Promise((resolve) => {
            try {
                const c = document.createElement('canvas');
                c.width = 1;
                c.height = 1;
                c.toBlob((b) => resolve(!!b && b.type === 'image/webp'), 'image/webp', 0.8);
            } catch (_) {
                resolve(false);
            }
        });
    }
    return webpSupportPromise;
}

/** True if a GIF has more than one frame (converting it would freeze the animation). */
async function isAnimatedGif(file) {
    try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let frames = 0;
        // Each frame starts with a Graphic Control Extension: 0x21 0xF9 0x04
        for (let i = 0; i < bytes.length - 3; i++) {
            if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04) {
                frames += 1;
                if (frames > 1) return true;
            }
        }
        return false;
    } catch (_) {
        return true; // unknown → don't risk breaking an animation
    }
}

async function decode(file) {
    // createImageBitmap honours EXIF orientation (phone photos stay upright)
    if (typeof createImageBitmap === 'function') {
        try {
            return await createImageBitmap(file, { imageOrientation: 'from-image' });
        } catch (_) {
            /* fall back to <img> */
        }
    }
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        await img.decode();
        return img;
    } finally {
        URL.revokeObjectURL(url);
    }
}

function toBlob(canvas, type, quality) {
    return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

function webpName(name) {
    const base = String(name || 'image').replace(/\.[^.]+$/, '');
    return `${base || 'image'}.webp`;
}

export async function compressImageToWebp(file, { quality = WEBP_QUALITY } = {}) {
    const originalSize = file?.size || 0;
    const unchanged = (reason) => ({ file, converted: false, reason, originalSize, newSize: originalSize });

    if (!file || !file.type || !file.type.startsWith('image/')) return unchanged('not-image');
    // Already WebP: upload as-is (re-encoding would only lose quality)
    if (file.type === 'image/webp') return unchanged('already-webp');
    if (file.type === 'image/svg+xml') return unchanged('svg');
    if (file.type === 'image/gif' && (await isAnimatedGif(file))) return unchanged('animated-gif');
    if (!(await canEncodeWebp())) return unchanged('no-webp-support');

    let source;
    try {
        source = await decode(file);
    } catch (_) {
        return unchanged('decode-failed');
    }

    try {
        const w = source.width || source.naturalWidth;
        const h = source.height || source.naturalHeight;
        if (!w || !h) return unchanged('decode-failed');

        // Original dimensions — no resizing
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(source, 0, 0);

        const lossless = LOSSLESS_SOURCE_TYPES.includes(file.type);
        let blob = await toBlob(canvas, 'image/webp', lossless ? LOSSLESS_QUALITY : quality);
        if (!blob || blob.type !== 'image/webp') return unchanged('encode-failed');

        // Rare: lossless WebP bigger than the source PNG (e.g. a photo saved as PNG).
        // Fall back to very-high-quality lossy so the upload doesn't grow.
        if (lossless && blob.size > originalSize) {
            const lossy = await toBlob(canvas, 'image/webp', 0.95);
            if (lossy && lossy.type === 'image/webp' && lossy.size < blob.size) blob = lossy;
        }

        const out = new File([blob], webpName(file.name), {
            type: 'image/webp',
            lastModified: Date.now()
        });
        return { file: out, converted: true, reason: null, originalSize, newSize: out.size };
    } catch (_) {
        return unchanged('encode-failed');
    } finally {
        if (source && typeof source.close === 'function') source.close();
    }
}

/**
 * Email images (newsletter): Outlook can't show WebP, so these stay JPG/PNG.
 * Wide images are scaled down to `maxWidth` (emails are 600px; 1200 keeps them sharp on retina).
 * PNG with transparency stays PNG; everything else becomes a JPEG.
 */
export async function prepareEmailImage(file, { maxWidth = 1200, quality = 0.86 } = {}) {
    const originalSize = file?.size || 0;
    const unchanged = (reason) => ({ file, converted: false, reason, originalSize, newSize: originalSize });
    if (!file || !file.type || !file.type.startsWith('image/')) return unchanged('not-image');
    if (file.type === 'image/gif') return unchanged('gif');

    let source;
    try {
        source = await decode(file);
    } catch (_) {
        return unchanged('decode-failed');
    }
    try {
        const w = source.width || source.naturalWidth;
        const h = source.height || source.naturalHeight;
        if (!w || !h) return unchanged('decode-failed');
        const scale = Math.min(1, maxWidth / w);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        const ctx = canvas.getContext('2d');
        const keepPng = file.type === 'image/png';
        if (!keepPng) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        const type = keepPng ? 'image/png' : 'image/jpeg';
        const blob = await toBlob(canvas, type, keepPng ? undefined : quality);
        if (!blob) return unchanged('encode-failed');
        // Already small and the right format? keep the original bytes
        if (scale === 1 && file.type === type && blob.size >= originalSize) return unchanged('kept');
        const base = String(file.name || 'image').replace(/\.[^.]+$/, '') || 'image';
        const out = new File([blob], `${base}.${keepPng ? 'png' : 'jpg'}`, { type, lastModified: Date.now() });
        return { file: out, converted: true, reason: null, originalSize, newSize: out.size };
    } catch (_) {
        return unchanged('encode-failed');
    } finally {
        if (source && typeof source.close === 'function') source.close();
    }
}

export function formatBytes(n) {
    if (!n && n !== 0) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
