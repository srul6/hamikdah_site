import React, { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Box, Button, Typography, MenuItem, IconButton, Tooltip, CircularProgress, Alert, Skeleton
} from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { API_ENDPOINTS, SITE_URL } from '../../config';
import { get, post, put, del } from '../api';
import { useNotify, useConfirm } from '../components/feedback';
import {
  PageHeader, Section, Field, FieldRow, FieldLabel, ToggleRow, Segmented, Panel, ErrorBanner
} from '../components/ui';
import ImageUploader from '../components/ImageUploader';
import PriceDisplay from '../../components/PriceDisplay';
import { computeProductPricing, validateDiscountSettings } from '../../utils/productPricing';
import { slugifyProductName, allocateInitialSlug } from '../../utils/productSlug';
import { adminPath } from '../navigation';
import { PAGE_TYPES } from './ProductsPage';
import { tokens } from '../theme';

const EMPTY_FORM = {
  name_he: '',
  name_en: '',
  description_he: '',
  description_en: '',
  price: '',
  quantity: '',
  homepageimage: '',
  extraimages: '',
  buildingTime: '',
  pieces: '',
  height: '',
  length: '',
  width: '',
  recommendedAge: '',
  children_playing: [],
  desktop_hero_images: [],
  colors: [],
  discount_enabled: false,
  discount_type: 'percentage',
  discount_value: '',
  specialPage: '',
  slug: '',
  includedItems: []
};

function normalizeMediaList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value !== 'string') return [];
  const s = value.trim();
  if (!s) return [];
  if (s.startsWith('[')) {
    try {
      const parsed = JSON.parse(s);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch (_) {
      // fall back to comma-splitting
    }
  }
  return s.split(',').map((x) => x.trim()).filter(Boolean);
}

/** API product → form state (same mapping as the previous admin). */
function formFromProduct(product) {
  return {
    name_he: product.name_he || '',
    name_en: product.name_en || '',
    description_he: product.description_he || '',
    description_en: product.description_en || '',
    price: product.price != null ? product.price.toString() : '',
    quantity: (product.quantity || 0).toString(),
    homepageimage: product.homepageimage || '',
    extraimages: Array.isArray(product.extraimages) ? product.extraimages : (product.extraimages || ''),
    buildingTime: product.buildingTime ? product.buildingTime.toString() : '',
    pieces: product.pieces || '',
    height: product.height || '',
    length: product.length || '',
    width: product.width || '',
    recommendedAge: product.recommendedAge || '',
    // API returns `childrenPlaying` / `desktopHeroImages`; older DB fields were `children_playing` / `desktop_hero_images`
    children_playing: normalizeMediaList(product.childrenPlaying ?? product.children_playing),
    desktop_hero_images: normalizeMediaList(product.desktopHeroImages ?? product.desktop_hero_images),
    colors: product.colors || [],
    discount_enabled: !!product.discount_enabled,
    discount_type: product.discount_type || 'percentage',
    discount_value: product.discount_value ? String(product.discount_value) : '',
    specialPage: product.specialPage || product.special_page || '',
    slug: product.slug || '',
    includedItems: Array.isArray(product.includedItems)
      ? product.includedItems
      : Array.isArray(product.included_items)
        ? product.included_items
        : []
  };
}

