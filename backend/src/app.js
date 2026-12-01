// backend/src/app.js
const express = require('express');
require('dotenv').config();
const productsRouter = require('./routes/products');
const path = require('path');
const cors = require('cors');
const cookieParser = require('cookie-parser');

/** Cache-Control: hashed webpack assets (CRA) — 1 year; images/video/fonts — 30 days; HTML — no cache */
const CACHE_IMMUTABLE_SEC = 31536000; // 1 year
const CACHE_MEDIA_SEC = 2592000; // 30 days

function setSpaBuildCacheHeaders(res, filePath) {
    const base = path.basename(filePath);
    const ext = path.extname(filePath).toLowerCase();

    if (base === 'index.html') {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        return;
    }

    // CRA: main.<hash>.js/css and <id>.<hash>.chunk.js
    if (/\.[a-f0-9]{8,}\.(js|mjs|css)$/i.test(base) || /\.[a-f0-9]{8,}\.chunk\.(js|mjs|css)$/i.test(base)) {
        res.setHeader('Cache-Control', `public, max-age=${CACHE_IMMUTABLE_SEC}, immutable`);
        return;
    }

    const longCacheMediaExt = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico', '.avif', '.bmp',
        '.mp4', '.webm', '.mov', '.m4v', '.woff', '.woff2', '.ttf', '.otf', '.eot'];
    if (longCacheMediaExt.includes(ext)) {
        res.setHeader('Cache-Control', `public, max-age=${CACHE_MEDIA_SEC}`);
        return;
    }

    if (ext === '.map') {
        res.setHeader('Cache-Control', `public, max-age=${CACHE_IMMUTABLE_SEC}, immutable`);
        return;
    }

    if (ext === '.js' || ext === '.css') {
        res.setHeader('Cache-Control', `public, max-age=${CACHE_IMMUTABLE_SEC}, immutable`);
        return;
    }

    if (base === 'asset-manifest.json' || base === 'manifest.json') {
        res.setHeader('Cache-Control', 'no-cache');
        return;
    }

    res.setHeader('Cache-Control', `public, max-age=${CACHE_MEDIA_SEC}`);
}

const app = express();
// Keep the raw body for webhook signature checks (Resend)
app.use(express.json({
    limit: '1mb',
    verify: (req, res, buf) => {
        if (req.originalUrl && req.originalUrl.startsWith('/api/newsletter/resend-webhook')) req.rawBody = buf;
    }
}));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser()); // Parse cookies
app.set('trust proxy', 1);

// Clickjacking protection (X-Frame-Options is ignored as a <meta> tag; must be an HTTP header)
app.use((req, res, next) => {
    res.setHeader('X-Frame-Options', 'DENY');
    next();
});

// Fonts for newsletter emails: mail apps load them cross-origin, so they need CORS.
// Mounted before the CORS check, which would reject unknown origins (mail apps).
app.use('/fonts', express.static(path.join(__dirname, '../public/fonts'), {
    fallthrough: false,
    setHeaders(res) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', `public, max-age=${CACHE_MEDIA_SEC}, immutable`);
    }
}));

// CORS configuration - set FRONTEND_URL / BACKEND_URL in env; optional hardcoded origins below
const allowedOrigins = [
    'https://bmikdash.com',
    'https://www.bmikdash.com',
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:5001',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:3001',
    'http://127.0.0.1:5001',
    process.env.FRONTEND_URL,
    process.env.BACKEND_URL?.replace(/\/api\/?$/, ''),
    'https://hamikdash.onrender.com',
    'https://hamikdah-site-fronteand.onrender.com',
    'https://hamikdah-site.onrender.com',
    'https://www.google.co.il',
    'https://google.co.il'
].filter(Boolean);

function isLocalDevOrigin(origin) {
    if (process.env.NODE_ENV === 'production') return false;
    try {
        const { hostname } = new URL(origin);
        return hostname === 'localhost' || hostname === '127.0.0.1';
    } catch (_) {
        return false;
    }
}

