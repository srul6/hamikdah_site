import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, LinearProgress, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TablePagination, Typography
} from '@mui/material';
import { get } from '../api';
import { Panel, Segmented, StatusPill, EmptyState, TableSkeleton } from '../components/ui';
import { tokens } from '../theme';
import { NEWSLETTER_ADMIN } from './CampaignDialogs';
import EmailPreview from './EmailPreview';

const RECIPIENT_STATUS = {
  queued: { tone: 'neutral', label: 'בתור' },
  sending: { tone: 'info', label: 'נשלח…' },
  sent: { tone: 'info', label: 'נשלח' },
  delivered: { tone: 'success', label: 'נמסר' },
  bounced: { tone: 'error', label: 'חזר' },
  complained: { tone: 'error', label: 'סומן כספאם' },
  failed: { tone: 'error', label: 'נכשל' },
  unknown: { tone: 'warning', label: 'לא ידוע' },
  skipped: { tone: 'neutral', label: 'דולג' }
};

const FILTERS = [
  { value: 'all', label: 'הכל' },
  { value: 'sent', label: 'נשלחו' },
  { value: 'problems', label: 'בעיות' },
  { value: 'skipped', label: 'דולגו' }
];

const formatDateTime = (v) => (v ? new Date(v).toLocaleString('he-IL', {
  day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
}) : '—');

function Stat({ label, value, tone, hint }) {
  const colors = { success: '#16a34a', error: '#dc2626', info: '#2563eb', neutral: tokens.textSubtle, warning: '#d97706' };
  return (
    <Panel sx={{ p: 2 }}>
      <Typography variant="body2" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
        <Box component="span" sx={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: colors[tone] || colors.neutral }} />
        {label}
      </Typography>
      <Typography sx={{ fontSize: '1.6rem', fontWeight: 700, mt: 0.5, lineHeight: 1.2 }}>{value ?? 0}</Typography>
      {hint ? <Typography variant="caption">{hint}</Typography> : null}
    </Panel>
  );
}

/** Results of a sent (or sending) campaign. Polls while sending. */
export default function CampaignReport({ campaign, onRefresh, previewHtml }) {
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [data, setData] = useState({ recipients: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const sending = campaign.status === 'sending';
  const s = campaign.stats || {};

  const load = useCallback(async () => {
    try {
      const q = new URLSearchParams({ limit: rowsPerPage, offset: page * rowsPerPage });
      if (filter !== 'all') q.set('status', filter);
      const d = await get(`${NEWSLETTER_ADMIN}/campaigns/${campaign.id}/recipients?${q}`);
      setData({ recipients: d.recipients || [], total: d.total || 0 });
    } catch (_) {
      /* the header still shows totals */
    } finally {
      setLoading(false);
    }
  }, [campaign.id, filter, page, rowsPerPage]);

  useEffect(() => { load(); }, [load, campaign.stats]);

  useEffect(() => {
    if (!sending) return undefined;
    const t = setInterval(onRefresh, 3000);
    return () => clearInterval(t);
  }, [sending, onRefresh]);

  const progress = s.total ? Math.round(((s.total - (s.pending || 0)) / s.total) * 100) : 0;
  const noDeliveryEvents = !sending && s.sent > 0 && !s.delivered && !s.bounced && !s.complained;

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      {sending ? (
        <Panel sx={{ p: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>שולח… {s.total - (s.pending || 0)} מתוך {s.total}</Typography>
          <LinearProgress variant="determinate" value={progress} sx={{ height: 8, borderRadius: 4 }} />
          <Typography variant="caption" sx={{ display: 'block', mt: 1 }}>אפשר לסגור את הדף, השליחה ממשיכה בשרת.</Typography>
        </Panel>
      ) : null}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' }, gap: 1.5 }}>
        <Stat label="נשלחו" value={s.sent} tone="info" hint={`מתוך ${s.total || 0} נמענים`} />
        <Stat label="נמסרו" value={s.delivered} tone="success" />
        <Stat label="חזרו" value={s.bounced} tone="error" hint="כתובת לא קיימת" />
        <Stat label="סומנו כספאם" value={s.complained} tone="error" />
        <Stat label="נכשלו / דולגו" value={(s.failed || 0) + (s.skipped || 0)} tone="neutral" hint={s.skipped ? `${s.skipped} הוסרו לפני השליחה` : undefined} />
      </Box>

      {noDeliveryEvents ? (
        <Alert severity="info">
          "נמסרו" מתעדכן כש-Resend מדווח על מסירה. אם הוא נשאר 0, צריך להגדיר Webhook ב-Resend (פרטים בהודעה של Claude).
        </Alert>
      ) : null}

      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 420px' }, alignItems: 'start' }}>
        <Panel>
          <Box sx={{ p: 1.5, borderBottom: `1px solid ${tokens.border}` }}>
            <Segmented size="small" ariaLabel="סינון נמענים" value={filter} onChange={(v) => { setFilter(v); setPage(0); }} options={FILTERS} />
          </Box>
          {loading ? <TableSkeleton rows={5} /> : !data.recipients.length ? (
            <EmptyState title="אין נמענים בסינון הזה" />
          ) : (
            <>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>נמען</TableCell>
                      <TableCell>סטטוס</TableCell>
                      <TableCell>נשלח</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {data.recipients.map((r) => {
                      const st = RECIPIENT_STATUS[r.status] || { tone: 'neutral', label: r.status };
                      return (
                        <TableRow key={r.id}>
                          <TableCell sx={{ maxWidth: 260 }}>
                            <Typography variant="body2" noWrap>{r.name || '—'}</Typography>
                            <Typography variant="caption" noWrap component="div" dir="ltr" sx={{ textAlign: 'end' }}>{r.email}</Typography>
                          </TableCell>
                          <TableCell>
                            <StatusPill tone={st.tone}>{st.label}</StatusPill>
                            {r.error ? <Typography variant="caption" component="div" sx={{ mt: 0.5, maxWidth: 260 }}>{r.error}</Typography> : null}
                          </TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(r.sent_at)}</TableCell>
                        </TableRow>
                      );
                    })}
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
                rowsPerPageOptions={[25, 50, 100]}
                labelRowsPerPage="שורות:"
                labelDisplayedRows={({ from, to, count }) => `${from}–${to} מתוך ${count}`}
              />
            </>
          )}
        </Panel>
        <EmailPreview html={previewHtml} title="המייל שנשלח" />
      </Box>
    </Box>
  );
}