/** Form state → API payload (unchanged from the previous admin). */
function payloadFromForm(formData) {
  return {
    name_he: formData.name_he,
    name_en: formData.name_en,
    description_he: formData.description_he,
    description_en: formData.description_en,
    price: parseFloat(formData.price),
    quantity: parseInt(formData.quantity, 10) || 0,
    homepageimage: formData.homepageimage,
    extraimages: Array.isArray(formData.extraimages)
      ? formData.extraimages
      : formData.extraimages.split(',').map((img) => img.trim()).filter((img) => img),
    buildingTime: formData.buildingTime ? parseInt(formData.buildingTime, 10) : null,
    pieces: formData.pieces || null,
    height: formData.height || null,
    length: formData.length || null,
    width: formData.width || null,
    recommendedAge: formData.recommendedAge || null,
    children_playing: Array.isArray(formData.children_playing)
      ? formData.children_playing
      : formData.children_playing
        ? formData.children_playing.split(',').map((s) => s.trim()).filter(Boolean)
        : [],
    desktop_hero_images: Array.isArray(formData.desktop_hero_images)
      ? formData.desktop_hero_images
      : formData.desktop_hero_images
        ? formData.desktop_hero_images.split(',').map((s) => s.trim()).filter(Boolean)
        : [],
    colors: formData.colors || [],
    discount_enabled: !!formData.discount_enabled,
    discount_type: formData.discount_type || null,
    discount_value: formData.discount_value === '' ? null : parseFloat(formData.discount_value),
    specialPage: formData.specialPage || null,
    slug: formData.slug != null ? String(formData.slug).trim() : '',
    ...(formData.specialPage === 'third_temple'
      ? { includedItems: Array.isArray(formData.includedItems) ? formData.includedItems : [] }
      : {})
  };
}

function validateRequired(form) {
  const errors = {};
  if (!form.name_he.trim()) errors.name_he = 'שדה חובה';
  if (!form.name_en.trim()) errors.name_en = 'שדה חובה';
  if (!form.description_he.trim()) errors.description_he = 'שדה חובה';
  if (!form.description_en.trim()) errors.description_en = 'שדה חובה';
  const price = parseFloat(form.price);
  if (form.price === '' || Number.isNaN(price) || price < 0) errors.price = 'הזינו מחיר תקין';
  if (form.quantity === '' || Number.isNaN(parseInt(form.quantity, 10))) errors.quantity = 'הזינו כמות';
  return errors;
}

function ColorSwatches({ values }) {
  if (!values?.length) return null;
  return (
    <Box sx={{ display: 'flex', gap: 0.5 }}>
      {values.map((v, i) => (
        <Box key={`${v}-${i}`} title={v} sx={{ width: 18, height: 18, borderRadius: '50%', backgroundColor: v, border: `1px solid ${tokens.borderStrong}` }} />
      ))}
    </Box>
  );
}

function SubCard({ title, onRemove, removeLabel, children, extra }) {
  return (
    <Box sx={{ border: `1px solid ${tokens.border}`, borderRadius: `${tokens.radiusSm}px`, overflow: 'hidden' }}>
      <Box sx={{ px: 1.75, py: 1.25, display: 'flex', alignItems: 'center', gap: 1.25, backgroundColor: tokens.surfaceMuted, borderBottom: `1px solid ${tokens.border}` }}>
        <Typography variant="subtitle2" sx={{ flex: 1 }}>{title}</Typography>
        {extra}
        <Tooltip title={removeLabel}>
          <IconButton size="small" aria-label={removeLabel} onClick={onRemove} sx={{ '&:hover': { color: 'error.main' } }}>
            <DeleteOutlineIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
      <Box sx={{ p: 1.75, display: 'grid', gap: 2 }}>{children}</Box>
    </Box>
  );
}

