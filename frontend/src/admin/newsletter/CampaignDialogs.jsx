import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  IconButton, Typography, useMediaQuery
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { API_ENDPOINTS } from '../../config';
import { get, post } from '../api';
import { DetailList, Field, FormDialog, SearchInput, StatusPill } from '../components/ui';
import { tokens } from '../theme';

export const NEWSLETTER_ADMIN = `${API_ENDPOINTS.newsletter}/admin`;
const TEST_EMAIL_KEY = 'newsletterTestEmail';

function DialogHeader({ title, onClose, disabled }) {
  return (
    <DialogTitle sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, borderBottom: `1px solid ${tokens.border}` }}>
      {title}
      <IconButton size="small" aria-label="סגירה" onClick={onClose} disabled={disabled} sx={{ mt: -0.5, marginInlineEnd: '-8px' }}>
        <CloseIcon fontSize="small" />
      </IconButton>
    </DialogTitle>
  );
}

/** Pick individual subscribers (confirmed, plus pending when allowed). */
export function RecipientPickerDialog({ open, onClose, selectedIds, onSave, includePending }) {
  const fullScreen = useMediaQuery('(max-width:600px)');
  const [all, setAll] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(() => new Set(selectedIds));
  const initialIds = useRef(selectedIds);
  initialIds.current = selectedIds;

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setSelected(new Set(initialIds.current));
    setQuery('');
    setLoading(true);
    setError('');
    const statusParam = includePending ? '' : '&status=verified';
    get(`${NEWSLETTER_ADMIN}/subscribers?limit=500&sort=name&dir=asc${statusParam}`)
      .then((d) => {
        if (cancelled) return;
        setAll((d.subscribers || []).filter((s) => s.status !== 'unsubscribed'));
      })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, includePending]);

  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () => (q ? all.filter((s) => [s.name, s.email, s.phone].some((f) => f && String(f).toLowerCase().includes(q))) : all),
    [all, q]
  );
  const toggle = (id) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const allShownSelected = shown.length > 0 && shown.every((s) => selected.has(s.id));
  const toggleShown = () => setSelected((prev) => {
    const next = new Set(prev);
    shown.forEach((s) => (allShownSelected ? next.delete(s.id) : next.add(s.id)));
    return next;
  });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth fullScreen={fullScreen} dir="rtl">
      <DialogHeader title="בחירת נמענים" onClose={onClose} />
      <DialogContent sx={{ pt: '16px !important', display: 'grid', gap: 1.5, alignContent: 'start' }}>
        <SearchInput value={query} onChange={setQuery} placeholder="חיפוש לפי שם, אימייל או טלפון" sx={{ maxWidth: 'none' }} />
        {error ? <Alert severity="error">{error}</Alert> : null}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Button size="small" onClick={toggleShown} disabled={!shown.length}>
            {allShownSelected ? 'ביטול בחירת כל המוצגים' : `בחירת כל המוצגים (${shown.length})`}
          </Button>
          <Typography variant="body2" color="text.secondary">{selected.size} נבחרו</Typography>
        </Box>
        <Box sx={{ border: `1px solid ${tokens.border}`, borderRadius: `${tokens.radiusSm}px`, maxHeight: fullScreen ? 'none' : 380, overflowY: 'auto' }}>
          {loading ? (
            <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}><CircularProgress size={22} /></Box>
          ) : !shown.length ? (
            <Typography variant="body2" color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>לא נמצאו מנויים</Typography>
          ) : shown.map((s, i) => (
            <Box
              key={s.id}
              component="label"
              sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 0.5, borderTop: i ? `1px solid ${tokens.border}` : 0, cursor: 'pointer', '&:hover': { backgroundColor: tokens.surfaceMuted } }}
            >
              <Checkbox size="small" checked={selected.has(s.id)} onChange={() => toggle(s.id)} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" noWrap sx={{ fontWeight: 500 }}>{s.name || '—'}</Typography>
                <Typography variant="caption" noWrap component="div" dir="ltr" sx={{ textAlign: 'end' }}>{s.email}</Typography>
              </Box>
              {s.status === 'pending' ? <StatusPill tone="warning">ממתין</StatusPill> : null}
            </Box>
          ))}
        </Box>
      </DialogContent>
      <DialogActions sx={{ borderTop: `1px solid ${tokens.border}`, backgroundColor: tokens.surfaceMuted }}>
        <Button variant="outlined" onClick={onClose}>ביטול</Button>
        <Button variant="contained" onClick={() => { onSave([...selected]); onClose(); }}>שמירה ({selected.size})</Button>
      </DialogActions>
    </Dialog>
  );
}

