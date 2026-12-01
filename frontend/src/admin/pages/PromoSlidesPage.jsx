import React, { useEffect, useState } from 'react';
import { Box, Button, Typography, Switch, MenuItem, Tooltip } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ViewCarouselOutlinedIcon from '@mui/icons-material/ViewCarouselOutlined';
import LinkIcon from '@mui/icons-material/Link';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';
import { API_ENDPOINTS } from '../../config';
import { get, post, put, del } from '../api';
import { useResource } from '../hooks';
import { useNotify, useConfirm } from '../components/feedback';
import {
  PageHeader, Panel, EmptyState, TableSkeleton, ErrorBanner, RowActions, MoveButtons, StatusPill,
  FormDialog, Field, FieldRow, FieldLabel, Segmented, ToggleRow
} from '../components/ui';
import ImageUploader from '../components/ImageUploader';
import { getImageUrl } from '../../utils/imageUtils';
import { getProductPath } from '../../utils/productSlug';
import { getBundlePath } from '../../utils/bundleSlug';
import { HOME_SECTIONS } from '../../config/homeSections';
import { PROMO_SLIDER_CONFIG } from '../../components/PromoSlider';
import { fetchProducts } from '../../api/products';
import { fetchBundles } from '../../api/bundles';
import { tokens } from '../theme';

const LINK_TYPES = [
  { value: 'none', label: 'ללא קישור' },
  { value: 'page', label: 'עמוד באתר' },
  { value: 'section', label: 'חלק בדף הבית' },
  { value: 'external', label: 'קישור חיצוני' }
];

const emptyForm = () => ({
  image: '',
  imageMobile: '',
  altHe: '',
  altEn: '',
  linkType: 'none',
  linkTarget: '',
  openInNewTab: true,
  isActive: true
});

const isSlideActive = (s) => s.isActive !== false && s.is_active !== false;
const linkTypeOf = (s) => s.linkType || s.link_type || 'none';
const linkTargetOf = (s) => s.linkTarget || s.link_target || '';

function linkSummary(slide) {
  const type = linkTypeOf(slide);
  const label = LINK_TYPES.find((t) => t.value === type)?.label || type;
  if (type === 'none') return label;
  if (type === 'section') {
    const section = HOME_SECTIONS.find((s) => s.key === linkTargetOf(slide));
    return `${label}: ${section?.label_he || linkTargetOf(slide) || '—'}`;
  }
  return `${label}: ${linkTargetOf(slide) || '—'}`;
}

const d = PROMO_SLIDER_CONFIG.recommendedSize.desktop;
const m = PROMO_SLIDER_CONFIG.recommendedSize.mobile;

