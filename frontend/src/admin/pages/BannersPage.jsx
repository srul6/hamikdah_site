import React, { useState } from 'react';
import {
  Box, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, useMediaQuery
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import WebAssetOutlinedIcon from '@mui/icons-material/WebAssetOutlined';
import { API_ENDPOINTS } from '../../config';
import { get, post, put, del } from '../api';
import { useResource } from '../hooks';
import { useNotify, useConfirm } from '../components/feedback';
import {
  PageHeader, Panel, StatusPill, Tag, Thumb, EmptyState, TableSkeleton, ErrorBanner, RowActions,
  FormDialog, Field, FieldRow, FieldLabel, Segmented, ToggleRow
} from '../components/ui';
import ImageUploader from '../components/ImageUploader';
import { bannerTextLines, MAX_BANNER_TEXT_LINES } from '../../banners/BannerSlot';

const PLACEMENTS = [
  { value: 'site_entry', label: 'חלון בכניסה לאתר', hint: 'חלון קופץ בדף הבית, פעם אחת בכל ביקור' },
  { value: 'homepage_section', label: 'בתוך דף הבית', hint: 'באנר בין חלקי דף הבית' },
  { value: 'cart', label: 'בעגלת הקניות', hint: 'באנר בדף העגלה' }
];
const placementLabel = (v) => PLACEMENTS.find((p) => p.value === v)?.label || v;

function toLineFields(body) {
  const lines = bannerTextLines(body);
  return Array.from({ length: MAX_BANNER_TEXT_LINES }, (_, i) => lines[i] || '');
}

const emptyForm = () => ({
  title: '',
  textLines: toLineFields(''),
  buttonText: '',
  buttonLink: '',
  placement: 'site_entry',
  images: [],
  active: true,
  startDate: '',
  endDate: '',
  sortOrder: '0'
});

function bannerStatus(b) {
  if (!b.active) return { tone: 'neutral', label: 'כבוי' };
  const today = new Date().toISOString().slice(0, 10);
  const end = b.endDate ? String(b.endDate).slice(0, 10) : '';
  const start = b.startDate ? String(b.startDate).slice(0, 10) : '';
  if (end && end < today) return { tone: 'error', label: 'הסתיים' };
  if (start && start > today) return { tone: 'info', label: 'מתוזמן' };
  return { tone: 'success', label: 'פעיל' };
}

export default function BannersPage() {
  const notify = useNotify();
  const confirm = useConfirm();
  const isSmall = useMediaQuery('(max-width:900px)');
  const { data: banners, loading, error, reload } = useResource(async () => {
    const data = await get(`${API_ENDPOINTS.banners}/admin/all`);
    return data.banners || [];
  }, []);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setSubmitError('');
    setDialogOpen(true);
  };

  const openEdit = (b) => {
    setEditing(b);
    setForm({
      title: b.title || '',
      textLines: toLineFields(b.bodyText || b.body_text || ''),
      buttonText: b.buttonText || b.button_text || '',
      buttonLink: b.buttonLink || b.button_link || '',
      placement: b.placement,
      images: b.images || [],
      active: !!b.active,
      startDate: b.startDate ? String(b.startDate).slice(0, 10) : '',
      endDate: b.endDate ? String(b.endDate).slice(0, 10) : '',
      sortOrder: String(b.sortOrder ?? 0)
    });
    setSubmitError('');
    setDialogOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setSubmitError('');
    try {
      const payload = {
        title: form.title,
        bodyText: form.textLines.map((l) => l.trim()).filter(Boolean).join('\n'),
        buttonText: form.buttonText,
        buttonLink: form.buttonLink,
        placement: form.placement,
        images: form.images,
        active: form.active,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        sortOrder: parseInt(form.sortOrder, 10) || 0
      };
      if (editing) await put(`${API_ENDPOINTS.banners}/admin/${editing.id}`, payload);
      else await post(`${API_ENDPOINTS.banners}/admin`, payload);
      setDialogOpen(false);
      notify.success(editing ? 'הבאנר עודכן' : 'הבאנר נוצר');
      reload({ silent: true });
    } catch (e) {
      setSubmitError(e.message || 'השמירה נכשלה');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (b) => {
    const ok = await confirm({
      title: 'למחוק את הבאנר?',
      message: `"${b.title || placementLabel(b.placement)}" יוסר מהאתר.`,
      confirmLabel: 'מחיקה',
      danger: true,
      onConfirm: () => del(`${API_ENDPOINTS.banners}/admin/${b.id}`)
    });
    if (ok) { notify.success('הבאנר נמחק'); reload({ silent: true }); }
  };

  const currentPlacement = PLACEMENTS.find((p) => p.value === form.placement);

  return (
    <>
      <PageHeader
        title="באנרים"
        description="הודעות שיווקיות עם תמונה וטקסט: חלון בכניסה לאתר, באנר בדף הבית או בעגלה."
        actions={<Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>באנר חדש</Button>}
      />

      <ErrorBanner error={error} onRetry={() => reload()} />

      <Panel>
        {loading ? (
          <TableSkeleton rows={3} />
        ) : !banners.length ? (
          <EmptyState
            icon={<WebAssetOutlinedIcon />}
            title="אין באנרים עדיין"
            action={<Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>באנר חדש</Button>}
          />
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>באנר</TableCell>
                  <TableCell>מיקום</TableCell>
                  <TableCell>סטטוס</TableCell>
                  {!isSmall ? <TableCell>סדר</TableCell> : null}
                  <TableCell sx={{ width: 96 }} />
                </TableRow>
              </TableHead>
              <TableBody>
                {banners.map((b) => {
                  const status = bannerStatus(b);
                  return (
                    <TableRow key={b.id} hover sx={{ cursor: 'pointer' }} onClick={() => openEdit(b)}>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                          <Thumb src={(b.images || [])[0]} size={48} />
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{b.title || 'ללא כותרת'}</Typography>
                            <Typography variant="caption" noWrap component="div">
                              {bannerTextLines(b.bodyText || b.body_text || '')[0] || '—'}
                            </Typography>
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell><Tag>{placementLabel(b.placement)}</Tag></TableCell>
                      <TableCell><StatusPill tone={status.tone}>{status.label}</StatusPill></TableCell>
                      {!isSmall ? <TableCell>{b.sortOrder}</TableCell> : null}
                      <TableCell sx={{ textAlign: 'end !important' }}>
                        <RowActions onEdit={() => openEdit(b)} onDelete={() => remove(b)} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Panel>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? 'עריכת באנר' : 'באנר חדש'}
        onSubmit={save}
        saving={saving}
        error={submitError}
        submitLabel={editing ? 'שמירה' : 'יצירה'}
        maxWidth="md"
      >
        <Box>
          <FieldLabel>איפה להציג?</FieldLabel>
          <Segmented
            ariaLabel="מיקום הבאנר"
            size="small"
            value={form.placement}
            onChange={(v) => set({ placement: v })}
            options={PLACEMENTS.map(({ value, label }) => ({ value, label }))}
          />
          {currentPlacement ? <Typography variant="caption" sx={{ display: 'block', mt: 0.75 }}>{currentPlacement.hint}</Typography> : null}
        </Box>

        <Field label="כותרת" value={form.title} onChange={(e) => set({ title: e.target.value })} />

        <Box>
          <FieldLabel hint="כל שורה מוצגת בתיבה כתומה משלה; שורות ריקות לא מוצגות">שורות טקסט</FieldLabel>
          <Box sx={{ display: 'grid', gap: 1 }}>
            {form.textLines.map((line, i) => (
              <Field
                key={i}
                placeholder={`שורה ${i + 1}`}
                value={line}
                inputProps={{ 'aria-label': `שורת טקסט ${i + 1}` }}
                onChange={(e) => {
                  const textLines = [...form.textLines];
                  textLines[i] = e.target.value.replace(/\r?\n/g, ' ');
                  set({ textLines });
                }}
              />
            ))}
          </Box>
        </Box>

        <FieldRow>
          <Field label="טקסט תחתון" value={form.buttonText} onChange={(e) => set({ buttonText: e.target.value })} helperText="טקסט קטן בתחתית הבאנר (ללא רקע)" />
          <Field label="קישור לטקסט התחתון" dir="ltr" value={form.buttonLink} onChange={(e) => set({ buttonLink: e.target.value })} placeholder="/cart או https://…" helperText="אופציונלי, הופך את הטקסט ללחיץ" />
        </FieldRow>

        <ImageUploader
          label="תמונות"
          multiple
          folder="banners"
          value={form.images}
          onChange={(imgs) => set({ images: Array.isArray(imgs) ? imgs : [] })}
        />

        <FieldRow cols={3}>
          <Field label="תאריך התחלה" type="date" value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} helperText="ריק = מיד" />
          <Field label="תאריך סיום" type="date" value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} helperText="ריק = ללא סיום" />
          <Field label="סדר" type="number" value={form.sortOrder} onChange={(e) => set({ sortOrder: e.target.value })} helperText="מספר נמוך מוצג קודם" />
        </FieldRow>

        <ToggleRow label="באנר פעיל" checked={form.active} onChange={(v) => set({ active: v })} />
      </FormDialog>
    </>
  );
}
