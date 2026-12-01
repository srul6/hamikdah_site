import React, { useEffect, useState } from 'react';
import { Box, Button, Typography, Alert, CircularProgress, IconButton, InputAdornment } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { API_ENDPOINTS } from '../../config';
import { Field } from '../components/ui';
import { tokens } from '../theme';

function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return min > 0 ? `${min} דק׳ ${sec} שנ׳` : `${sec} שניות`;
}

export default function LoginPage({ onLoggedIn, notice }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lockUntil, setLockUntil] = useState(null);
  const [countdown, setCountdown] = useState('');

  // Live countdown while the account is locked
  useEffect(() => {
    if (!lockUntil) {
      setCountdown('');
      return undefined;
    }
    const tick = () => {
      const ms = new Date(lockUntil).getTime() - Date.now();
      if (ms <= 0) {
        setLockUntil(null);
        setCountdown('');
        return;
      }
      setCountdown(formatCountdown(ms));
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [lockUntil]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const response = await fetch(`${API_ENDPOINTS.admin}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password })
      });
      const data = await response.json().catch(() => ({}));
      if (data.success) {
        setLockUntil(null);
        onLoggedIn();
        return;
      }
      if (data.locked && data.lockedUntil) {
        setLockUntil(data.lockedUntil);
        if (data.remainingTime) setCountdown(data.remainingTime);
      } else {
        setLockUntil(null);
        setError(data.message || 'שם משתמש או סיסמה שגויים');
      }
    } catch (err) {
      console.error('Login error:', err);
      setError('אין חיבור לשרת. נסו שוב.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box
      dir="rtl"
      sx={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        px: 2,
        backgroundColor: tokens.bg,
        backgroundImage: 'radial-gradient(circle at 50% 0%, rgba(216,71,42,0.06), transparent 50%)'
      }}
    >
      <Box sx={{ width: '100%', maxWidth: 380 }}>
        <Box sx={{ textAlign: 'center', mb: 3 }}>
          <Box
            sx={{
              width: 44,
              height: 44,
              mx: 'auto',
              mb: 2,
              borderRadius: '12px',
              backgroundColor: tokens.brand,
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              boxShadow: '0 6px 16px rgba(216,71,42,0.25)'
            }}
          >
            <LockOutlinedIcon />
          </Box>
          <Typography variant="h1" component="h1">כניסה לניהול האתר</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
            חנות המקדש
          </Typography>
        </Box>

        <Box
          component="form"
          onSubmit={handleSubmit}
          sx={{
            p: { xs: 2.5, sm: 3 },
            backgroundColor: tokens.surface,
            border: `1px solid ${tokens.border}`,
            borderRadius: '14px',
            boxShadow: tokens.shadowMd,
            display: 'grid',
            gap: 2
          }}
        >
          {notice ? <Alert severity="info">{notice}</Alert> : null}

          <Field
            label="שם משתמש"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoFocus
            required
            dir="ltr"
          />
          <Field
            label="סיסמה"
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            dir="ltr"
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    aria-label={showPassword ? 'הסתרת סיסמה' : 'הצגת סיסמה'}
                    onClick={() => setShowPassword((v) => !v)}
                    edge="end"
                  >
                    {showPassword ? <VisibilityOffOutlinedIcon fontSize="small" /> : <VisibilityOutlinedIcon fontSize="small" />}
                  </IconButton>
                </InputAdornment>
              )
            }}
          />

          {lockUntil ? (
            <Alert severity="warning">
              <Typography variant="subtitle2" sx={{ color: 'inherit' }}>החשבון נעול זמנית</Typography>
              <Typography variant="body2" sx={{ color: 'inherit' }}>
                {countdown ? `אפשר לנסות שוב בעוד ${countdown}` : 'בודק…'}
              </Typography>
            </Alert>
          ) : null}
          {error && !lockUntil ? <Alert severity="error">{error}</Alert> : null}

          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={!!lockUntil || submitting || !username || !password}
            startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : null}
            sx={{ minHeight: 42, mt: 0.5 }}
          >
            {submitting ? 'מתחבר…' : 'כניסה'}
          </Button>
        </Box>
      </Box>
    </Box>
  );
}
