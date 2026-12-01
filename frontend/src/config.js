// Configuration for API URLs
export const WHATSAPP_URL = 'https://wa.me/972539444166';

const isDevelopment = process.env.NODE_ENV === 'development';
// In production, set REACT_APP_API_URL in your build env (e.g. Render) or it falls back to the value below.
// The API lives on a bmikdash.com subdomain so the admin session cookie counts as same-site;
// phone browsers (Safari/iOS) drop it when the API is on a different site such as *.onrender.com.
export const API_BASE_URL = isDevelopment
    ? 'http://localhost:5001'
    : (process.env.REACT_APP_API_URL || 'https://api.bmikdash.com');

/** Public site origin for canonical URLs, Open Graph, and sitemap links */
export const SITE_URL = (process.env.REACT_APP_SITE_URL || 'https://bmikdash.com').replace(/\/$/, '');

export const API_ENDPOINTS = {
    products: `${API_BASE_URL}/api/products`,
    greenInvoice: `${API_BASE_URL}/api/greeninvoice`,
    admin: `${API_BASE_URL}/api/admin`,
    coupons: `${API_BASE_URL}/api/coupons`,
    upload: `${API_BASE_URL}/api/upload`,
    orders: `${API_BASE_URL}/api/orders`,
    comments: `${API_BASE_URL}/api/comments`,
    feedback: `${API_BASE_URL}/api/feedback`,
    newsletter: `${API_BASE_URL}/api/newsletter`,
    gifts: `${API_BASE_URL}/api/gifts`,
    banners: `${API_BASE_URL}/api/banners`,
    faq: `${API_BASE_URL}/api/faq`,
    homepageText: `${API_BASE_URL}/api/homepage-text`,
    bundles: `${API_BASE_URL}/api/bundles`,
    promoSlides: `${API_BASE_URL}/api/promo-slides`,
    announcements: `${API_BASE_URL}/api/announcements`
};