export default function ProductEditorPage() {
  const { productId } = useParams();
  const isNew = !productId;
  const navigate = useNavigate();
  const notify = useNotify();
  const confirm = useConfirm();

  const [products, setProducts] = useState([]);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [baseline, setBaseline] = useState(JSON.stringify(EMPTY_FORM));
  /** When true, changing the name no longer auto-fills the slug on create. */
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError('');
      try {
        const list = await get(API_ENDPOINTS.products);
        if (cancelled) return;
        const all = Array.isArray(list) ? list : [];
        setProducts(all);
        if (!isNew) {
          const product = all.find((p) => String(p.id) === String(productId));
          if (!product) {
            setLoadError('המוצר לא נמצא. ייתכן שהוא נמחק.');
          } else {
            const next = formFromProduct(product);
            setEditingProduct(product);
            setForm(next);
            setBaseline(JSON.stringify(next));
          }
        }
      } catch (e) {
        if (!cancelled) setLoadError(e.message || 'טעינת המוצר נכשלה');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isNew, productId]);

  const dirty = JSON.stringify(form) !== baseline;

  // Warn before closing the tab with unsaved changes
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  // Name changes auto-fill the slug for new products until the slug is edited by hand
  const setNameField = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (isNew && !slugTouched) {
        next.slug = allocateInitialSlug({ name_he: next.name_he, name_en: next.name_en }, products);
      }
      return next;
    });
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const updateColor = (index, field, value) => {
    setForm((prev) => ({
      ...prev,
      colors: prev.colors.map((c, i) => (i === index ? { ...c, [field]: value } : c))
    }));
  };

  const addColor = () => {
    setForm((prev) => ({
      ...prev,
      colors: [...prev.colors, { name_he: '', name_en: '', colorValues: [], mainImage: '', extraImages: [] }]
    }));
  };

  const removeColor = async (index) => {
    const color = form.colors[index];
    const ok = await confirm({
      title: 'להסיר את הצבע?',
      message: `הצבע "${color?.name_he || color?.name_en || `צבע ${index + 1}`}" והתמונות שלו יוסרו מהמוצר אחרי השמירה.`,
      confirmLabel: 'הסרה',
      danger: true
    });
    if (ok) setForm((prev) => ({ ...prev, colors: prev.colors.filter((_, i) => i !== index) }));
  };

  const updateIncluded = (index, field, value) => {
    setForm((prev) => ({
      ...prev,
      includedItems: prev.includedItems.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    }));
  };

  const discountError = validateDiscountSettings(form);
  const pricingPreview = computeProductPricing(form);
  const isPercentage = form.discount_type === 'percentage';
  const hasColors = form.colors && form.colors.length > 0;

  const urlSlug = form.slug || slugifyProductName(form.name_he) || '…';
  const liveUrl = editingProduct ? `${SITE_URL}/product/${encodeURIComponent(editingProduct.slug || form.slug)}` : null;

  const leave = async () => {
    if (dirty) {
      const ok = await confirm({
        title: 'לצאת בלי לשמור?',
        message: 'השינויים שלא נשמרו יאבדו.',
        confirmLabel: 'יציאה בלי שמירה',
        danger: true
      });
      if (!ok) return;
    }
    navigate(adminPath('products'));
  };

  const handleSave = async () => {
    const reqErrors = validateRequired(form);
    setErrors(reqErrors);
    setSubmitError('');
    if (Object.keys(reqErrors).length) {
      notify.error('יש שדות חובה שחסרים');
      return;
    }
    if (discountError) {
      setSubmitError(discountError);
      return;
    }
    setSaving(true);
    try {
      const payload = payloadFromForm(form);
      if (editingProduct) {
        await put(`${API_ENDPOINTS.products}/${editingProduct.id}`, payload);
        setBaseline(JSON.stringify(form));
        notify.success('המוצר עודכן');
        get(API_ENDPOINTS.products).then((list) => {
          if (!Array.isArray(list)) return;
          setProducts(list);
          const fresh = list.find((p) => String(p.id) === String(editingProduct.id));
          if (fresh) setEditingProduct(fresh);
        }).catch(() => {});
      } else {
        const created = await post(API_ENDPOINTS.products, payload);
        setBaseline(JSON.stringify(form));
        notify.success('המוצר נוצר');
        if (created && created.id != null) navigate(adminPath(`products/${created.id}`), { replace: true });
        else navigate(adminPath('products'));
      }
    } catch (e) {
      setSubmitError(e.message || 'שמירת המוצר נכשלה');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingProduct) return;
    const ok = await confirm({
      title: `למחוק את "${editingProduct.name_he || editingProduct.name_en}"?`,
      message: 'המוצר יוסר מהאתר לצמיתות. באנדלים ומבצעי מתנה שמשתמשים בו עלולים להפסיק לעבוד.',
      confirmLabel: 'מחיקת מוצר',
      danger: true,
      onConfirm: () => del(`${API_ENDPOINTS.products}/${editingProduct.id}`)
    });
    if (ok) {
      setBaseline(JSON.stringify(form));
      notify.success('המוצר נמחק');
      navigate(adminPath('products'));
    }
  };

  const backLink = (
    <Button
      component={RouterLink}
      to={adminPath('products')}
      onClick={(e) => { e.preventDefault(); leave(); }}
      variant="text"
      size="small"
      startIcon={<ArrowForwardIcon sx={{ fontSize: '16px !important' }} />}
      sx={{ color: tokens.textMuted, px: 0.5 }}
    >
      מוצרים
    </Button>
  );

  if (loading) {
    return (
      <>
        <PageHeader back={backLink} title={isNew ? 'מוצר חדש' : <Skeleton width={220} />} />
        <Box sx={{ display: 'grid', gap: 2 }}>
          {[0, 1].map((i) => <Skeleton key={i} variant="rounded" height={220} />)}
        </Box>
      </>
    );
  }

  if (loadError) {
    return (
      <>
        <PageHeader back={backLink} title="עריכת מוצר" />
        <ErrorBanner error={loadError} />
      </>
    );
  }

  const productTitle = isNew ? 'מוצר חדש' : (form.name_he || form.name_en || `מוצר #${editingProduct?.id}`);

  return (
    <Box component="form" noValidate onSubmit={(e) => { e.preventDefault(); if (!saving) handleSave(); }}>
      <PageHeader
        back={backLink}
        title={productTitle}
        description={isNew ? 'מלאו את פרטי המוצר. אפשר להעלות תמונות כבר עכשיו.' : `מוצר #${editingProduct?.id}`}
        actions={
          <>
            {liveUrl ? (
              <Button component="a" href={liveUrl} target="_blank" rel="noopener noreferrer" variant="outlined" startIcon={<OpenInNewIcon />}>
                צפייה באתר
              </Button>
            ) : null}
            {!isNew ? (
              <Button variant="outlined" onClick={handleDelete} sx={{ '&:hover': { color: 'error.main', borderColor: 'error.main' } }}>
                מחיקה
              </Button>
            ) : null}
          </>
        }
      />

      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 340px' }, alignItems: 'start' }}>
        {/* Main column */}
        <Box sx={{ display: 'grid', gap: 2.5, minWidth: 0 }}>
          <Section title="פרטי המוצר" description="השם והתיאור שהלקוחות רואים, בעברית ובאנגלית.">
            <FieldRow>
              <Field label="שם המוצר (עברית)" required value={form.name_he} onChange={(e) => setNameField('name_he', e.target.value)} error={!!errors.name_he} helperText={errors.name_he} />
              <Field label="שם המוצר (אנגלית)" required dir="ltr" value={form.name_en} onChange={(e) => setNameField('name_en', e.target.value)} error={!!errors.name_en} helperText={errors.name_en} />
            </FieldRow>
            <FieldRow>
              <Field label="תיאור (עברית)" required multiline minRows={4} value={form.description_he} onChange={(e) => setField('description_he', e.target.value)} error={!!errors.description_he} helperText={errors.description_he} />
              <Field label="תיאור (אנגלית)" required dir="ltr" multiline minRows={4} value={form.description_en} onChange={(e) => setField('description_en', e.target.value)} error={!!errors.description_en} helperText={errors.description_en} />
            </FieldRow>
          </Section>

          <Section
            title="תמונות"
            description={hasColors
              ? 'למוצר יש צבעים, ולכן התמונות מגיעות מכל צבע (בחלק "צבעים" למטה).'
              : 'התמונה הראשית מוצגת ברשימת המוצרים; תמונות הגלריה בדף המוצר. גררו קבצים או לחצו להעלאה.'}
          >
            {!hasColors ? (
              <>
                <ImageUploader
                  label="תמונה ראשית"
                  required
                  value={form.homepageimage}
                  onChange={(url) => setField('homepageimage', url)}
                  folder="homepage"
                  productId={editingProduct?.id}
                />
                <ImageUploader
                  label="גלריית תמונות"
                  value={form.extraimages}
                  onChange={(urls) => setField('extraimages', urls)}
                  helperText="אפשר לבחור כמה תמונות יחד."
                  folder="gallery"
                  productId={editingProduct?.id}
                  multiple
                />
              </>
            ) : (
              <Alert severity="info">
                כדי לערוך תמונות ראשיות וגלריה, עברו לצבע הרלוונטי. אם תסירו את כל הצבעים, שדות התמונות יחזרו לכאן.
              </Alert>
            )}
          </Section>

          <Section
            title="צבעים"
            description="אם המוצר מגיע בכמה צבעים, הוסיפו כל צבע עם התמונות שלו. לקוחות יבחרו צבע בדף המוצר."
            actions={<Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={addColor}>הוספת צבע</Button>}
          >
            {!hasColors ? (
              <Typography variant="body2" color="text.secondary">אין צבעים. המוצר מוצג עם התמונות הכלליות.</Typography>
            ) : (
              form.colors.map((color, index) => (
                <SubCard
                  key={index}
                  title={color.name_he || color.name_en || `צבע ${index + 1}`}
                  extra={<ColorSwatches values={color.colorValues} />}
                  onRemove={() => removeColor(index)}
                  removeLabel="הסרת הצבע"
                >
                  <FieldRow cols={3}>
                    <Field label="שם הצבע (עברית)" value={color.name_he || ''} onChange={(e) => updateColor(index, 'name_he', e.target.value)} />
                    <Field label="שם הצבע (אנגלית)" dir="ltr" value={color.name_en || ''} onChange={(e) => updateColor(index, 'name_en', e.target.value)} />
                    <Field
                      label="קודי צבע"
                      dir="ltr"
                      placeholder="#ff0000, #00ff00"
                      value={color.colorValues ? color.colorValues.join(', ') : ''}
                      onChange={(e) => updateColor(index, 'colorValues', e.target.value.split(',').map((c) => c.trim()).filter(Boolean))}
                      helperText="מופרדים בפסיק"
                    />
                  </FieldRow>
                  <ImageUploader
                    label="תמונה ראשית לצבע"
                    value={color.mainImage || ''}
                    onChange={(url) => updateColor(index, 'mainImage', url)}
                    folder="colors"
                    productId={editingProduct?.id}
                    colorName={color.name_en || color.name || ''}
                  />
                  <ImageUploader
                    label="תמונות נוספות לצבע"
                    value={color.extraImages || []}
                    onChange={(urls) => updateColor(index, 'extraImages', urls)}
                    folder="colors"
                    productId={editingProduct?.id}
                    colorName={color.name_en || color.name || ''}
                    multiple
                  />
                </SubCard>
              ))
            )}
          </Section>

          <Section
            title="ילדים משחקים"
            description="תמונות וסרטונים לגלריה האופקית בדף המוצר. השאירו ריק כדי להסתיר את החלק."
          >
            <ImageUploader
              value={form.children_playing}
              onChange={(urls) => setField('children_playing', urls)}
              folder="children"
              productId={editingProduct?.id}
              multiple
              acceptVideos
            />
          </Section>

          {form.specialPage === 'mikdash' ? (
            <Section title="תמונות פתיחה למחשב" description="שתי תמונות לריבועים בחלק העליון של דף המקדש (שמאל וימין).">
              <ImageUploader
                value={form.desktop_hero_images}
                onChange={(urls) => setField('desktop_hero_images', urls)}
                folder="hero"
                productId={editingProduct?.id}
                multiple
              />
            </Section>
          ) : null}

          {form.specialPage === 'third_temple' ? (
            <Section
              title="מה הערכה כוללת?"
              description="פריטים שמוצגים בדף בית המקדש השלישי: תמונה, כותרת ותיאור לכל פריט."
              actions={
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<AddIcon />}
                  onClick={() => setForm((prev) => ({
                    ...prev,
                    includedItems: [...(prev.includedItems || []), { image: '', title_he: '', title_en: '', description_he: '', description_en: '' }]
                  }))}
                >
                  הוספת פריט
                </Button>
              }
            >
              {!(form.includedItems || []).length ? (
                <Typography variant="body2" color="text.secondary">אין פריטים עדיין.</Typography>
              ) : (
                form.includedItems.map((item, index) => (
                  <SubCard
                    key={index}
                    title={item.title_he || `פריט ${index + 1}`}
                    removeLabel="מחיקת הפריט"
                    onRemove={() => setForm((prev) => ({ ...prev, includedItems: prev.includedItems.filter((_, i) => i !== index) }))}
                  >
                    <ImageUploader
                      label="תמונה"
                      folder="included"
                      productId={editingProduct?.id}
                      value={item.image || ''}
                      onChange={(url) => updateIncluded(index, 'image', Array.isArray(url) ? url[0] || '' : url || '')}
                    />
                    <FieldRow>
                      <Field label="כותרת (עברית)" value={item.title_he || ''} onChange={(e) => updateIncluded(index, 'title_he', e.target.value)} />
                      <Field label="כותרת (אנגלית)" dir="ltr" value={item.title_en || ''} onChange={(e) => updateIncluded(index, 'title_en', e.target.value)} />
                      <Field label="תיאור (עברית)" multiline minRows={3} value={item.description_he || ''} onChange={(e) => updateIncluded(index, 'description_he', e.target.value)} />
                      <Field label="תיאור (אנגלית)" dir="ltr" multiline minRows={3} value={item.description_en || ''} onChange={(e) => updateIncluded(index, 'description_en', e.target.value)} />
                    </FieldRow>
                  </SubCard>
                ))
              )}
            </Section>
          ) : null}

          <Section title="מפרט" description="מוצג בדף המוצר. כל השדות אופציונליים.">
            <FieldRow cols={3}>
              <Field label="זמן בנייה (שעות)" type="number" placeholder="2" value={form.buildingTime} onChange={(e) => setField('buildingTime', e.target.value)} inputProps={{ min: 0 }} />
              <Field label="מספר חלקים" placeholder="800+" value={form.pieces} onChange={(e) => setField('pieces', e.target.value)} />
              <Field label="גיל מומלץ" placeholder="10+" value={form.recommendedAge} onChange={(e) => setField('recommendedAge', e.target.value)} />
            </FieldRow>
            <FieldRow cols={3}>
              <Field label="גובה" placeholder="30 ס״מ" value={form.height} onChange={(e) => setField('height', e.target.value)} />
              <Field label="אורך" placeholder="25 ס״מ" value={form.length} onChange={(e) => setField('length', e.target.value)} />
              <Field label="רוחב" placeholder="20 ס״מ" value={form.width} onChange={(e) => setField('width', e.target.value)} />
            </FieldRow>
          </Section>
        </Box>

        {/* Side column */}
        <Box sx={{ display: 'grid', gap: 2.5, position: { lg: 'sticky' }, top: { lg: 24 } }}>
          <Section title="מחיר ומלאי">
            <FieldRow>
              <Field
                label="מחיר (₪)"
                required
                type="number"
                value={form.price}
                onChange={(e) => setField('price', e.target.value)}
                inputProps={{ min: 0, step: 0.01 }}
                error={!!errors.price}
                helperText={errors.price}
              />
              <Field
                label="כמות במלאי"
                required
                type="number"
                value={form.quantity}
                onChange={(e) => setField('quantity', e.target.value)}
                inputProps={{ min: 0, step: 1 }}
                error={!!errors.quantity}
                helperText={errors.quantity}
              />
            </FieldRow>

            <ToggleRow
              label="הנחה על המוצר"
              description={form.discount_enabled ? 'ההנחה פעילה באתר' : 'ההגדרות נשמרות גם כשההנחה כבויה'}
              checked={form.discount_enabled}
              onChange={(v) => setField('discount_enabled', v)}
            />
            {form.discount_enabled ? (
              <>
                <Box>
                  <FieldLabel>סוג הנחה</FieldLabel>
                  <Segmented
                    ariaLabel="סוג הנחה"
                    value={form.discount_type || 'percentage'}
                    onChange={(v) => setField('discount_type', v)}
                    options={[{ value: 'percentage', label: 'אחוזים (%)' }, { value: 'fixed', label: 'סכום קבוע (₪)' }]}
                  />
                </Box>
                <Field
                  label={isPercentage ? 'גובה ההנחה (%)' : 'גובה ההנחה (₪)'}
                  type="number"
                  value={form.discount_value}
                  onChange={(e) => setField('discount_value', e.target.value)}
                  inputProps={{ min: 0, step: isPercentage ? 1 : 0.01, max: isPercentage ? 99.99 : undefined }}
                  error={!!discountError}
                  helperText={discountError || ' '}
                />
              </>
            ) : null}

            <Box sx={{ p: 1.75, borderRadius: `${tokens.radiusSm}px`, backgroundColor: tokens.surfaceMuted, border: `1px dashed ${tokens.border}` }}>
              <Typography variant="caption">הלקוח משלם</Typography>
              <Typography component="div" sx={{ fontSize: '1.25rem', fontWeight: 650 }}>
                <PriceDisplay pricing={pricingPreview} />
              </Typography>
              {pricingPreview.hasDiscount ? (
                <Typography variant="caption">חיסכון של ₪{pricingPreview.discountAmount.toFixed(2)}</Typography>
              ) : null}
            </Box>
          </Section>

          <Section title="דף המוצר">
            <Field
              select
              label="תבנית דף"
              value={form.specialPage || ''}
              onChange={(e) => setField('specialPage', e.target.value)}
              helperText="קובעת איזה עיצוב דף יוצג למוצר."
            >
              {Object.entries(PAGE_TYPES).map(([value, label]) => (
                <MenuItem key={value || 'regular'} value={value}>{label}</MenuItem>
              ))}
            </Field>
            <Box>
              <Field
                label="כתובת הדף (slug)"
                value={form.slug || ''}
                onChange={(e) => { setSlugTouched(true); setField('slug', e.target.value); }}
                helperText="ריק = נגזר משם המוצר. שינוי כתובת של מוצר קיים שובר קישורים ישנים שכבר הופצו."
              />
              <Typography
                variant="caption"
                component="div"
                dir="ltr"
                sx={{ mt: 1, p: 1, borderRadius: '6px', backgroundColor: tokens.surfaceMuted, color: tokens.textMuted, wordBreak: 'break-all', textAlign: 'start' }}
              >
                {SITE_URL}/product/{urlSlug}
              </Typography>
            </Box>
          </Section>
        </Box>
      </Box>

      {/* Sticky save bar */}
      <Panel
        sx={{
          position: 'sticky',
          bottom: { xs: 8, sm: 16 },
          mt: 3,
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
        <Typography variant="body2" sx={{ flex: 1, minWidth: 160, color: dirty ? 'warning.dark' : 'text.secondary', fontWeight: dirty ? 600 : 400 }}>
          {submitError ? (
            <Box component="span" sx={{ color: 'error.main' }}>{submitError}</Box>
          ) : dirty ? 'יש שינויים שלא נשמרו' : isNew ? 'מוצר חדש, עוד לא נשמר' : 'כל השינויים נשמרו'}
        </Typography>
        <Button variant="outlined" onClick={leave} disabled={saving}>ביטול</Button>
        <Button
          type="submit"
          variant="contained"
          disabled={saving || (!isNew && !dirty)}
          startIcon={saving ? <CircularProgress size={14} color="inherit" /> : null}
        >
          {saving ? 'שומר…' : isNew ? 'יצירת מוצר' : 'שמירת שינויים'}
        </Button>
      </Panel>
    </Box>
  );
}
