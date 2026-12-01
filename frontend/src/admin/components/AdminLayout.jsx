import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Box, Drawer, IconButton, Typography, Button, Tooltip, useMediaQuery
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import LogoutIcon from '@mui/icons-material/Logout';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { NAV_GROUPS, adminPath } from '../navigation';
import { tokens } from '../theme';

function BrandMark() {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
      <Box
        sx={{
          width: 28,
          height: 28,
          borderRadius: '8px',
          backgroundColor: tokens.brand,
          color: '#fff',
          display: 'grid',
          placeItems: 'center',
          fontWeight: 700,
          fontSize: '0.9rem',
          boxShadow: 'inset 0 -1px 0 rgba(0,0,0,0.15)'
        }}
        aria-hidden
      >
        מ
      </Box>
      <Box sx={{ lineHeight: 1.15 }}>
        <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem' }}>חנות המקדש</Typography>
        <Typography sx={{ fontSize: '0.75rem', color: tokens.textMuted }}>ניהול האתר</Typography>
      </Box>
    </Box>
  );
}

function NavItem({ item, onNavigate }) {
  const Icon = item.icon;
  return (
    <Box
      component={NavLink}
      to={adminPath(item.path)}
      end={item.end}
      onClick={onNavigate}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.25,
        px: 1.25,
        py: 0.875,
        borderRadius: `${tokens.radiusSm}px`,
        color: tokens.textMuted,
        textDecoration: 'none',
        fontSize: '0.875rem',
        fontWeight: 500,
        transition: 'background-color 120ms ease, color 120ms ease',
        '& svg': { fontSize: 19, color: tokens.textSubtle, transition: 'color 120ms ease' },
        '&:hover': { backgroundColor: 'rgba(24,24,27,0.05)', color: tokens.text, '& svg': { color: tokens.text } },
        '&.active': {
          backgroundColor: tokens.surface,
          color: tokens.text,
          fontWeight: 600,
          boxShadow: '0 1px 2px rgba(16,16,20,0.06), 0 0 0 1px rgba(16,16,20,0.04)',
          '& svg': { color: tokens.text }
        },
        '&:focus-visible': { outline: `2px solid ${tokens.primary}`, outlineOffset: 1 }
      }}
    >
      <Icon />
      {item.label}
    </Box>
  );
}

function SidebarContent({ onNavigate, onLogout }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ px: 2.5, pt: 2.5, pb: 2 }}>
        <BrandMark />
      </Box>
      <Box component="nav" aria-label="ניווט ראשי" sx={{ flex: 1, overflowY: 'auto', px: 1.5, pb: 2 }}>
        {NAV_GROUPS.map((group, gi) => (
          <Box key={group.label || gi} sx={{ mt: gi === 0 ? 0 : 2.5 }}>
            {group.label ? (
              <Typography
                variant="overline"
                component="div"
                sx={{ px: 1.25, mb: 0.75, color: tokens.textSubtle, lineHeight: 1.5 }}
              >
                {group.label}
              </Typography>
            ) : null}
            <Box sx={{ display: 'grid', gap: '2px' }}>
              {group.items.map((item) => (
                <NavItem key={item.path} item={item} onNavigate={onNavigate} />
              ))}
            </Box>
          </Box>
        ))}
      </Box>
      <Box sx={{ p: 1.5, borderTop: `1px solid ${tokens.border}`, display: 'grid', gap: 0.5 }}>
        <Button
          component="a"
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          variant="text"
          startIcon={<OpenInNewIcon sx={{ fontSize: '18px !important' }} />}
          sx={{ justifyContent: 'flex-start', color: tokens.textMuted, fontWeight: 500 }}
        >
          צפייה באתר
        </Button>
        <Button
          variant="text"
          onClick={onLogout}
          startIcon={<LogoutIcon sx={{ fontSize: '18px !important' }} />}
          sx={{ justifyContent: 'flex-start', color: tokens.textMuted, fontWeight: 500 }}
        >
          התנתקות
        </Button>
      </Box>
    </Box>
  );
}

export default function AdminLayout({ children, onLogout }) {
  const isDesktop = useMediaQuery('(min-width:1024px)');
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // "/admin/orders/" → "/admin/orders" so the active nav item always matches
  useEffect(() => {
    if (location.pathname.length > 1 && location.pathname.endsWith('/')) {
      navigate(location.pathname.replace(/\/+$/, '') + location.search, { replace: true });
    }
  }, [location.pathname, location.search, navigate]);

  // New page → start at the top and close the mobile menu
  useEffect(() => {
    window.scrollTo(0, 0);
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <Box dir="rtl" sx={{ minHeight: '100vh', backgroundColor: tokens.bg, color: tokens.text, fontFamily: tokens.fontFamily }}>
      {isDesktop ? (
        <Box
          component="aside"
          sx={{
            position: 'fixed',
            top: 0,
            bottom: 0,
            insetInlineStart: 0,
            width: tokens.sidebarWidth,
            borderInlineEnd: `1px solid ${tokens.border}`,
            backgroundColor: '#f1f1f3',
            zIndex: 10
          }}
        >
          <SidebarContent onLogout={onLogout} />
        </Box>
      ) : (
        <>
          <Box
            component="header"
            sx={{
              position: 'sticky',
              top: 0,
              zIndex: 20,
              height: 56,
              px: 1.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: 'rgba(246,246,247,0.85)',
              backdropFilter: 'saturate(180%) blur(12px)',
              borderBottom: `1px solid ${tokens.border}`
            }}
          >
            <IconButton aria-label="פתיחת תפריט" onClick={() => setMobileOpen(true)}>
              <MenuIcon />
            </IconButton>
            <BrandMark />
            <Tooltip title="התנתקות">
              <IconButton aria-label="התנתקות" onClick={onLogout}>
                <LogoutIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
          <Drawer
            anchor="right"
            open={mobileOpen}
            onClose={() => setMobileOpen(false)}
            PaperProps={{ sx: { width: 280, backgroundColor: '#f1f1f3' }, dir: 'rtl' }}
          >
            <SidebarContent onNavigate={() => setMobileOpen(false)} onLogout={onLogout} />
          </Drawer>
        </>
      )}

      <Box
        component="main"
        sx={{
          marginInlineStart: isDesktop ? `${tokens.sidebarWidth}px` : 0,
          px: { xs: 2, sm: 3, lg: 5 },
          py: { xs: 2.5, sm: 3.5, lg: 4.5 },
          animation: 'adminFadeIn 180ms ease-out',
          '@keyframes adminFadeIn': { from: { opacity: 0, transform: 'translateY(4px)' }, to: { opacity: 1, transform: 'none' } }
        }}
        key={location.pathname}
      >
        <Box sx={{ maxWidth: 1200, mx: 'auto' }}>{children}</Box>
      </Box>
    </Box>
  );
}