export default function PromoSlidesPage() {
  const notify = useNotify();
  const confirm = useConfirm();
  const { data: slides, setData: setSlides, loading, error, reload } = useResource(async () => {
    const data = await get(`${API_ENDPOINTS.promoSlides}/admin/all`);
    return Array.isArray(data.slides) ? data.slides : [];
  }, []);
  const [products, setProducts] = useState([]);
  const [bundles, setBundles] = useState([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [reordering, setReordering] = useState(false);

  useEffect(() => {
    fetchProducts().then((p) => setProducts(Array.isArray(p) ? p : []));
    fetchBundles().then((b) => setBundles(Array.isArray(b) ? b : []));
  }, []);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setSubmitError('');
    setDialogOpen(true);
  };

  const openEdit = (slide) => {
    setEditing(slide);
    setForm({
      image: slide.image || '',
      imageMobile: slide.imageMobile || slide.image_mobile || '',
      altHe: slide.altHe || slide.alt_he || '',
      altEn: slide.altEn || slide.alt_en || '',
      linkType: linkTypeOf(slide),
      linkTarget: linkTargetOf(slide),
      openInNewTab: slide.openInNewTab != null
        ? !!slide.openInNewTab
        : slide.open_in_new_tab != null ? !!slide.open_in_new_tab : true,
      isActive: isSlideActive(slide)
    });
    setSubmitError('');
    setDialogOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setSubmitError('');
    try {
      const payload = {
        image: form.image,
        imageMobile: form.imageMobile || null,
        altHe: form.altHe,
        altEn: form.altEn,
        linkType: form.linkType,
        linkTarget: form.linkType === 'none' ? null : form.linkTarget,
        openInNewTab: form.linkType === 'external' ? form.openInNewTab : false,
        isActive: form.isActive
      };
      if (editing) await put(`${API_ENDPOINTS.promoSlides}/${editing.id}`, payload);
      else await post(API_ENDPOINTS.promoSlides, payload);
      setDialogOpen(false);
      notify.success(editing ? 'המודעה עודכנה' : 'המודעה נוספה');
      reload({ silent: true });
    } catch (e) {
      setSubmitError(e.message || 'שמירה נכשלה');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (slide) => {
    const ok = await confirm({
      title: 'למחוק את המודעה?',
      message: 'המודעה תוסר מהסליידר בדף הבית.',
      confirmLabel: 'מחיקה',
      danger: true,
      onConfirm: () => del(`${API_ENDPOINTS.promoSlides}/${slide.id}`)
    });
    if (ok) { notify.success('המודעה נמחקה'); reload({ silent: true }); }
  };

  const toggleActive = async (slide) => {
    const next = !isSlideActive(slide);
    setSlides((prev) => prev.map((s) => (s.id === slide.id ? { ...s, isActive: next, is_active: next } : s)));
    try {
      await put(`${API_ENDPOINTS.promoSlides}/${slide.id}`, {
        image: slide.image,
        imageMobile: slide.imageMobile || slide.image_mobile || null,
        altHe: slide.altHe || slide.alt_he || '',
        altEn: slide.altEn || slide.alt_en || '',
        linkType: linkTypeOf(slide),
        linkTarget: linkTargetOf(slide) || null,
        openInNewTab: !!(slide.openInNewTab ?? slide.open_in_new_tab),
        isActive: next,
        sortOrder: slide.sortOrder ?? slide.sort_order ?? 0
      });
      notify.success(next ? 'המודעה מוצגת באתר' : 'המודעה הוסתרה');
      reload({ silent: true });
    } catch (e) {
      notify.error(e.message || 'עדכון נכשל');
      reload({ silent: true });
    }
  };

  const move = async (index, direction) => {
    const next = [...slides];
    const j = index + direction;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j], next[index]];
    setSlides(next);
    setReordering(true);
    try {
      const data = await put(`${API_ENDPOINTS.promoSlides}/admin/reorder`, { ids: next.map((s) => s.id) });
      if (Array.isArray(data.slides)) setSlides(data.slides);
    } catch (e) {
      notify.error(e.message || 'שינוי הסדר נכשל');
      reload({ silent: true });
    } finally {
      setReordering(false);
    }
  };

  const fillPageFromProduct = (productId) => {
    const product = products.find((p) => String(p.id) === String(productId));
    if (product) set({ linkType: 'page', linkTarget: getProductPath(product, products) });
  };

  const fillPageFromBundle = (bundleId) => {
    const bundle = bundles.find((b) => String(b.id) === String(bundleId));
    if (bundle) set({ linkType: 'page', linkTarget: getBundlePath(bundle) });
  };

  const activeCount = slides.filter(isSlideActive).length;

  return (
    <>
      <PageHeader
        title="מודעות"
        description="הסליידר בראש דף הבית. הסדר כאן הוא סדר ההצגה באתר."
        actions={<Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>מודעה חדשה</Button>}
      />

      <ErrorBanner error={error} onRetry={() => reload()} />

      <Panel>
        {loading ? (
          <TableSkeleton rows={3} />
        ) : !slides.length ? (
          <EmptyState
            icon={<ViewCarouselOutlinedIcon />}
            title="אין מודעות עדיין"
            description="הוסיפו מודעה כדי להציג סליידר בראש דף הבית."
            action={<Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>מודעה חדשה</Button>}
          />
        ) : (
          <>
            <Box sx={{ px: 2, py: 1.25, borderBottom: `1px solid ${tokens.border}`, backgroundColor: tokens.surfaceMuted }}>
              <Typography variant="caption">{activeCount} מתוך {slides.length} מוצגות באתר</Typography>
            </Box>
            {slides.map((slide, index) => {
              const active = isSlideActive(slide);
              const thumb = getImageUrl(slide.image);
              const hasMobile = !!(slide.imageMobile || slide.image_mobile);
              return (
                <Box
                  key={slide.id}
                  onClick={() => openEdit(slide)}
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
                  <MoveButtons index={index} count={slides.length} onMove={move} disabled={reordering} />
                  <Box
                    sx={{
                      width: { xs: 96, sm: 168 },
                      aspectRatio: `${d.w} / ${d.h}`,
                      borderRadius: '6px',
                      overflow: 'hidden',
                      flexShrink: 0,
                      border: `1px solid ${tokens.border}`,
                      backgroundColor: tokens.surfaceMuted,
                      opacity: active ? 1 : 0.45
                    }}
                  >
                    {thumb ? <Box component="img" src={thumb} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : null}
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                      {slide.altHe || slide.alt_he || `מודעה ${index + 1}`}
                    </Typography>
                    <Typography variant="caption" noWrap component="div" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <LinkIcon sx={{ fontSize: 14 }} /> {linkSummary(slide)}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 0.75, mt: 0.75, flexWrap: 'wrap' }}>
                      {active ? <StatusPill tone="success">מוצגת</StatusPill> : <StatusPill>מוסתרת</StatusPill>}
                      {hasMobile ? (
                        <Tooltip title="יש תמונה נפרדת למובייל">
                          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', color: tokens.textMuted }}>
                            <PhoneIphoneIcon sx={{ fontSize: 16 }} />
                          </Box>
                        </Tooltip>
                      ) : null}
                    </Box>
                  </Box>
                  <Box onClick={(e) => e.stopPropagation()} sx={{ display: 'flex', alignItems: 'center' }}>
                    <Switch size="small" checked={active} onChange={() => toggleActive(slide)} inputProps={{ 'aria-label': 'הצגה באתר' }} />
                    <RowActions onEdit={() => openEdit(slide)} onDelete={() => remove(slide)} />
                  </Box>
                </Box>
              );
            })}
          </>
        )}
      </Panel>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? 'עריכת מודעה' : 'מודעה חדשה'}
        onSubmit={save}
        saving={saving}
        error={submitError}
        submitDisabled={!form.image}
        submitLabel={editing ? 'שמירה' : 'הוספה'}
        maxWidth="md"
      >
        <FieldRow>
          <ImageUploader
            label="תמונה למחשב"
            required
            folder="promo-slides"
            value={form.image || ''}
            onChange={(url) => set({ image: Array.isArray(url) ? url[0] || '' : url || '' })}
            helperText={`מומלץ כ-${d.w}×${d.h} פיקסלים. התמונה נחתכת להתאמה, לכן מרכז התמונה הוא האזור הבטוח.`}
          />
          <ImageUploader
            label="תמונה למובייל (אופציונלי)"
            folder="promo-slides"
            value={form.imageMobile || ''}
            onChange={(url) => set({ imageMobile: Array.isArray(url) ? url[0] || '' : url || '' })}
            helperText={`מומלץ כ-${m.w}×${m.h}. אם ריק, תוצג תמונת המחשב גם במובייל.`}
          />
        </FieldRow>

        <FieldRow>
          <Field label="טקסט חלופי (עברית)" value={form.altHe} onChange={(e) => set({ altHe: e.target.value })} inputProps={{ maxLength: 200 }} helperText="מתאר את התמונה לקוראי מסך ולמנועי חיפוש" />
          <Field label="טקסט חלופי (אנגלית)" dir="ltr" value={form.altEn} onChange={(e) => set({ altEn: e.target.value })} inputProps={{ maxLength: 200 }} />
        </FieldRow>

        <Box>
          <FieldLabel>לאן המודעה מובילה?</FieldLabel>
          <Segmented
            ariaLabel="סוג קישור"
            size="small"
            value={form.linkType}
            onChange={(v) => set({ linkType: v, linkTarget: v === 'none' ? '' : form.linkTarget })}
            options={LINK_TYPES}
          />
        </Box>

        {form.linkType === 'page' ? (
          <>
            <Field
              label="נתיב בתוך האתר"
              dir="ltr"
              value={form.linkTarget}
              onChange={(e) => set({ linkTarget: e.target.value })}
              placeholder="/product/..."
              helperText='חייב להתחיל ב-"/" (למשל /cart). אפשר גם למלא אוטומטית ממוצר או מבאנדל:'
            />
            <FieldRow>
              <Field select label="מילוי ממוצר" value="" onChange={(e) => fillPageFromProduct(e.target.value)} SelectProps={{ displayEmpty: true }}>
                <MenuItem value="" disabled>בחרו מוצר…</MenuItem>
                {products.map((p) => <MenuItem key={p.id} value={p.id}>{p.name_he || p.name_en || `#${p.id}`}</MenuItem>)}
              </Field>
              <Field select label="מילוי מבאנדל" value="" onChange={(e) => fillPageFromBundle(e.target.value)} SelectProps={{ displayEmpty: true }}>
                <MenuItem value="" disabled>בחרו באנדל…</MenuItem>
                {bundles.map((b) => <MenuItem key={b.id} value={b.id}>{b.nameHe || b.name_he || b.nameEn || b.name_en || `#${b.id}`}</MenuItem>)}
              </Field>
            </FieldRow>
          </>
        ) : null}

        {form.linkType === 'section' ? (
          <Field select label="חלק בדף הבית" value={form.linkTarget} onChange={(e) => set({ linkTarget: e.target.value })}>
            {HOME_SECTIONS.map((s) => <MenuItem key={s.key} value={s.key}>{s.label_he}</MenuItem>)}
          </Field>
        ) : null}

        {form.linkType === 'external' ? (
          <>
            <Field label="כתובת URL" dir="ltr" value={form.linkTarget} onChange={(e) => set({ linkTarget: e.target.value })} placeholder="https://" helperText="רק http או https" />
            <ToggleRow label="פתיחה בלשונית חדשה" checked={form.openInNewTab} onChange={(v) => set({ openInNewTab: v })} />
          </>
        ) : null}

        <ToggleRow label="מוצגת באתר" checked={form.isActive} onChange={(v) => set({ isActive: v })} />
      </FormDialog>
    </>
  );
}
