import React, { useMemo, useState } from 'react';
import { Box, Button, Typography, Switch, MenuItem, IconButton, Tooltip } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ScheduleIcon from '@mui/icons-material/Schedule';
import { API_ENDPOINTS } from '../../config';
import { get, post, put, del } from '../api';
import { useResource } from '../hooks';
import { useNotify, useConfirm } from '../components/feedback';
import {
  PageHeader, Panel, EmptyState, TableSkeleton, ErrorBanner, RowActions, MoveButtons, StatusPill,
  FormDialog, Field, FieldRow, FieldLabel, ToggleRow
} from '../components/ui';
import { buildAnnouncementSegments } from '../../utils/announcementLinks';
import { tokens } from '../theme';

const ICON_OPTIONS = [
  { value: '', label: 'ללא אייקון' },
  { value: 'shipping', label: 'משלוח' },
  { value: 'mail', label: 'מייל / ניוזלטר' }
];

const ACTION_OPTIONS = [
  { value: '', label: 'ללא' },
  { value: 'newsletter', label: 'פתיחת חלון הניוזלטר' }
];

const emptyLink = () => ({ linkText: '', url: '' });
const emptyForm = () => ({ text: '', textEn: '', links: [], icon: '', action: '', isActive: true, startDate: '', endDate: '' });

