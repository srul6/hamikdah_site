import React, { useCallback, useEffect, useState } from 'react';
import { Box, Button, Typography, Alert, CircularProgress, Skeleton } from '@mui/material';
import { API_ENDPOINTS } from '../../config';
import { get, put } from '../api';
import { useNotify } from '../components/feedback';
import { PageHeader, Section, Field, FieldRow, ToggleRow, Panel, ErrorBanner, StatusPill } from '../components/ui';
import ImageUploader from '../components/ImageUploader';
import { tokens } from '../theme';

const emptyForm = () => ({
  titleHe: '',
  titleEn: '',
  bodyHe: '',
  bodyEn: '',
  imageUrl: '',
  imageDescriptionHe: '',
  imageDescriptionEn: '',
  imageCopyrightHe: '',
  imageCopyrightEn: '',
  active: true
});

function formFromSection(section) {
  if (!section) return emptyForm();
  return {
    titleHe: section.titleHe || section.title_he || '',
    titleEn: section.titleEn || section.title_en || '',
    bodyHe: section.bodyHe || section.body_he || '',
    bodyEn: section.bodyEn || section.body_en || '',
    imageUrl: section.imageUrl || section.image_url || '',
    imageDescriptionHe: section.imageDescriptionHe || section.image_description_he || '',
    imageDescriptionEn: section.imageDescriptionEn || section.image_description_en || '',
    imageCopyrightHe: section.imageCopyrightHe || section.image_copyright_he || '',
    imageCopyrightEn: section.imageCopyrightEn || section.image_copyright_en || '',
    active: section.active !== false
  };
}

export default function HomepageTextPage() {
  const notify = useNotify();
  const [form, setForm] = useState(emptyForm);
  const [baseline, setBaseline] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await get(`${API_ENDPOINTS.homepageText}/admin`);
      const next = formFromSection(data.section);
      setForm(next);
      setBaseline(JSON.stringify(next));
    } catch (e) {
      setLoadError(e.message || 'טעינת הטקסט נכשלה');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const dirty = !loading && JSON.stringify(form) !== baseline;

  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    setSaving(true);
    setSaveError('');
    try {
      const data = await put(`${API_ENDPOINTS.homepageText}/admin`, {
        titleHe: form.titleHe,
        titleEn: form.titleEn,
        bodyHe: form.bodyHe,
        bodyEn: form.bodyEn,
        imageUrl: form.imageUrl || '',
        imageDescriptionHe: form.imageDescriptionHe || '',
        imageDescriptionEn: form.imageDescriptionEn || '',
        imageCopyrightHe: form.imageCopyrightHe || '',
        imageCopyrightEn: form.imageCopyrightEn || '',
        active: form.active
      });
      const next = formFromSection(data.section);
      setForm(next);
      setBaseline(JSON.stringify(next));
      notify.success('הטקסט בדף הבית נשמר');
    } catch (e) {
      setSaveError(e.message || 'השמירה נכשלה');
    } finally {
      setSaving(false);
    }
  };

  const bodyEmpty = !String(form.bodyHe || '').trim() && !String(form.bodyEn || '').trim();
  const visible = form.active && !bodyEmpty;

  return (
    <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (!saving && dirty) save(); }}>
      <PageHeader
        title="טקסט בדף הבית"
        description="חלק אופציונלי בדף הבית, מעל ביקורות הלקוחות: כותרת, טקסט ותמונה."
      />

      <ErrorBanner error={loadError} onRetry={load} />

      {loading ? (
        <Box sx={{ display: 'grid', gap: 2 }}>{[0, 1].map((i) => <Skeleton key={i} variant="rounded" height={200} />)}</Box>
      ) : loadError ? null : (
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Section
            title="תצוגה באתר"
            actions={visible ? <StatusPill tone="success">מוצג</StatusPill> : <StatusPill>מוסתר</StatusPill>}
          >
            <ToggleRow
              label="הצגת החלק בדף הבית"
              description="החלק מוצג רק כשהמתג פעיל ויש טקסט בגוף ההודעה."
              checked={form.active}
              onChange={(v) => setField('active', v)}
            />
            {form.active && bodyEmpty ? (
              <Alert severity="info">שני שדות הטקסט (עברית ואנגלית) ריקים, ולכן החלק לא יוצג בדף הבית.</Alert>
            ) : null}
          </Section>

          <Section title="טקסט" description="מילים נבחרות מודגשות אוטומטית באתר. טקסט ריק בשפה מסוימת מסתיר את החלק באותה שפה.">
            <FieldRow>
              <Field label="כותרת (עברית)" value={form.titleHe} onChange={(e) => setField('titleHe', e.target.value)} />
              <Field label="כותרת (אנגלית)" dir="ltr" value={form.titleEn} onChange={(e) => setField('titleEn', e.target.value)} />
            </FieldRow>
            <FieldRow>
              <Field label="טקסט (עברית)" multiline minRows={6} value={form.bodyHe} onChange={(e) => setField('bodyHe', e.target.value)} />
              <Field label="טקסט (אנגלית)" dir="ltr" multiline minRows={6} value={form.bodyEn} onChange={(e) => setField('bodyEn', e.target.value)} />
            </FieldRow>
          </Section>

          <Section title="תמונה" description="אופציונלי. מוצגת לצד הטקסט במחשב. בלי תמונה, החלק מוצג כטקסט בלבד.">
            <ImageUploader
              value={form.imageUrl}
              onChange={(url) => setField('imageUrl', url || '')}
              folder="homepage-text"
            />
            <FieldRow>
              <Field label="תיאור התמונה (עברית)" value={form.imageDescriptionHe} onChange={(e) => setField('imageDescriptionHe', e.target.value)} helperText="מוצג מתחת לתמונה. ריק = מוסתר." />
              <Field label="תיאור התמונה (אנגלית)" dir="ltr" value={form.imageDescriptionEn} onChange={(e) => setField('imageDescriptionEn', e.target.value)} />
            </FieldRow>
            <FieldRow>
              <Field label="קרדיט / זכויות (עברית)" value={form.imageCopyrightHe} onChange={(e) => setField('imageCopyrightHe', e.target.value)} helperText="שם הצלם או זכויות יוצרים, מתחת לתיאור." />
              <Field label="קרדיט / זכויות (אנגלית)" dir="ltr" value={form.imageCopyrightEn} onChange={(e) => setField('imageCopyrightEn', e.target.value)} />
            </FieldRow>
          </Section>

          <Panel
            sx={{
              position: 'sticky',
              bottom: { xs: 8, sm: 16 },
              px: 2,
              py: 1.25,
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              flexWrap: 'wrap',
              boxShadow: tokens.shadowMd,
              zIndex: 5
            }}
          >
            <Typography variant="body2" sx={{ flex: 1, minWidth: 160, color: saveError ? 'error.main' : dirty ? 'warning.dark' : 'text.secondary', fontWeight: dirty || saveError ? 600 : 400 }}>
              {saveError || (dirty ? 'יש שינויים שלא נשמרו' : 'כל השינויים נשמרו')}
            </Typography>
            <Button
              variant="outlined"
              disabled={!dirty || saving}
              onClick={() => { setForm(JSON.parse(baseline)); setSaveError(''); }}
            >
              ביטול שינויים
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={!dirty || saving}
              startIcon={saving ? <CircularProgress size={14} color="inherit" /> : null}
            >
              {saving ? 'שומר…' : 'שמירה'}
            </Button>
          </Panel>
        </Box>
      )}
    </Box>
  );
}
