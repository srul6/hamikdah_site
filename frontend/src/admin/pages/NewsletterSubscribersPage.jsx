import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TableSortLabel,
  TablePagination, Typography, Drawer, IconButton, Tooltip, useMediaQuery, CircularProgress
} from '@mui/material';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import MarkEmailUnreadOutlinedIcon from '@mui/icons-material/MarkEmailUnreadOutlined';
import ContactMailOutlinedIcon from '@mui/icons-material/ContactMailOutlined';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import PersonOffOutlinedIcon from '@mui/icons-material/PersonOffOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { API_ENDPOINTS } from '../../config';
import { get, post, del, UNAUTHORIZED_EVENT } from '../api';
import { useNotify, useConfirm } from '../components/feedback';
import {
  PageHeader, Panel, Toolbar, Segmented, SearchInput, StatusPill, EmptyState,
  TableSkeleton, ErrorBanner, DetailList
} from '../components/ui';
import { tokens } from '../theme';

const BASE = `${API_ENDPOINTS.newsletter}/admin/subscribers`;

const STATUS = {
  verified: { tone: 'success', label: 'מאושר' },
  pending: { tone: 'warning', label: 'ממתין לאישור' },
  unsubscribed: { tone: 'neutral', label: 'הוסר' }
};

const FILTERS = [
  { value: 'all', label: 'הכל', stat: 'total' },
  { value: 'verified', label: 'מאושרים', stat: 'verified' },
  { value: 'pending', label: 'ממתינים', stat: 'pending' },
  { value: 'unsubscribed', label: 'הוסרו', stat: 'unsubscribed' }
];

const formatDate = (v) => (v ? new Date(v).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' }) : '—');
const formatDateTime = (v) => (v ? new Date(v).toLocaleString('he-IL', {
  day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
}) : '—');

function StatusTag({ status }) {
  const s = STATUS[status] || { tone: 'neutral', label: status };
  return <StatusPill tone={s.tone}>{s.label}</StatusPill>;
}

function StatCard({ label, value, tone }) {
  const colors = { success: '#16a34a', warning: '#d97706', neutral: tokens.textSubtle, brand: tokens.brand };
  return (
    <Panel sx={{ p: 2 }}>
      <Typography variant="body2" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
        <Box component="span" sx={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: colors[tone] || colors.neutral }} />
        {label}
      </Typography>
      <Typography sx={{ fontSize: '1.75rem', fontWeight: 700, mt: 0.5, lineHeight: 1.2 }}>{value ?? '—'}</Typography>
    </Panel>
  );
}