/** Send one "[בדיקה]" copy to an address the admin types (remembered in this browser). */
export function TestSendDialog({ open, onClose, onSend }) {
  const [to, setTo] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    try { setTo(localStorage.getItem(TEST_EMAIL_KEY) || ''); } catch (_) { /* storage unavailable */ }
  }, [open]);

  const submit = async () => {
    setSending(true);
    setError('');
    try {
      await onSend(to.trim());
      try { localStorage.setItem(TEST_EMAIL_KEY, to.trim()); } catch (_) { /* storage unavailable */ }
      onClose();
    } catch (e) {
      setError(e.message || 'השליחה נכשלה');
    } finally {
      setSending(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title="שליחת מייל בדיקה"
      description="עותק אחד יישלח לכתובת הזו עם [בדיקה] בנושא, כדי לראות איך המייל נראה בתיבת הדואר."
      submitLabel="שליחה"
      saving={sending}
      submitDisabled={!/^\S+@\S+\.\S+$/.test(to.trim())}
      error={error}
      onSubmit={submit}
    >
      <Field label="כתובת אימייל" value={to} onChange={(e) => setTo(e.target.value)} dir="ltr" type="email" autoFocus fullWidth />
    </FormDialog>
  );
}

/** Final confirmation: exact recipient count, subject, sender and the daily quota. */
export function SendConfirmDialog({ open, onClose, campaign, finalSubject, fromLabel, onConfirm }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open || !campaign) return undefined;
    let cancelled = false;
    setInfo(null);
    setError('');
    Promise.all([
      post(`${NEWSLETTER_ADMIN}/campaigns/audience-count`, { audience: campaign.audience }),
      get(`${NEWSLETTER_ADMIN}/campaigns`)
    ])
      .then(([count, list]) => { if (!cancelled) setInfo({ count: count.count, quota: list.quota }); })
      .catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [open, campaign]);

  const overQuota = info?.quota?.remaining != null && info.count > info.quota.remaining;

  const confirm = async () => {
    setSending(true);
    setError('');
    try {
      await onConfirm(info.count);
    } catch (e) {
      setError(e.message || 'השליחה נכשלה');
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onClose={sending ? undefined : onClose} maxWidth="xs" fullWidth dir="rtl">
      <DialogHeader title="לשלוח את הקמפיין?" onClose={onClose} disabled={sending} />
      <DialogContent sx={{ pt: '20px !important', display: 'grid', gap: 2 }}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        {!info && !error ? (
          <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}><CircularProgress size={22} /></Box>
        ) : null}
        {info ? (
          <>
            <Box sx={{ textAlign: 'center', py: 1 }}>
              <Typography sx={{ fontSize: '2.25rem', fontWeight: 700, lineHeight: 1.1 }}>{info.count}</Typography>
              <Typography variant="body2" color="text.secondary">נמענים יקבלו את המייל</Typography>
            </Box>
            <DetailList
              items={[
                { label: 'נושא', value: finalSubject },
                { label: 'מאת', value: <span dir="ltr">{fromLabel}</span> },
                { label: 'קהל', value: campaign.audience?.type === 'selected' ? 'נמענים שנבחרו' : 'כל המנויים המאושרים' },
                info.quota?.remaining != null
                  ? { label: 'מכסה יומית', value: `נותרו ${info.quota.remaining} מתוך ${info.quota.dailyLimit} (24 שעות אחרונות)` }
                  : null
              ]}
            />
            {campaign.audience?.includePending ? (
              <Alert severity="warning">הקהל כולל מנויים שלא אישרו את המייל. ייתכן שחלק מהכתובות שגויות.</Alert>
            ) : null}
            {overQuota ? (
              <Alert severity="error">
                זה יותר ממה שאפשר לשלוח היום בתוכנית החינמית של Resend. צמצמו את הקהל או חכו עד מחר.
              </Alert>
            ) : (
              <Typography variant="caption" color="text.secondary">
                מיילים של הזמנות נספרים גם הם במכסה של Resend. אחרי השליחה אי אפשר לבטל.
              </Typography>
            )}
          </>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ borderTop: `1px solid ${tokens.border}`, backgroundColor: tokens.surfaceMuted }}>
        <Button variant="outlined" onClick={onClose} disabled={sending}>ביטול</Button>
        <Button
          variant="contained"
          color="secondary"
          onClick={confirm}
          disabled={!info || !info.count || overQuota || sending}
          startIcon={sending ? <CircularProgress size={14} color="inherit" /> : null}
        >
          {info ? `שליחה ל-${info.count} נמענים` : 'שליחה'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