app.use(cors({
    origin: function (origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.indexOf(origin) !== -1) return callback(null, true);
        if (isLocalDevOrigin(origin)) return callback(null, true);
        if (process.env.NODE_ENV !== 'production') {
            console.log('⚠️  CORS blocked origin:', origin);
        }
        return callback(new Error('The CORS policy for this site does not allow access from the specified Origin.'), false);
    },
    credentials: true
}));

// Request logging (development only)
if (process.env.NODE_ENV !== 'production') {
    app.use((req, res, next) => {
        console.log(`${req.method} ${req.path}`);
        next();
    });
}

// api.bmikdash.com is for the API only: send page visits to the real site so no
// duplicate (and broken) copy of the website lives on the API host
const API_ONLY_HOST = 'api.bmikdash.com';
app.use((req, res, next) => {
    if (req.hostname !== API_ONLY_HOST) return next();
    if (req.path.startsWith('/api/') || req.path.startsWith('/images/') || req.path.startsWith('/fonts/')) return next();
    return res.redirect(301, `https://bmikdash.com${req.originalUrl}`);
});

// Serve product images statically (30-day cache)
app.use('/images', express.static(path.join(__dirname, '../public/images'), {
    setHeaders(res) {
        res.setHeader('Cache-Control', `public, max-age=${CACHE_MEDIA_SEC}`);
    }
}));