function CopyButton({ value, label }) {
  const notify = useNotify();
  if (!value) return null;
  return (
    <Tooltip title={`העתקת ${label}`}>
      <IconButton
        size="small"
        aria-label={`העתקת ${label}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(String(value));
            notify.success(`${label} הועתק`);
          } catch (_) {
            notify.error('ההעתקה נכשלה');
          }
        }}
        sx={{ p: 0.5 }}
      >
        <ContentCopyIcon sx={{ fontSize: 15 }} />
      </IconButton>
    </Tooltip>
  );
}

function couponSummary(coupon) {
  if (!coupon) return 'אין';
  if (coupon.used_at || Number(coupon.usage_count) >= Number(coupon.max_usage || 1)) return `${coupon.code} · נוצל`;
  if (!coupon.is_active) return `${coupon.code} · לא פעיל (עד אישור המייל)`;
  const until = coupon.valid_until ? new Date(coupon.valid_until) : null;
  if (until && until < new Date(new Date().toDateString())) return `${coupon.code} · פג תוקף`;
  return `${coupon.code} · פעיל${until ? ` עד ${formatDate(until)}` : ''}`;
}

function SubscriberDrawer({ id, onClose, onChanged }) {
  const notify = useNotify();
  const confirm = useConfirm();
  const isMobile = useMediaQuery('(max-width:600px)');
  const [subscriber, setSubscriber] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    setSubscriber(null);
    setLoadError('');
    get(`${BASE}/${id}`)
      .then((d) => { if (!cancelled) setSubscriber(d.subscriber); })
      .catch((e) => { if (!cancelled) setLoadError(e.message); });
    return () => { cancelled = true; };
  }, [id]);

  const remind = async () => {
    setBusy(true);
    try {
      await post(`${BASE}/${id}/remind`);
      notify.success('נשלח מייל אישור חדש');
    } catch (e) {
      notify.error(e.message || 'השליחה נכשלה');
    } finally {
      setBusy(false);
    }
  };

  const unsubscribe = async () => {
    const ok = await confirm({
      title: 'להסיר מהניוזלטר?',
      message: `${subscriber.email} לא יקבל/תקבל יותר מיילים שיווקיים. הפרטים יישמרו ברשימה עם הסטטוס "הוסר".`,
      confirmLabel: 'הסרה',
      danger: true,
      onConfirm: () => post(`${BASE}/${id}/unsubscribe`)
    });
    if (ok) {
      notify.success('המנוי הוסר מהניוזלטר');
      setSubscriber((s) => ({ ...s, status: 'unsubscribed', unsubscribed_at: new Date().toISOString() }));
      onChanged();
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'למחוק לצמיתות?',
      message: `כל הפרטים של ${subscriber.email} יימחקו מהמערכת. מתאים לבקשת מחיקה של לקוח. אי אפשר לבטל את הפעולה.`,
      confirmLabel: 'מחיקה לצמיתות',
      danger: true,
      onConfirm: () => del(`${BASE}/${id}`)
    });
    if (ok) {
      notify.success('המנוי נמחק');
      onChanged();
      onClose();
    }
  };

  const pendingExpired = subscriber?.status === 'pending'
    && subscriber.verification_token_expires_at
    && new Date(subscriber.verification_token_expires_at) < new Date();

  return (
    <Drawer
      anchor="left"
      open={!!id}
      onClose={onClose}
      PaperProps={{ sx: { width: isMobile ? '100%' : 420, borderInlineStart: `1px solid ${tokens.border}` }, dir: 'rtl' }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <Box sx={{ px: 2.5, py: 2, borderBottom: `1px solid ${tokens.border}`, display: 'flex', alignItems: 'flex-start', gap: 1 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="h2" component="h2" noWrap>{subscriber?.name || subscriber?.email || 'מנוי'}</Typography>
            {subscriber ? <Box sx={{ mt: 1 }}><StatusTag status={subscriber.status} /></Box> : null}
          </Box>
          <IconButton aria-label="סגירה" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
        </Box>

        <Box sx={{ flex: 1, overflowY: 'auto', px: 2.5, py: 2.5 }}>
          {loadError ? <ErrorBanner error={loadError} /> : null}
          {!subscriber && !loadError ? (
            <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}><CircularProgress size={24} /></Box>
          ) : null}
          {subscriber ? (
            <DetailList
              items={[
                { label: 'שם', value: subscriber.name || '—' },
                {
                  label: 'אימייל',
                  value: (
                    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                      <a href={`mailto:${subscriber.email}`} style={{ color: 'inherit' }} dir="ltr">{subscriber.email}</a>
                      <CopyButton value={subscriber.email} label="האימייל" />
                    </Box>
                  )
                },
                {
                  label: 'טלפון',
                  value: subscriber.phone ? (
                    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                      <a href={`tel:${subscriber.phone}`} style={{ color: 'inherit' }} dir="ltr">{subscriber.phone}</a>
                      <CopyButton value={subscriber.phone} label="הטלפון" />
                    </Box>
                  ) : '—'
                },
                { label: 'נרשם/ה', value: formatDateTime(subscriber.created_at) },
                subscriber.verified_at ? { label: 'אישר/ה מייל', value: formatDateTime(subscriber.verified_at) } : null,
                subscriber.status === 'pending'
                  ? { label: 'קישור האישור', value: pendingExpired ? 'פג תוקף — אפשר לשלוח תזכורת' : `בתוקף עד ${formatDate(subscriber.verification_token_expires_at)}` }
                  : null,
                subscriber.unsubscribed_at ? { label: 'הוסר/ה', value: formatDateTime(subscriber.unsubscribed_at) } : null,
                { label: 'קופון הצטרפות', value: couponSummary(subscriber.coupon) }
              ]}
            />
          ) : null}
          {subscriber?.campaigns?.length ? (
            <Box sx={{ mt: 3 }}>
              <Typography variant="overline" color="text.secondary">קמפיינים שקיבל/ה</Typography>
              <Box component="ul" sx={{ m: 0, mt: 1, p: 0, listStyle: 'none', display: 'grid', gap: 1 }}>
                {subscriber.campaigns.map((c) => (
                  <Box component="li" key={c.id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                    <Typography variant="body2" noWrap>{c.name || c.subject}</Typography>
                    <Typography variant="caption" sx={{ whiteSpace: 'nowrap' }}>{formatDate(c.sent_at)}</Typography>
                  </Box>
                ))}
              </Box>
            </Box>
          ) : null}
        </Box>

        {subscriber ? (
          <Box sx={{ px: 2.5, py: 1.75, borderTop: `1px solid ${tokens.border}`, backgroundColor: tokens.surfaceMuted, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {subscriber.status === 'pending' ? (
              <Button
                variant="contained"
                startIcon={busy ? <CircularProgress size={14} color="inherit" /> : <MarkEmailUnreadOutlinedIcon />}
                onClick={remind}
                disabled={busy}
                sx={{ flex: 1 }}
              >
                תזכורת לאישור
              </Button>
            ) : null}
            {subscriber.status !== 'unsubscribed' ? (
              <Button variant="outlined" startIcon={<PersonOffOutlinedIcon />} onClick={unsubscribe} sx={{ flex: 1 }}>
                הסרה מהניוזלטר
              </Button>
            ) : null}
            <Tooltip title="מחיקה לצמיתות">
              <IconButton
                aria-label="מחיקה לצמיתות"
                onClick={remove}
                sx={{ border: `1px solid ${tokens.border}`, '&:hover': { color: 'error.main' } }}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        ) : null}
      </Box>
    </Drawer>
  );
}

const SORTABLE = [
  { key: 'name', label: 'מנוי' },
  { key: 'status', label: 'סטטוס' },
  { key: 'created_at', label: 'תאריך הרשמה', hideOnPhone: true },
  { key: 'verified_at', label: 'תאריך אישור', wide: true }
];

/** Newsletter subscribers: stats, filters, search, sort, details and CSV export. */
export default function NewsletterSubscribersPage() {
  const notify = useNotify();
  const confirm = useConfirm();
  const isSmall = useMediaQuery('(max-width:900px)');
  const isPhone = useMediaQuery('(max-width:600px)');
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sort, setSort] = useState({ key: 'created_at', dir: 'desc' });
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [data, setData] = useState({ subscribers: [], total: 0, stats: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [exporting, setExporting] = useState(false);
  const requestRef = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const params = useCallback((extra = {}) => {
    const p = new URLSearchParams();
    if (status !== 'all') p.set('status', status);
    if (debouncedQuery) p.set('q', debouncedQuery);
    p.set('sort', sort.key);
    p.set('dir', sort.dir);
    Object.entries(extra).forEach(([k, v]) => p.set(k, String(v)));
    return p.toString();
  }, [status, debouncedQuery, sort]);

  const load = useCallback(async ({ silent = false } = {}) => {
    const reqId = ++requestRef.current;
    if (!silent) setLoading(true);
    setError('');
    try {
      const d = await get(`${BASE}?${params({ limit: rowsPerPage, offset: page * rowsPerPage })}`);
      if (reqId === requestRef.current) setData({ subscribers: d.subscribers || [], total: d.total || 0, stats: d.stats || null });
    } catch (e) {
      if (reqId === requestRef.current) setError(e.message || 'הטעינה נכשלה');
    } finally {
      if (reqId === requestRef.current) setLoading(false);
    }
  }, [params, page, rowsPerPage]);

  useEffect(() => { load(); }, [load]);

  const toggleSort = (key) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }));
    setPage(0);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await fetch(`${BASE}/export.csv?${params()}`, { credentials: 'include' });
      if (res.status === 401) {
        window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
        return;
      }
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `newsletter-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (_) {
      notify.error('הייצוא נכשל. נסו שוב.');
    } finally {
      setExporting(false);
    }
  };

  const remindAllPending = async () => {
    const pending = data.stats?.pending || 0;
    let result = null;
    const ok = await confirm({
      title: `לשלוח תזכורת ל-${pending} ממתינים?`,
      message: 'כל מי שנרשם ועוד לא אישר את המייל יקבל קישור אישור חדש עם קוד הקופון שלו. מי שקיבל מייל ממש לאחרונה ידולג.',
      confirmLabel: 'שליחה',
      onConfirm: async () => { result = await post(`${BASE}/remind-pending`); }
    });
    if (ok && result) {
      notify.success(`נשלחו ${result.sent} תזכורות${result.skipped ? ` (${result.skipped} דולגו)` : ''}`);
    }
  };

  const stats = data.stats;
  const hasFilters = status !== 'all' || debouncedQuery;

  return (
    <>
      <PageHeader
        title="מנויי ניוזלטר"
        description="כל מי שנרשם לניוזלטר באתר. לחצו על מנוי כדי לראות פרטים."
        actions={(
          <>
            {stats?.pending ? (
              <Button variant="outlined" startIcon={<MarkEmailUnreadOutlinedIcon />} onClick={remindAllPending}>
                תזכורת לממתינים
              </Button>
            ) : null}
            <Button
              variant="outlined"
              startIcon={exporting ? <CircularProgress size={14} color="inherit" /> : <FileDownloadOutlinedIcon />}
              onClick={handleExport}
              disabled={exporting || !data.total}
            >
              ייצוא ל-CSV
            </Button>
          </>
        )}
      />

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 1.5, mb: 2.5 }}>
        <StatCard label="מאושרים (מקבלים מיילים)" value={stats?.verified} tone="success" />
        <StatCard label="ממתינים לאישור" value={stats?.pending} tone="warning" />
        <StatCard label="הוסרו" value={stats?.unsubscribed} tone="neutral" />
        <StatCard label="הצטרפו החודש" value={stats?.new_this_month} tone="brand" />
      </Box>

      <ErrorBanner error={error} onRetry={() => load()} />

      <Toolbar>
        <Segmented
          ariaLabel="סינון לפי סטטוס"
          value={status}
          onChange={(v) => { setStatus(v); setPage(0); }}
          options={FILTERS.map((f) => ({ value: f.value, label: f.label, count: stats ? stats[f.stat] : undefined }))}
        />
        <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(0); }} placeholder="חיפוש לפי שם, אימייל או טלפון" />
      </Toolbar>

      <Panel>
        {loading && !data.subscribers.length ? (
          <TableSkeleton rows={6} />
        ) : !data.subscribers.length ? (
          <EmptyState
            icon={<ContactMailOutlinedIcon />}
            title={hasFilters ? 'לא נמצאו מנויים' : 'אין מנויים עדיין'}
            description={hasFilters ? 'נסו חיפוש או סינון אחר.' : 'מי שיירשם לניוזלטר באתר יופיע כאן.'}
          />
        ) : (
          <>
            <TableContainer sx={{ opacity: loading ? 0.6 : 1, transition: 'opacity 120ms' }}>
              <Table>
                <TableHead>
                  <TableRow>
                    {SORTABLE.filter((c) => !(c.wide && isSmall) && !(c.hideOnPhone && isPhone)).map((c) => (
                      <TableCell key={c.key} sortDirection={sort.key === c.key ? sort.dir : false}>
                        <TableSortLabel
                          active={sort.key === c.key}
                          direction={sort.key === c.key ? sort.dir : 'asc'}
                          onClick={() => toggleSort(c.key)}
                        >
                          {c.label}
                        </TableSortLabel>
                      </TableCell>
                    ))}
                    {!isSmall ? <TableCell>טלפון</TableCell> : null}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.subscribers.map((s) => (
                    <TableRow
                      key={s.id}
                      hover
                      onClick={() => setSelectedId(s.id)}
                      sx={{ cursor: 'pointer', ...(s.status === 'unsubscribed' ? { '& td': { color: tokens.textMuted } } : null) }}
                    >
                      <TableCell sx={{ maxWidth: 280 }}>
                        <Typography variant="body2" sx={{ fontWeight: 500, color: 'inherit' }} noWrap>{s.name || '—'}</Typography>
                        <Typography variant="caption" noWrap component="div" dir="ltr" sx={{ textAlign: 'end' }}>{s.email}</Typography>
                      </TableCell>
                      <TableCell>
                        <StatusTag status={s.status} />
                        {isPhone ? <Typography variant="caption" component="div" sx={{ mt: 0.5 }}>{formatDate(s.created_at)}</Typography> : null}
                      </TableCell>
                      {!isPhone ? <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(s.created_at)}</TableCell> : null}
                      {!isSmall ? <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(s.verified_at)}</TableCell> : null}
                      {!isSmall ? <TableCell dir="ltr" sx={{ textAlign: 'end !important', whiteSpace: 'nowrap' }}>{s.phone || '—'}</TableCell> : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={data.total}
              page={page}
              onPageChange={(_, p) => setPage(p)}
              rowsPerPage={rowsPerPage}
              onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
              rowsPerPageOptions={[10, 25, 50, 100]}
              labelRowsPerPage="שורות בעמוד:"
              labelDisplayedRows={({ from, to, count }) => `${from}–${to} מתוך ${count}`}
            />
          </>
        )}
      </Panel>

      <SubscriberDrawer id={selectedId} onClose={() => setSelectedId(null)} onChanged={() => load({ silent: true })} />
    </>
  );
}
