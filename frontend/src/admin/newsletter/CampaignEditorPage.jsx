import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress, Typography, useMediaQuery } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import ForwardToInboxOutlinedIcon from '@mui/icons-material/ForwardToInboxOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { get, post, put } from '../api';
import { useNotify } from '../components/feedback';
import { PageHeader, Section, Field, FieldRow, ToggleRow, Segmented, StatusPill, ErrorBanner, FieldLabel } from '../components/ui';
import { adminPath } from '../navigation';
import { API_ENDPOINTS } from '../../config';
import { tokens } from '../theme';
import BlockEditor from './BlockEditor';
import EmailPreview from './EmailPreview';
import CampaignReport from './CampaignReport';
import { ColorField } from './fields';
import { DEFAULT_SETTINGS } from './blocks';
import { NEWSLETTER_ADMIN, RecipientPickerDialog, SendConfirmDialog, TestSendDialog } from './CampaignDialogs';

const AD_PREFIX = 'פרסומת | ';
const STATUS = {
  draft: { tone: 'neutral', label: 'טיוטה' },
  sending: { tone: 'info', label: 'בשליחה' },
  sent: { tone: 'success', label: 'נשלח' },
  failed: { tone: 'error', label: 'נכשל' }
};

const editableFields = (c) => ({
  name: c.name,
  subject: c.subject,
  preheader: c.preheader,
  markAsAd: c.mark_as_ad !== false,
  content: c.content,
  audience: c.audience
});

export const finalSubject = (subject, markAsAd) => {
  const s = String(subject || '').trim();
  return markAsAd && s && !s.startsWith('פרסומת') ? `${AD_PREFIX}${s}` : s;
};

/** Route entry: a fresh editor per campaign id (state never leaks between campaigns). */
export default function CampaignEditorRoute() {
  const { campaignId } = useParams();
  return <CampaignEditorPage key={campaignId} campaignId={campaignId} />;
}