function toDatetimeLocal(value) {
  if (!value) return '';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

const isItemActive = (it) => it.isActive !== false && it.is_active !== false;

function scheduleLabel(item) {
  const s = item.startDate || item.start_date;
  const e = item.endDate || item.end_date;
  if (!s && !e) return null;
  const fmt = (v) => new Date(v).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `${s ? fmt(s) : 'מיד'} – ${e ? fmt(e) : 'ללא סיום'}`;
}

function scheduleState(item) {
  const now = Date.now();
  const s = item.startDate || item.start_date;
  const e = item.endDate || item.end_date;
  if (e && new Date(e).getTime() < now) return 'ended';
  if (s && new Date(s).getTime() > now) return 'scheduled';
  return 'live';
}

function PreviewBar({ text, links, icon }) {
  const segments = useMemo(() => buildAnnouncementSegments(text, links), [text, links]);
  const Icon = icon === 'shipping' ? LocalShippingOutlinedIcon : icon === 'mail' ? MailOutlineIcon : null;
  return (
    <Box sx={{ borderRadius: '10px', overflow: 'hidden', border: `1px solid ${tokens.border}` }}>
      <Box
        sx={{
          backgroundColor: 'var(--brand-orange, #d8472a)',
          color: '#fff',
          height: 30,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          px: 2,
          direction: 'rtl',
          fontSize: '0.78rem',
          fontWeight: 600,
          lineHeight: 1,
          gap: 0.5,
          overflow: 'hidden'
        }}
      >
        {Icon ? <Icon sx={{ fontSize: '0.95rem' }} /> : null}
        <Box component="span" sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {text ? segments.map((seg, i) => (
            seg.type === 'link'
              ? <Box component="span" key={i} sx={{ textDecoration: 'underline', textUnderlineOffset: '0.12em', mx: '0.05em' }}>{seg.value}</Box>
              : <React.Fragment key={i}>{seg.value}</React.Fragment>
          )) : <Box component="span" sx={{ opacity: 0.7 }}>כאן יופיע המשפט</Box>}
        </Box>
      </Box>
      <Box sx={{ height: 16, backgroundColor: 'rgba(245, 240, 227, 0.95)' }} />
    </Box>
  );
}

export default function AnnouncementsPage() {
  const notify = useNotify();
  const confirm = useConfirm();
  const { data: items, setData: setItems, loading, error, reload } = useResource(async () => {
    const data = await get(`${API_ENDPOINTS.announcements}/admin/all`);
    return Array.isArray(data.items) ? data.items : [];
  }, []);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [reordering, setReordering] = useState(false);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setSubmitError('');
    setDialogOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({
      text: item.text || '',
      textEn: item.textEn || item.text_en || '',
      links: Array.isArray(item.links)
        ? item.links.map((l) => ({ linkText: l.linkText || l.link_text || '', url: l.url || '' }))
        : [],
      icon: item.icon || '',
      action: item.action || '',
      isActive: isItemActive(item),
      startDate: toDatetimeLocal(item.startDate || item.start_date),
      endDate: toDatetimeLocal(item.endDate || item.end_date)
    });
    setSubmitError('');
    setDialogOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setSubmitError('');
    try {
      const payload = {
        text: form.text,
        textEn: form.textEn,
        links: form.links,
        icon: form.icon,
        action: form.action,
        isActive: form.isActive,
        startDate: form.startDate ? new Date(form.startDate).toISOString() : null,
        endDate: form.endDate ? new Date(form.endDate).toISOString() : null
      };
      if (editing) await put(`${API_ENDPOINTS.announcements}/admin/${editing.id}`, payload);
      else await post(`${API_ENDPOINTS.announcements}/admin`, payload);
      setDialogOpen(false);
      notify.success(editing ? 'ההודעה עודכנה' : 'ההודעה נוצרה');
      reload({ silent: true });
    } catch (e) {
      setSubmitError(e.message || 'שמירה נכשלה');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item) => {
    const ok = await confirm({
      title: 'למחוק את ההודעה?',
      message: `"${item.text}"`,
      confirmLabel: 'מחיקה',
      danger: true,
      onConfirm: () => del(`${API_ENDPOINTS.announcements}/admin/${item.id}`)
    });
    if (ok) { notify.success('ההודעה נמחקה'); reload({ silent: true }); }
  };

  const toggleActive = async (item) => {
    const next = !isItemActive(item);
    setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, isActive: next, is_active: next } : it)));
    try {
      await put(`${API_ENDPOINTS.announcements}/admin/${item.id}`, { isActive: next });
      notify.success(next ? 'ההודעה הופעלה' : 'ההודעה כובתה');
      reload({ silent: true });
    } catch (e) {
      notify.error(e.message || 'עדכון נכשל');
      reload({ silent: true });
    }
  };

  const move = async (index, direction) => {
    const next = [...items];
    const j = index + direction;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j], next[index]];
    setItems(next);
    setReordering(true);
    try {
      const data = await put(`${API_ENDPOINTS.announcements}/admin/reorder`, { ids: next.map((it) => it.id) });
      if (Array.isArray(data.items)) setItems(data.items);
    } catch (e) {
      notify.error(e.message || 'שינוי הסדר נכשל');
      reload({ silent: true });
    } finally {
      setReordering(false);
    }
  };

  const updateLink = (index, patch) => setForm((f) => ({ ...f, links: f.links.map((l, i) => (i === index ? { ...l, ...patch } : l)) }));

  return (
    <>
      <PageHeader
        title="פס הודעות"
        description="פס צר בראש כל עמוד באתר. כשיש כמה הודעות פעילות, הן מתחלפות לפי הסדר כאן."
        actions={<Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>הודעה חדשה</Button>}
      />

      <ErrorBanner error={error} onRetry={() => reload()} />

      <Panel>
        {loading ? (
          <TableSkeleton rows={3} />
        ) : !items.length ? (
          <EmptyState
            icon={<CampaignOutlinedIcon />}
            title="אין הודעות עדיין"
            description="למשל: משלוח חינם בקנייה מעל סכום מסוים."
            action={<Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>הודעה חדשה</Button>}
          />
        ) : (
          items.map((item, index) => {
            const active = isItemActive(item);
            const sched = scheduleLabel(item);
            const state = scheduleState(item);
            const linksCount = (item.links || []).length;
            return (
              <Box
                key={item.id}
                onClick={() => openEdit(item)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: { xs: 1, sm: 2 },
                  px: { xs: 1, sm: 2 },
                  py: 1.5,
                  borderTop: index ? `1px solid ${tokens.border}` : 0,
                  cursor: 'pointer',
                  '&:hover': { backgroundColor: tokens.surfaceMuted }
                }}
              >
                <MoveButtons index={index} count={items.length} onMove={move} disabled={reordering} />
                <Box sx={{ flex: 1, minWidth: 0, opacity: active ? 1 : 0.6 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{item.text}</Typography>
                  <Box sx={{ display: 'flex', gap: 1, mt: 0.75, flexWrap: 'wrap', alignItems: 'center' }}>
                    {!active ? <StatusPill>כבויה</StatusPill>
                      : state === 'ended' ? <StatusPill tone="error">הסתיימה</StatusPill>
                        : state === 'scheduled' ? <StatusPill tone="info">מתוזמנת</StatusPill>
                          : <StatusPill tone="success">מוצגת</StatusPill>}
                    {sched ? (
                      <Typography variant="caption" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                        <ScheduleIcon sx={{ fontSize: 14 }} /> {sched}
                      </Typography>
                    ) : null}
                    {linksCount ? <Typography variant="caption">{linksCount} קישורים</Typography> : null}
                  </Box>
                </Box>
                <Box onClick={(e) => e.stopPropagation()} sx={{ display: 'flex', alignItems: 'center' }}>
                  <Switch size="small" checked={active} onChange={() => toggleActive(item)} inputProps={{ 'aria-label': 'הפעלה' }} />
                  <RowActions onEdit={() => openEdit(item)} onDelete={() => remove(item)} />
                </Box>
              </Box>
            );
          })
        )}
      </Panel>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? 'עריכת הודעה' : 'הודעה חדשה'}
        onSubmit={save}
        saving={saving}
        error={submitError}
        submitDisabled={!form.text.trim()}
        submitLabel={editing ? 'שמירה' : 'יצירה'}
        maxWidth="md"
      >
        <Box>
          <FieldLabel>תצוגה מקדימה</FieldLabel>
          <PreviewBar text={form.text} links={form.links} icon={form.icon} />
        </Box>

        <Field
          label="משפט ההודעה (עברית)"
          required
          value={form.text}
          onChange={(e) => set({ text: e.target.value })}
          inputProps={{ maxLength: 120 }}
          hint={`${form.text.length}/120`}
        />
        <Field
          label="משפט באנגלית (אופציונלי)"
          dir="ltr"
          value={form.textEn}
          onChange={(e) => set({ textEn: e.target.value })}
          inputProps={{ maxLength: 120 }}
          hint={`${form.textEn.length}/120`}
        />

        <FieldRow>
          <Field select label="אייקון" value={form.icon} onChange={(e) => set({ icon: e.target.value })} SelectProps={{ displayEmpty: true }}>
            {ICON_OPTIONS.map((o) => <MenuItem key={o.value || 'none'} value={o.value}>{o.label}</MenuItem>)}
          </Field>
          <Field
            select
            label="פעולה בלחיצה"
            value={form.action}
            onChange={(e) => set({ action: e.target.value })}
            SelectProps={{ displayEmpty: true }}
            helperText="פתיחת הניוזלטר הופכת את כל ההודעה ללחיצה"
          >
            {ACTION_OPTIONS.map((o) => <MenuItem key={o.value || 'none'} value={o.value}>{o.label}</MenuItem>)}
          </Field>
        </FieldRow>

        <Box>
          <FieldLabel>קישורים</FieldLabel>
          <Typography variant="caption" sx={{ display: 'block', mb: 1.25 }}>
            הזינו את המילים המדויקות מהמשפט שיהפכו לקישור (ריק = כל המשפט). הכתובת יכולה להיות נתיב באתר (מתחיל ב-/), קישור חיצוני, mailto:, או המילה newsletter.
          </Typography>
          <Box sx={{ display: 'grid', gap: 1 }}>
            {form.links.map((link, index) => (
              <Box key={index} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                <Box sx={{ flex: 1, display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                  <Field placeholder="מילים לקישור" value={link.linkText} onChange={(e) => updateLink(index, { linkText: e.target.value })} inputProps={{ 'aria-label': 'מילים לקישור' }} />
                  <Field placeholder="/about או https://… או newsletter" dir="ltr" value={link.url} onChange={(e) => updateLink(index, { url: e.target.value })} inputProps={{ 'aria-label': 'כתובת הקישור' }} />
                </Box>
                <Tooltip title="הסרת הקישור">
                  <IconButton aria-label="הסרת הקישור" onClick={() => set({ links: form.links.filter((_, i) => i !== index) })} sx={{ mt: 0.25, '&:hover': { color: 'error.main' } }}>
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            ))}
          </Box>
          <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => set({ links: [...form.links, emptyLink()] })} sx={{ mt: form.links.length ? 1.25 : 0 }}>
            הוספת קישור
          </Button>
        </Box>

        <FieldRow>
          <Field label="הצגה מ- (אופציונלי)" type="datetime-local" value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          <Field label="הצגה עד (אופציונלי)" type="datetime-local" value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} />
        </FieldRow>

        <ToggleRow label="הודעה פעילה" checked={form.isActive} onChange={(v) => set({ isActive: v })} />
      </FormDialog>
    </>
  );
}
