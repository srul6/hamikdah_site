import React, { useCallback, useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider, CssBaseline, Box, CircularProgress } from '@mui/material';
import { CacheProvider } from '@emotion/react';
import createCache from '@emotion/cache';
import { prefixer } from 'stylis';
import rtlPlugin from 'stylis-plugin-rtl';
import theme, { tokens } from './theme';
import { API_ENDPOINTS } from '../config';
import { UNAUTHORIZED_EVENT } from './api';
import { FeedbackProvider } from './components/feedback';
import AdminLayout from './components/AdminLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import OrdersPage from './pages/OrdersPage';
import ProductsPage from './pages/ProductsPage';
import ProductEditorPage from './pages/ProductEditorPage';
import BundlesPage from './pages/BundlesPage';
import GiftsPage from './pages/GiftsPage';
import CouponsPage from './pages/CouponsPage';
import PromoSlidesPage from './pages/PromoSlidesPage';
import AnnouncementsPage from './pages/AnnouncementsPage';
import BannersPage from './pages/BannersPage';
import HomepageTextPage from './pages/HomepageTextPage';
import FaqPage from './pages/FaqPage';
import ReviewsPage from './pages/ReviewsPage';
import CredentialsPage from './pages/CredentialsPage';
import FeedbackPage from './pages/FeedbackPage';
import NewsletterSubscribersPage from './pages/NewsletterSubscribersPage';
import CampaignsPage from './newsletter/CampaignsPage';
import CampaignEditorRoute from './newsletter/CampaignEditorPage';

const SESSION_CHECK_MS = 5 * 60 * 1000;

// Admin-only emotion cache that mirrors every style for RTL (left ↔ right).
// Write styles in LTR terms or with logical properties (insetInlineStart, textAlign: 'end').
const rtlCache = createCache({ key: 'admin-rtl', stylisPlugins: [prefixer, rtlPlugin] });

async function checkSession() {
  const res = await fetch(`${API_ENDPOINTS.admin}/check-session`, { credentials: 'include' });
  const data = await res.json().catch(() => ({}));
  return !!data.authenticated;
}

/**
 * Standalone admin application, mounted at /admin/* outside the public site chrome.
 */
export default function AdminApp() {
  const [status, setStatus] = useState('checking'); // checking | in | out
  const [loginNotice, setLoginNotice] = useState('');

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'ניהול | חנות המקדש';
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex, nofollow';
    document.head.appendChild(robots);
    return () => {
      document.title = prevTitle;
      robots.remove();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    checkSession()
      .then((ok) => { if (!cancelled) setStatus(ok ? 'in' : 'out'); })
      .catch(() => { if (!cancelled) setStatus('out'); });
    return () => { cancelled = true; };
  }, []);

  const expireSession = useCallback(() => {
    setLoginNotice('פג תוקף ההתחברות. יש להתחבר מחדש.');
    setStatus('out');
  }, []);

  // Any 401 from an admin call, or the periodic check, returns to login
  useEffect(() => {
    if (status !== 'in') return undefined;
    window.addEventListener(UNAUTHORIZED_EVENT, expireSession);
    const interval = setInterval(async () => {
      try {
        if (!(await checkSession())) expireSession();
      } catch (_) {
        /* network blip — try again next interval */
      }
    }, SESSION_CHECK_MS);
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, expireSession);
      clearInterval(interval);
    };
  }, [status, expireSession]);

  const handleLogout = useCallback(async () => {
    try {
      await fetch(`${API_ENDPOINTS.admin}/logout`, { method: 'POST', credentials: 'include' });
    } catch (e) {
      console.error('Logout error:', e);
    }
    setLoginNotice('');
    setStatus('out');
  }, []);

  return (
    <CacheProvider value={rtlCache}>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <FeedbackProvider>
        {status === 'checking' ? (
          <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', backgroundColor: tokens.bg }}>
            <CircularProgress size={28} sx={{ color: tokens.textSubtle }} />
          </Box>
        ) : status === 'out' ? (
          <LoginPage
            notice={loginNotice}
            onLoggedIn={() => { setLoginNotice(''); setStatus('in'); }}
          />
        ) : (
          <AdminLayout onLogout={handleLogout}>
            <Routes>
              <Route index element={<DashboardPage />} />
              <Route path="orders" element={<OrdersPage />} />
              <Route path="coupons" element={<CouponsPage />} />
              <Route path="feedback" element={<FeedbackPage />} />
              <Route path="newsletter/subscribers" element={<NewsletterSubscribersPage />} />
              <Route path="newsletter/campaigns" element={<CampaignsPage />} />
              <Route path="newsletter/campaigns/:campaignId" element={<CampaignEditorRoute />} />
              <Route path="products" element={<ProductsPage />} />
              <Route path="products/new" element={<ProductEditorPage />} />
              <Route path="products/:productId" element={<ProductEditorPage />} />
              <Route path="bundles" element={<BundlesPage />} />
              <Route path="gifts" element={<GiftsPage />} />
              <Route path="promo-slides" element={<PromoSlidesPage />} />
              <Route path="announcements" element={<AnnouncementsPage />} />
              <Route path="banners" element={<BannersPage />} />
              <Route path="homepage-text" element={<HomepageTextPage />} />
              <Route path="faq" element={<FaqPage />} />
              <Route path="reviews" element={<ReviewsPage />} />
              <Route path="credentials" element={<CredentialsPage />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </AdminLayout>
        )}
      </FeedbackProvider>
    </ThemeProvider>
    </CacheProvider>
  );
}
