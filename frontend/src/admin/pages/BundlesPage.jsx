import React, { useMemo, useState } from 'react';
import {
  Box, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, Switch, Tooltip,
  Alert, Checkbox, IconButton, useMediaQuery
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import WidgetsOutlinedIcon from '@mui/icons-material/WidgetsOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import CloseIcon from '@mui/icons-material/Close';
import { API_ENDPOINTS } from '../../config';
import { get, post, put, del } from '../api';
import { useResource } from '../hooks';
import { useNotify, useConfirm } from '../components/feedback';
import {
  PageHeader, Panel, StatusPill, Tag, EmptyState, TableSkeleton, ErrorBanner, RowActions, MoveButtons,
  FormDialog, Field, FieldRow, FieldLabel, ToggleRow, Thumb
} from '../components/ui';
import ImageUploader from '../components/ImageUploader';
import { computeProductPricing, formatShekel } from '../../utils/productPricing';
import { tokens } from '../theme';

const PRICE_ABOVE_CURRENT_WARNING =
  'המחיר גבוה ממחיר הרכישה הנפרדת הנוכחי של המוצרים (בגלל הנחות מוצר)';
const MAX_PRODUCTS = 4;

const emptyForm = () => ({ productIds: [], price: '', image: '', isActive: true, sortOrder: '0' });

const productLabel = (p) => (p ? (p.name_he || p.name_en || `#${p.id}`) : '');

/** Sum of component list (regular) prices — matches API regularPrice. */
function computeOriginalTotal(products, productIds) {
  let agorot = 0;
  for (const id of productIds) {
    const p = products.find((x) => Number(x.id) === Number(id));
    if (!p) continue;
    agorot += Math.round(Number(computeProductPricing(p).regularPrice) * 100);
  }
  return agorot / 100;
}

/** Sum of component effective (discounted) prices — matches API currentComponentsPrice. */
function computeCurrentComponentsTotal(products, productIds) {
  let agorot = 0;
  for (const id of productIds) {
    const p = products.find((x) => Number(x.id) === Number(id));
    if (!p) continue;
    agorot += Math.round(Number(computeProductPricing(p).finalPrice) * 100);
  }
  return agorot / 100;
}

function bundleHasCurrentPriceWarning(bundle) {
  const finalPrice = Number(bundle?.finalPrice ?? bundle?.price);
  const current = Number(bundle?.currentComponentsPrice);
  return Number.isFinite(finalPrice) && Number.isFinite(current) && current > 0 && finalPrice >= current;
}

const isBundleActive = (b) => !!(b.isActive ?? b.is_active);

export default function BundlesPage() {
  const notify = useNotify();
  const confirm = useConfirm();
  const isSmall = useMediaQuery('(max-width:900px)');
  const { data, loading, error, reload } = useResource(async () => {
    const [bundlesData, productsData] = await Promise.all([
      get(`${API_ENDPOINTS.bundles}/admin/all`),
      get(API_ENDPOINTS.products)
    ]);
    return {
      bundles: bundlesData.bundles || [],
      products: Array.isArray(productsData) ? productsData : []
    };
  }, { bundles: [], products: [] });
  const { bundles, products } = data;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [busyId, setBusyId] = useState(null);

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
      productIds: (b.items || []).map((item) => Number(item.product?.id)).filter(Boolean),
      price: String(b.finalPrice ?? b.price ?? ''),
      image: b.image || '',
      isActive: isBundleActive(b),
      sortOrder: String(b.sortOrder ?? b.sort_order ?? 0)
    });
    setSubmitError('');
    setDialogOpen(true);
  };

  const originalTotal = useMemo(() => computeOriginalTotal(products, form.productIds), [products, form.productIds]);
  const currentComponentsTotal = useMemo(() => computeCurrentComponentsTotal(products, form.productIds), [products, form.productIds]);
  const bundlePriceNum = Number(form.price);
  const savingsPercent = Number.isFinite(bundlePriceNum) && bundlePriceNum > 0 && originalTotal > 0 && bundlePriceNum < originalTotal
    ? Math.round(((originalTotal - bundlePriceNum) / originalTotal) * 100)
    : 0;
  const showCurrentPriceWarning = form.productIds.length >= 2
    && Number.isFinite(bundlePriceNum) && bundlePriceNum > 0
    && currentComponentsTotal > 0 && bundlePriceNum >= currentComponentsTotal;

  const previewName = useMemo(() => form.productIds
    .map((id) => productLabel(products.find((x) => Number(x.id) === Number(id))))
    .filter(Boolean)
    .join(' + '), [form.productIds, products]);

  const toggleProduct = (id) => {
    setForm((f) => {
      const has = f.productIds.includes(id);
      if (has) return { ...f, productIds: f.productIds.filter((x) => x !== id) };
      if (f.productIds.length >= MAX_PRODUCTS) return f;
      return { ...f, productIds: [...f.productIds, id] };
    });
  };

  const moveProduct = (index, direction) => {
    const next = [...form.productIds];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    set({ productIds: next });
  };

  const save = async () => {
    setSaving(true);
    setSubmitError('');
    try {
      const payload = {
        productIds: form.productIds.map((id) => Number(id)),
        price: Number(form.price),
        image: form.image || null,
        is_active: form.isActive,
        sort_order: parseInt(form.sortOrder, 10) || 0
      };
      if (editing) await put(`${API_ENDPOINTS.bundles}/${editing.id}`, payload);
      else await post(API_ENDPOINTS.bundles, payload);
      setDialogOpen(false);
      notify.success(editing ? 'הבאנדל עודכן' : 'הבאנדל נוצר');
      reload({ silent: true });
    } catch (e) {
      setSubmitError(e.message || 'שמירה נכשלה');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (bundle) => {
    setBusyId(bundle.id);
    try {
      await put(`${API_ENDPOINTS.bundles}/${bundle.id}`, { is_active: !isBundleActive(bundle) });
      notify.success(isBundleActive(bundle) ? 'הבאנדל הוסתר מהאתר' : 'הבאנדל מוצג באתר');
      await reload({ silent: true });
    } catch (e) {
      notify.error(e.message || 'עדכון נכשל');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (bundle) => {
    const ok = await confirm({
      title: 'למחוק את הבאנדל?',
      message: `"${bundle.name_he || bundle.name_en || `#${bundle.id}`}" יוסר מהאתר לצמיתות.`,
      confirmLabel: 'מחיקה',
      danger: true,
      onConfirm: () => del(`${API_ENDPOINTS.bundles}/${bundle.id}`)
    });
    if (ok) {
      notify.success('הבאנדל נמחק');
      reload({ silent: true });
    }
  };

  const canSave = form.productIds.length >= 2 && Number(form.price) > 0;

  return (
    <>
      <PageHeader
        title="באנדלים"
        description="חבילות של 2–4 מוצרים במחיר מיוחד. השם נוצר אוטומטית מהמוצרים."
        actions={<Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>באנדל חדש</Button>}
      />

      <ErrorBanner error={error} onRetry={() => reload()} />

      <Panel>
        {loading ? (
          <TableSkeleton rows={4} />
        ) : !bundles.length ? (
          <EmptyState
            icon={<WidgetsOutlinedIcon />}
            title="אין באנדלים עדיין"
            description="צרו חבילת מוצרים במחיר משתלם."
            action={<Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>באנדל חדש</Button>}
          />
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>באנדל</TableCell>
                  <TableCell>מחיר</TableCell>
                  {!isSmall ? <TableCell>חיסכון</TableCell> : null}
                  {!isSmall ? <TableCell>מלאי</TableCell> : null}
                  <TableCell>מוצג</TableCell>
                  <TableCell sx={{ width: 96 }} />
                </TableRow>
              </TableHead>
              <TableBody>
                {bundles.map((b) => (
                  <TableRow key={b.id} hover sx={{ cursor: 'pointer' }} onClick={() => openEdit(b)}>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{b.name_he || b.name_en || `(#${b.id})`}</Typography>
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
                        {(b.items || []).map((item) => (
                          <Tag key={`${b.id}-${item.product?.id}`}>{productLabel(item.product)}</Tag>
                        ))}
                      </Box>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatShekel(b.finalPrice ?? b.price)}</Typography>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <Typography variant="caption" sx={{ textDecoration: 'line-through' }}>{formatShekel(b.regularPrice)}</Typography>
                        {bundleHasCurrentPriceWarning(b) ? (
                          <Tooltip title={PRICE_ABOVE_CURRENT_WARNING}>
                            <WarningAmberIcon sx={{ fontSize: 16, color: 'warning.main' }} aria-label={PRICE_ABOVE_CURRENT_WARNING} />
                          </Tooltip>
                        ) : null}
                      </Box>
                    </TableCell>
                    {!isSmall ? <TableCell>{b.hasDiscount ? `${b.savingsPercent ?? 0}%` : '—'}</TableCell> : null}
                    {!isSmall ? (
                      <TableCell>
                        {b.available ? <StatusPill tone="success">זמין</StatusPill> : <StatusPill tone="error">אזל מהמלאי</StatusPill>}
                      </TableCell>
                    ) : null}
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Switch
                        size="small"
                        checked={isBundleActive(b)}
                        disabled={busyId === b.id}
                        onChange={() => toggleActive(b)}
                        inputProps={{ 'aria-label': 'הצגה באתר' }}
                      />
                    </TableCell>
                    <TableCell sx={{ textAlign: 'end !important' }}>
                      <RowActions onEdit={() => openEdit(b)} onDelete={() => remove(b)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Panel>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? 'עריכת באנדל' : 'באנדל חדש'}
        onSubmit={save}
        saving={saving}
        error={submitError}
        submitDisabled={!canSave}
        submitLabel={editing ? 'שמירה' : 'יצירת באנדל'}
        maxWidth="md"
      >
        <Box>
          <FieldLabel hint={`${form.productIds.length}/${MAX_PRODUCTS} נבחרו`}>מוצרים בבאנדל (2–4)</FieldLabel>
          <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            {products.map((p) => {
              const id = Number(p.id);
              const checked = form.productIds.includes(id);
              const disabled = !checked && form.productIds.length >= MAX_PRODUCTS;
              return (
                <Box
                  key={p.id}
                  component="label"
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    p: 0.75,
                    paddingInlineEnd: '10px',
                    border: `1px solid ${checked ? tokens.primary : tokens.border}`,
                    borderRadius: `${tokens.radiusSm}px`,
                    cursor: disabled ? 'not-allowed' : 'pointer',
                    opacity: disabled ? 0.5 : 1,
                    backgroundColor: checked ? 'rgba(24,24,27,0.03)' : tokens.surface,
                    transition: 'border-color 120ms ease'
                  }}
                >
                  <Checkbox checked={checked} disabled={disabled} onChange={() => toggleProduct(id)} sx={{ p: 0.5 }} />
                  <Thumb src={p.homepageimage} size={32} />
                  <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>{productLabel(p)}</Typography>
                  <Typography variant="caption" sx={{ flexShrink: 0 }}>{formatShekel(computeProductPricing(p).finalPrice)}</Typography>
                </Box>
              );
            })}
          </Box>
        </Box>

        {form.productIds.length > 0 ? (
          <Box>
            <FieldLabel>סדר המוצרים בשם הבאנדל</FieldLabel>
            <Box sx={{ border: `1px solid ${tokens.border}`, borderRadius: `${tokens.radiusSm}px`, overflow: 'hidden' }}>
              {form.productIds.map((id, index) => (
                <Box
                  key={id}
                  sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.25, py: 0.5, borderTop: index ? `1px solid ${tokens.border}` : 0 }}
                >
                  <Typography variant="caption" sx={{ width: 16, textAlign: 'center', fontWeight: 600 }}>{index + 1}</Typography>
                  <Typography variant="body2" sx={{ flex: 1 }}>{productLabel(products.find((p) => Number(p.id) === Number(id)))}</Typography>
                  <MoveButtons index={index} count={form.productIds.length} onMove={moveProduct} />
                  <IconButton size="small" aria-label="הסרה מהבאנדל" onClick={() => toggleProduct(id)}>
                    <CloseIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Box>
              ))}
            </Box>
            <Typography variant="caption" sx={{ display: 'block', mt: 0.75 }}>
              שם אוטומטי: <strong>{previewName || '—'}</strong>
            </Typography>
          </Box>
        ) : null}

        <FieldRow>
          <Field
            label="מחיר הבאנדל (₪)"
            required
            type="number"
            value={form.price}
            onChange={(e) => set({ price: e.target.value })}
            inputProps={{ min: 0, step: '0.01' }}
            helperText={form.productIds.length >= 2
              ? `מחיר מקורי: ${formatShekel(originalTotal)}${savingsPercent > 0 ? ` · חיסכון ${savingsPercent}%` : ''}`
              : 'בחרו לפחות שני מוצרים'}
          />
          <Field
            label="סדר תצוגה"
            type="number"
            value={form.sortOrder}
            onChange={(e) => set({ sortOrder: e.target.value })}
            helperText="מספר נמוך מוצג קודם"
          />
        </FieldRow>

        {showCurrentPriceWarning ? <Alert severity="warning">{PRICE_ABOVE_CURRENT_WARNING}</Alert> : null}

        <ImageUploader
          label="תמונת כרטיס (אופציונלי)"
          folder="bundles"
          value={form.image || ''}
          onChange={(url) => set({ image: url || '' })}
          helperText="השאירו ריק כדי לייצר את תמונת הכרטיס אוטומטית מתמונות המוצרים."
        />

        <ToggleRow label="מוצג באתר" checked={form.isActive} onChange={(v) => set({ isActive: v })} />
      </FormDialog>
    </>
  );
}
