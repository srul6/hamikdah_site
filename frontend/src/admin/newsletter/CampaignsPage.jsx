import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, useMediaQuery, CircularProgress
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { get, post, del } from '../api';
import { useResource } from '../hooks';
import { useNotify, useConfirm } from '../components/feedback';
import { PageHeader, Panel, StatusPill, EmptyState, TableSkeleton, ErrorBanner, RowActions } from '../components/ui';
import { adminPath } from '../navigation';
import { tokens } from '../theme';
import { NEWSLETTER_ADMIN } from './CampaignDialogs';
import { starterContent } from './blocks';

const STATUS = {
  draft: { tone: 'neutral', label: 'טיוטה' },
  sending: { tone: 'info', label: 'בשליחה' },
  sent: { tone: 'success', label: 'נשלח' },
  failed: { tone: 'error', label: 'נכשל' }
};

const formatDate = (v) => (v ? new Date(v).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' }) : '—');

/** All campaigns: drafts and sent, with quick results. */
export default function CampaignsPage() {
  const navigate = useNavigate();
  const notify = useNotify();
  const confirm = useConfirm();
  const isSmall = useMediaQuery('(max-width:900px)');
  const [creating, setCreating] = useState(false);
  const { data, setData, loading, error, reload } = useResource(
    async () => get(`${NEWSLETTER_ADMIN}/campaigns`),
    { campaigns: [], quota: null }
  );
  const campaigns = data.campaigns || [];

  const open = (c) => navigate(adminPath(`newsletter/campaigns/${c.id}`));

  const create = async () => {
    setCreating(true);
    try {
      const d = await post(`${NEWSLETTER_ADMIN}/campaigns`, {
        name: '', subject: '', preheader: '', markAsAd: true,
        content: starterContent(),
        audience: { type: 'all', includePending: false, subscriberIds: [] }
      });
      open(d.campaign);
    } catch (e) {
      notify.error(e.message || 'יצירת הקמפיין נכשלה');
      setCreating(false);
    }
  };

  const duplicate = async (c) => {
    try {
      const full = (await get(`${NEWSLETTER_ADMIN}/campaigns/${c.id}`)).campaign;
      const d = await post(`${NEWSLETTER_ADMIN}/campaigns`, {
        name: `עותק של ${full.name || full.subject || 'קמפיין'}`,
        subject: full.subject,
        preheader: full.preheader,
        markAsAd: full.mark_as_ad,
        content: full.content,
        audience: full.audience
      });
      open(d.campaign);
    } catch (e) {
      notify.error(e.message || 'השכפול נכשל');
    }
  };

  const remove = async (c) => {
    const ok = await confirm({
      title: 'למחוק את הקמפיין?',
      message: c.status === 'draft' ? 'הטיוטה תימחק.' : 'הקמפיין והיסטוריית השליחה שלו יימחקו. המיילים שכבר נשלחו לא יושפעו.',
      confirmLabel: 'מחיקה',
      danger: true,
      onConfirm: () => del(`${NEWSLETTER_ADMIN}/campaigns/${c.id}`)
    });
    if (ok) {
      setData((d) => ({ ...d, campaigns: d.campaigns.filter((x) => x.id !== c.id) }));
      notify.success('הקמפיין נמחק');
    }
  };

  return (
    <>
      <PageHeader
        title="קמפיינים"
        description="מיילים שיווקיים למנויי הניוזלטר. כל מייל נשלח רק למי שמנוי, עם קישור הסרה."
        actions={(
          <Button
            variant="contained"
            startIcon={creating ? <CircularProgress size={14} color="inherit" /> : <AddIcon />}
            onClick={create}
            disabled={creating}
          >
            קמפיין חדש
          </Button>
        )}
      />

      <ErrorBanner error={error} onRetry={() => reload()} />

      {data.quota?.remaining != null ? (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          מכסת שליחה: נשלחו {data.quota.usedLast24h} מיילי ניוזלטר ב-24 השעות האחרונות, אפשר לשלוח עוד {data.quota.remaining}.
        </Typography>
      ) : null}

      <Panel>
        {loading ? <TableSkeleton rows={4} /> : !campaigns.length ? (
          <EmptyState
            icon={<CampaignOutlinedIcon />}
            title="אין קמפיינים עדיין"
            description="צרו קמפיין, עצבו את המייל, שלחו לעצמכם בדיקה ואז לכל המנויים."
            action={<Button variant="contained" startIcon={<AddIcon />} onClick={create} disabled={creating}>קמפיין חדש</Button>}
          />
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>קמפיין</TableCell>
                  <TableCell>סטטוס</TableCell>
                  {!isSmall ? <TableCell>תאריך</TableCell> : null}
                  {!isSmall ? <TableCell>תוצאות</TableCell> : null}
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {campaigns.map((c) => {
                  const st = STATUS[c.status] || STATUS.draft;
                  const s = c.stats || {};
                  return (
                    <TableRow key={c.id} hover onClick={() => open(c)} sx={{ cursor: 'pointer' }}>
                      <TableCell sx={{ maxWidth: 320 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{c.name || c.subject || 'ללא שם'}</Typography>
                        {c.name && c.subject ? <Typography variant="caption" noWrap component="div">{c.subject}</Typography> : null}
                      </TableCell>
                      <TableCell><StatusPill tone={st.tone}>{st.label}</StatusPill></TableCell>
                      {!isSmall ? (
                        <TableCell sx={{ whiteSpace: 'nowrap', color: tokens.textMuted }}>
                          {c.status === 'draft' ? `נערך ${formatDate(c.updated_at)}` : formatDate(c.sent_at || c.started_at)}
                        </TableCell>
                      ) : null}
                      {!isSmall ? (
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          {c.status === 'draft' ? '—' : (
                            <Typography variant="body2">
                              {s.sent}/{s.total} נשלחו
                              {s.delivered ? ` · ${s.delivered} נמסרו` : ''}
                              {s.bounced || s.failed ? ` · ${s.bounced + s.failed} בעיות` : ''}
                            </Typography>
                          )}
                        </TableCell>
                      ) : null}
                      <TableCell sx={{ textAlign: 'end !important', whiteSpace: 'nowrap' }}>
                        <RowActions onDelete={c.status !== 'sending' ? () => remove(c) : undefined}>
                          <Button size="small" startIcon={<ContentCopyIcon sx={{ fontSize: 15 }} />} onClick={() => duplicate(c)} sx={{ color: tokens.textMuted }}>
                            שכפול
                          </Button>
                        </RowActions>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Panel>
    </>
  );
}