/** Create/edit a campaign draft with a live preview; shows the report once sent. */
function CampaignEditorPage({ campaignId }) {
  const navigate = useNavigate();
  const notify = useNotify();
  const isWide = useMediaQuery('(min-width:1200px)');
  const [campaign, setCampaign] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [saveState, setSaveState] = useState('saved'); // saved | dirty | saving | error
  const [saveError, setSaveError] = useState('');
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [products, setProducts] = useState([]);
  const [openBlockId, setOpenBlockId] = useState(null);
  const [mobileTab, setMobileTab] = useState('edit');
  const [audienceCount, setAudienceCount] = useState(null);
  const [quota, setQuota] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const draftRef = useRef(null);
  draftRef.current = draft;

  const loadCampaign = useCallback(async () => {
    try {
      const d = await get(`${NEWSLETTER_ADMIN}/campaigns/${campaignId}`);
      setCampaign(d.campaign);
      return d.campaign;
    } catch (e) {
      setLoadError(e.message || 'הטעינה נכשלה');
      return null;
    }
  }, [campaignId]);

  useEffect(() => {
    loadCampaign().then((c) => {
      if (!c) return;
      const fields = editableFields(c);
      fields.content = { settings: { ...DEFAULT_SETTINGS, ...(fields.content?.settings || {}) }, blocks: fields.content?.blocks || [] };
      fields.audience = { type: 'all', includePending: false, subscriberIds: [], ...(fields.audience || {}) };
      setDraft(fields);
    });
    get(API_ENDPOINTS.products).then((d) => setProducts(Array.isArray(d) ? d : d.products || [])).catch(() => {});
    get(`${NEWSLETTER_ADMIN}/campaigns`).then((d) => setQuota(d.quota)).catch(() => {});
  }, [loadCampaign]);

  const isDraft = campaign?.status === 'draft';

  // ----- autosave (drafts only) -----
  const save = useCallback(async () => {
    const current = draftRef.current;
    if (!current) return true;
    setSaveState('saving');
    try {
      const d = await put(`${NEWSLETTER_ADMIN}/campaigns/${campaignId}`, current);
      setCampaign(d.campaign);
      setSaveState(draftRef.current === current ? 'saved' : 'dirty');
      setSaveError('');
      return true;
    } catch (e) {
      setSaveState('error');
      setSaveError(e.message || 'השמירה נכשלה');
      return false;
    }
  }, [campaignId]);

  const firstDraft = useRef(true);
  useEffect(() => {
    if (!draft || !isDraft) return undefined;
    if (firstDraft.current) { firstDraft.current = false; return undefined; }
    setSaveState('dirty');
    const t = setTimeout(save, 1200);
    return () => clearTimeout(t);
  }, [draft, isDraft, save]);

  // Warn before leaving with unsaved edits
  useEffect(() => {
    const handler = (e) => {
      if (saveState === 'dirty' || saveState === 'saving') { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [saveState]);

  // ----- live preview -----
  const previewSource = draft || (campaign ? editableFields(campaign) : null);
  useEffect(() => {
    if (!previewSource) return undefined;
    let cancelled = false;
    setPreviewLoading(true);
    const t = setTimeout(async () => {
      try {
        const d = await post(`${NEWSLETTER_ADMIN}/campaigns/preview`, {
          subject: previewSource.subject,
          preheader: previewSource.preheader,
          content: previewSource.content
        });
        if (!cancelled) setPreviewHtml(d.html);
      } catch (_) {
        /* keep last preview */
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }, 450);
    return () => { cancelled = true; clearTimeout(t); };
  }, [previewSource?.subject, previewSource?.preheader, previewSource?.content]);

  // ----- audience size -----
  useEffect(() => {
    if (!draft || !isDraft) return undefined;
    let cancelled = false;
    const t = setTimeout(() => {
      post(`${NEWSLETTER_ADMIN}/campaigns/audience-count`, { audience: draft.audience })
        .then((d) => { if (!cancelled) setAudienceCount(d.count); })
        .catch(() => {});
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [draft?.audience, isDraft]);

  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const setContent = (patch) => setDraft((d) => ({ ...d, content: { ...d.content, ...patch } }));
  const setSettings = (patch) => setContent({ settings: { ...draft.content.settings, ...patch } });
  const setAudience = (patch) => set({ audience: { ...draft.audience, ...patch } });

  const ensureSaved = async () => (saveState === 'saved' ? true : save());

  const sendTest = async (to) => {
    if (!(await ensureSaved())) throw new Error('שמירת הטיוטה נכשלה');
    await post(`${NEWSLETTER_ADMIN}/campaigns/${campaignId}/test`, { to });
    notify.success(`מייל בדיקה נשלח ל-${to}`);
  };

  const openSend = async () => {
    if (!draft.subject.trim()) { notify.error('צריך להוסיף נושא לפני שליחה'); return; }
    if (!(await ensureSaved())) { notify.error('שמירת הטיוטה נכשלה'); return; }
    setSendOpen(true);
  };

  const confirmSend = async (count) => {
    await post(`${NEWSLETTER_ADMIN}/campaigns/${campaignId}/send`, { expectedCount: count });
    setSendOpen(false);
    notify.success('השליחה התחילה');
    await loadCampaign();
  };

  const duplicate = async () => {
    const source = editableFields(campaign);
    const d = await post(`${NEWSLETTER_ADMIN}/campaigns`, { ...source, name: `עותק של ${source.name || source.subject || 'קמפיין'}` });
    notify.success('נוצרה טיוטה חדשה');
    navigate(adminPath(`newsletter/campaigns/${d.campaign.id}`));
  };

  const back = (
    <Button component={RouterLink} to={adminPath('newsletter/campaigns')} startIcon={<ArrowForwardIcon />} size="small" sx={{ color: tokens.textMuted }}>
      כל הקמפיינים
    </Button>
  );

  if (loadError) return (<><PageHeader title="קמפיין" back={back} /><ErrorBanner error={loadError} /></>);
  if (!campaign || !draft) {
    return <Box sx={{ display: 'grid', placeItems: 'center', py: 10 }}><CircularProgress size={26} /></Box>;
  }

  const st = STATUS[campaign.status] || STATUS.draft;
  const subjectLine = finalSubject(draft.subject, draft.markAsAd);

  // ----- sent / sending → report -----
  if (!isDraft) {
    return (
      <>
        <PageHeader
          back={back}
          title={campaign.name || campaign.subject || 'קמפיין'}
          description={(
            <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <StatusPill tone={st.tone}>{st.label}</StatusPill>
              <span>{subjectLine}</span>
              {campaign.sent_at ? <span>· {new Date(campaign.sent_at).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}</span> : null}
            </Box>
          )}
          actions={<Button variant="outlined" startIcon={<ContentCopyIcon />} onClick={duplicate}>שכפול לטיוטה חדשה</Button>}
        />
        <CampaignReport campaign={campaign} onRefresh={loadCampaign} previewHtml={previewHtml} />
      </>
    );
  }

  // ----- draft → editor -----
  const saveLabel = {
    saved: 'נשמר',
    dirty: 'יש שינויים…',
    saving: 'שומר…',
    error: 'השמירה נכשלה'
  }[saveState];

  const editor = (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Section title="פרטי המייל">
        <Field label="שם פנימי" hint="רק אתם רואים אותו" value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="למשל: מבצע חנוכה" fullWidth />
        <Field label="נושא" required hint={`${draft.subject.length}/250`} value={draft.subject} onChange={(e) => set({ subject: e.target.value })} inputProps={{ maxLength: 250 }} fullWidth />
        <Field label="טקסט מקדים" hint="השורה האפורה ליד הנושא בתיבת הדואר" value={draft.preheader} onChange={(e) => set({ preheader: e.target.value })} inputProps={{ maxLength: 250 }} fullWidth />
        <ToggleRow
          label='הוספת "פרסומת" לתחילת הנושא'
          description="חוק התקשורת מחייב לסמן כך מיילים שיווקיים"
          checked={draft.markAsAd}
          onChange={(markAsAd) => set({ markAsAd })}
        />
      </Section>

      <Section title="נמענים">
        <Segmented
          ariaLabel="קהל"
          value={draft.audience.type}
          onChange={(type) => setAudience({ type })}
          options={[{ value: 'all', label: 'כל המנויים המאושרים' }, { value: 'selected', label: 'בחירה ידנית' }]}
        />
        {draft.audience.type === 'selected' ? (
          <Button variant="outlined" startIcon={<GroupOutlinedIcon />} onClick={() => setPickerOpen(true)} sx={{ justifySelf: 'start' }}>
            בחירת נמענים ({draft.audience.subscriberIds.length} נבחרו)
          </Button>
        ) : null}
        <ToggleRow
          label="לכלול גם מנויים שלא אישרו את המייל"
          description="לא מומלץ: חלק מהכתובות עלולות להיות שגויות או לא שלהם"
          checked={draft.audience.includePending}
          onChange={(includePending) => setAudience({ includePending })}
        />
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {audienceCount == null ? '…' : `${audienceCount} נמענים`}
          {quota?.remaining != null ? (
            <Typography component="span" variant="caption" sx={{ marginInlineStart: 1 }}>
              · אפשר לשלוח עוד {quota.remaining} היום
            </Typography>
          ) : null}
        </Typography>
      </Section>

      <Section title="תוכן" description="לחצו על בלוק כדי לערוך אותו. החצים משנים את הסדר.">
        <BlockEditor
          blocks={draft.content.blocks}
          onChange={(blocks) => setContent({ blocks })}
          products={products}
          openId={openBlockId}
          setOpenId={setOpenBlockId}
        />
      </Section>

      <Section title="עיצוב כללי">
        <ColorField label="רקע מסביב למייל" value={draft.content.settings.bodyBg} onChange={(bodyBg) => setSettings({ bodyBg })} />
        <ColorField label="רקע המייל" value={draft.content.settings.contentBg} onChange={(contentBg) => setSettings({ contentBg })} />
        <FieldRow>
          <ColorField label="צבע טקסט" value={draft.content.settings.textColor} onChange={(textColor) => setSettings({ textColor })} />
          <ColorField label="צבע מותג (כותרות, כפתורים, קישורים)" value={draft.content.settings.accent} onChange={(accent) => setSettings({ accent })} />
        </FieldRow>
        <ToggleRow label="לוגו בראש המייל" checked={draft.content.settings.showLogo !== false} onChange={(showLogo) => setSettings({ showLogo })} />
        <Box>
          <FieldLabel>גופן</FieldLabel>
          <Typography variant="caption">
            הגופן של האתר (Sunday) מוצג באפליקציות שתומכות בגופנים (Apple Mail, אייפון). ב-Gmail וב-Outlook מוצג גופן דומה.
          </Typography>
        </Box>
      </Section>
    </Box>
  );

  const preview = (
    <EmailPreview
      html={previewHtml}
      loading={previewLoading}
      subject={subjectLine}
      preheader={draft.preheader}
      sender={quota?.sender}
    />
  );

  return (
    <>
      <PageHeader
        back={back}
        title={draft.name || draft.subject || 'קמפיין חדש'}
        description={(
          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
            <StatusPill tone="neutral">טיוטה</StatusPill>
            <Box component="span" sx={{ color: saveState === 'error' ? 'error.main' : tokens.textSubtle }}>{saveLabel}</Box>
          </Box>
        )}
        actions={(
          <>
            <Button variant="outlined" startIcon={<ForwardToInboxOutlinedIcon />} onClick={() => setTestOpen(true)}>שליחת בדיקה</Button>
            <Button variant="contained" color="secondary" startIcon={<SendOutlinedIcon />} onClick={openSend}>שליחה</Button>
          </>
        )}
      />

      {saveState === 'error' ? <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={save}>נסו שוב</Button>}>{saveError}</Alert> : null}

      {isWide ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(400px, 480px) minmax(0, 1fr)', gap: 2.5, alignItems: 'start' }}>
          {editor}
          {preview}
        </Box>
      ) : (
        <>
          <Box sx={{ mb: 2 }}>
            <Segmented ariaLabel="תצוגה" value={mobileTab} onChange={setMobileTab} options={[{ value: 'edit', label: 'עריכה' }, { value: 'preview', label: 'תצוגה מקדימה' }]} />
          </Box>
          {mobileTab === 'edit' ? editor : preview}
        </>
      )}

      <RecipientPickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        selectedIds={draft.audience.subscriberIds}
        includePending={draft.audience.includePending}
        onSave={(subscriberIds) => setAudience({ subscriberIds })}
      />
      <TestSendDialog open={testOpen} onClose={() => setTestOpen(false)} onSend={sendTest} />
      <SendConfirmDialog
        open={sendOpen}
        onClose={() => setSendOpen(false)}
        campaign={campaign}
        finalSubject={subjectLine}
        fromLabel={quota?.sender || ''}
        onConfirm={confirmSend}
      />
    </>
  );
}
