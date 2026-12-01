# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

E-commerce site for bmikdash.com (Hebrew-first, RTL, with an English toggle). It is a monorepo with no workspace tooling: `backend/` (Express, CommonJS) and `frontend/` (Create React App, React 18, MUI) each have their own `package.json` and `node_modules`. `shared/` and `reviews/` are empty.

## Commands

```bash
# Backend (port 5001)
cd backend && npm start
cd backend && npm test                                   # node:test, runs tests/**/*.test.js
cd backend && node --test tests/productPricing.test.js   # a single test file
cd backend && node --test --test-name-pattern="percentage" tests/productPricing.test.js

# Frontend (port 3000, talks to http://localhost:5001 in development)
cd frontend && npm start
cd frontend && npm run build                             # CRA build -> frontend/build/

# Preview newsletter emails -> backend/tmp/newsletter-email-preview-{he,en}.html
cd backend && node scripts/preview-newsletter-email.js
```

- There is no linter or formatter config, and the frontend has no tests.
- The root `npm run dev` calls `npm run dev` in `backend/`, but the backend has no `dev` script. Start the two apps separately instead.

## Local environment = production data

`backend/.env` points at the **live** Neon Postgres database (`NEON_DATABASE_URL`) and the **live** Cloudflare R2 bucket (served at cdn.bmikdash.com). There is no dev or staging data. Any local admin-panel save, upload, or DB/R2 script changes the live site, so back up first and confirm with the user. When you add a new stored value (an enum-like key or URL format), the live site must be deployed before or together with saving it. Otherwise the deployed code won't recognize the value.

## Deployment

The app is one Render service (`hamikdah-site.onrender.com`):
- Build: `npm run build` at the repo root (builds the frontend).
- Start: `cd backend && npm install && npm start`.

Express serves `frontend/build` and falls back to `index.html` for SPA routes. `REACT_APP_*` variables are baked in at build time. In production the backend refuses to start without a real `JWT_SECRET`. `deploy.sh` lists the required environment variables.

## Backend architecture

- **`src/app.js`** mounts every `/api/*` router. It also handles a few routes outside the API:
  - `/product/<numeric-id>` → 301 redirect to the Hebrew SEO slug.
  - A dynamic `/sitemap.xml` built from products and active bundles.
  - Cache headers for the static build.
  - The SPA catch-all.

  Routers must be registered before the catch-all.
- **Database:** there are no migration files. `src/controllers/databaseController.js` (~3k lines, raw `pg` SQL) owns almost all queries. Each feature creates its tables and columns idempotently through `ensure*Schema()` functions (`CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`), called lazily before queries and, for promo slides, at startup. To add a column, extend the relevant `ensure*Schema`.
- **Layers:** `routes/` → `controllers/` → `services/` (GreenInvoice payments, Resend/nodemailer email, Google Sheets order export, newsletter). Pure logic lives in `src/utils/`, which is what the tests cover.
- **Admin auth:** `middleware/authMiddleware.js` uses a JWT in an HttpOnly cookie. Admin endpoints use `requireAuth, requireAdmin`. The login is the row in `admin_credentials` (set from the admin's "פרטי התחברות" page) when it exists, otherwise `ADMIN_USERNAME`/`ADMIN_PASSWORD_HASH`. If the saved login is lost, deleting that row restores the env-var login. Changing it signs out all other sessions (`setSessionsValidAfter`).
- **Checkout and payments:** `greenInvoiceController.getPaymentForm` re-prices the cart on the server. It uses `productPricing.priceCheckoutItems` and `bundleCheckout.priceMixedCheckoutItems`, never client prices. It also validates input, applies coupons, checks stock, and creates a GreenInvoice payment page. `webhook` (`/api/greeninvoice/webhook/:secret`) finalizes the order, sends emails, and exports the order to Google Sheets. The `/test*` routes are blocked in production.
- **Storage:** R2 is accessed through the S3 SDK. `utils/storageKeys.js` builds every object key on the server from whitelisted parts, for example `products/<id>-<english-name>/{homepage,gallery,hero,included,children-playing,colors/<color>}/`, plus `reviews/`, `gifts/`, `promo-slides/` and `pages/homepage-text/`. The client only sends the folder or role, never the key.

## Frontend architecture

- **`src/App.jsx`** defines routes and owns cart state. Product pages live at `/product/:productSlug`, and `ProductPageRouter` picks a product-specific page component. Bundles live at `/bundle/:slug`.
- **API URLs:** these come from `src/config.js` (`API_ENDPOINTS`); thin wrappers are in `src/api/`.
- **Admin panel:** a separate app in `src/admin/` mounted at `/admin/*` (lazy-loaded, outside the public site layout and analytics). It's Hebrew/RTL, with its own MUI theme (`admin/theme.js`) inside an emotion cache using `stylis-plugin-rtl`, which mirrors left/right in every style. Write admin styles in LTR terms or with logical properties (`insetInlineStart`, `textAlign: 'end'`). Pages are in `admin/pages/`, navigation in `admin/navigation.js`, and shared UI (fields with labels above inputs, `FormDialog`, `StatusPill`, …) in `admin/components/ui.jsx`. Toasts and confirm dialogs come from `useNotify()`/`useConfirm()` (`admin/components/feedback.jsx`), never `alert()`/`confirm()`. API calls go through `admin/api.js`, which returns to the login screen on a 401.
- **Contexts:** cart, bundles, language, form data, gifts and newsletter.
- **i18n:** copy lives in `src/translations/translations.js`, and `LanguageContext` provides `language` (`'HE'` / `'EN'`), `isHebrew` and `isEnglish`. The backend loads this same file for email copy (`backend/src/translations/frontendTranslations.js`, read via `vm`), so it must stay plain, evaluable JS.
- **Analytics:** GTM/GA4, Google Ads, Meta Pixel and Clarity are gated by the cookie-consent system in `src/consent/`. Purchase conversions go through `consent/trackPurchaseConversion.js`.

## Code mirrored between backend and frontend

Some logic exists in both apps and must be kept in sync by hand:
- `utils/productPricing.js`: discount math in agorot (integer cents). The stored `price` column is always the regular price; the discounted price is derived and never stored.
- `utils/giftSlots.js`.
- `utils/productSlug.js` (the frontend's `bundleSlug.js` follows the same conventions).

The backend copy is authoritative at checkout.

## Images

- **Format:** all site images are WebP; the admin uploader enforces this through `frontend/src/utils/compressImage.js`.
- **Exceptions that stay JPG/PNG on purpose:**
  - Social previews (`og:image`, `twitter:image`) and the SEO fallback `mikdash.jpg`.
  - The favicon.
  - Newsletter email images, because Outlook can't show WebP. `backend/src/utils/emailSafeImage.js` swaps in the JPG/PNG original that is stored next to each WebP file.
- **Matching by filename:** code that matches image URLs by filename must leave out the extension (for example `CARD_HOVER_IMAGE_MARKERS`).
- **Migration backups:** `.image-migration-backup/` (gitignored) holds the migration backups and the URL mappings.