// API routes - these must come BEFORE the catch-all route
app.use('/api/products', productsRouter);
app.use('/api/greeninvoice', require('./routes/greenInvoice'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/coupons', require('./routes/coupons'));
app.use('/api/upload', require('./routes/upload'));
app.use('/api/comments', require('./routes/comments'));
app.use('/api/feedback', require('./routes/feedback'));
app.use('/api/newsletter/resend-webhook', require('./routes/newsletterWebhook'));
app.use('/api/newsletter/admin', require('./routes/newsletterAdmin'));
app.use('/api/newsletter', require('./routes/newsletter'));
app.use('/api/gifts', require('./routes/gifts'));
app.use('/api/banners', require('./routes/banners'));
app.use('/api/faq', require('./routes/faq'));
app.use('/api/homepage-text', require('./routes/homepageText'));
app.use('/api/bundles', require('./routes/bundles'));
app.use('/api/promo-slides', require('./routes/promoSlides'));
app.use('/api/announcements', require('./routes/announcements'));

const { databaseController } = require('./config/database');
const { ensurePromoSlidesSchema } = require('./controllers/promoSlidesController');
const {
    getProductSlug,
    isNumericProductParam,
    buildProductSlugMap
} = require('./utils/productSlug');

// Sitemap / public URLs: prefer the real domain, not the Render preview URL
const SITE_ORIGIN = (
    process.env.PUBLIC_SITE_URL ||
    process.env.SITE_URL ||
    (process.env.NODE_ENV !== 'production' ? process.env.FRONTEND_URL : null) ||
    'https://bmikdash.com'
).replace(/\/$/, '');

/**
 * Legacy numeric product URLs → HTTP 301 to Hebrew SEO slug.
 * Hebrew slug paths fall through to the SPA.
 */
app.get('/product/:param', async (req, res, next) => {
    const param = req.params.param;
    if (!isNumericProductParam(param)) {
        return next();
    }

    try {
        const [product, allProducts] = await Promise.all([
            databaseController.getProductById(param),
            databaseController.getAllProducts()
        ]);

        if (!product) {
            return next();
        }

        const list = Array.isArray(allProducts) ? allProducts : [product];
        const slug = getProductSlug(product, list);
        if (!slug) {
            return next();
        }

        const location = `/product/${encodeURIComponent(slug)}`;
        res.setHeader('Cache-Control', 'no-cache');
        return res.redirect(301, location);
    } catch (error) {
        console.warn('Legacy product ID redirect failed:', error?.message || error);
        return next();
    }
});

/** Dynamic sitemap with Hebrew product slug URLs (canonical). */
app.get('/sitemap.xml', async (req, res) => {
    try {
        const products = await databaseController.getAllProducts();
        const list = Array.isArray(products) ? products : [];
        const slugMap = buildProductSlugMap(list);

        // Legal pages (terms/returns/privacy) are noindex — keep them out of the sitemap
        const staticPaths = ['/', '/about', '/accessibility'];
        const urls = staticPaths.map((p) => ({
            loc: `${SITE_ORIGIN}${p === '/' ? '' : p}`,
            priority: p === '/' ? '1.0' : '0.6'
        }));

        for (const product of list) {
            const slug = slugMap.get(Number(product.id)) || slugMap.get(String(product.id));
            if (!slug) continue;
            urls.push({
                loc: `${SITE_ORIGIN}/product/${encodeURIComponent(slug)}`,
                priority: '0.8'
            });
        }

        try {
            await databaseController.ensureBundlesSchema();
            const bundlesResult = await databaseController.pool.query(
                `SELECT slug FROM bundles WHERE is_active = TRUE ORDER BY sort_order ASC, id ASC`
            );
            for (const row of bundlesResult.rows || []) {
                const slug = row?.slug != null ? String(row.slug).trim() : '';
                if (!slug) continue;
                urls.push({
                    loc: `${SITE_ORIGIN}/bundle/${encodeURIComponent(slug)}`,
                    priority: '0.7'
                });
            }
        } catch (bundleErr) {
            console.warn('sitemap bundles:', bundleErr?.message || bundleErr);
        }

        const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url>
    <loc>${u.loc}</loc>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>
`;

        res.setHeader('Content-Type', 'application/xml; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.status(200).send(body);
    } catch (error) {
        console.error('sitemap.xml error:', error);
        return res.status(500).send('<!-- sitemap error -->');
    }
});

// Serve static files from the React build (hashed JS/CSS long cache; HTML no cache)
app.use(express.static(path.join(__dirname, '../../frontend/build'), {
    setHeaders: setSpaBuildCacheHeaders
}));

// Handle API routes that weren't matched above
app.all('/api/*', (req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
});

// SPA routes: serve React app (always revalidate — fresh HTML after deploy)
const indexPath = path.join(__dirname, '../../frontend/build/index.html');
const sendIndex = (req, res) => {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(indexPath);
};
app.get('/admin', sendIndex);
app.get('/terms', sendIndex);
app.get('/site-terms', sendIndex);
app.get('/privacy', sendIndex);
app.get('/returns', sendIndex);
app.get('/about', sendIndex);
app.get('/payment/success', sendIndex);
app.get('/payment/failure', sendIndex);
app.get('/payment/cancel', sendIndex);
app.get('*', sendIndex);

const PORT = process.env.PORT || 5001;

// Idempotent schema helpers (same pattern as other ensure* calls on demand / startup)
ensurePromoSlidesSchema().catch((err) => {
    console.warn('ensurePromoSlidesSchema:', err?.message || err);
});

// Finish newsletter campaigns that were mid-send when the server restarted
require('./services/newsletterCampaignService').resumeInterrupted();

// Production-ready server startup
if (process.env.NODE_ENV === 'production') {
    // Production: minimal logging, use process.env.PORT
    app.listen(process.env.PORT, () => {
        console.log('🚀 Hamikdash backend deployed successfully');
        console.log('✅ Using Neon PostgreSQL + Cloudflare R2');
    });
} else {
    // Development: detailed logging, local port
    app.listen(PORT, () => {
        console.log(`🔧 Backend running on port ${PORT}`);
        console.log('🔄 Development mode - detailed logging enabled');
        console.log('✅ Using Neon PostgreSQL + Cloudflare R2 - always accessible!');
    });
}