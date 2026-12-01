import React, { useMemo, useState } from 'react';
import {
  Box, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, Switch, Tooltip,
  LinearProgress, useMediaQuery
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined';
import { API_ENDPOINTS } from '../../config';
import { get, post, put, del } from '../api';
import { useResource, matchesQuery } from '../hooks';
import { useNotify, useConfirm } from '../components/feedback';
import {
  PageHeader, Panel, Toolbar, SearchInput, StatusPill, EmptyState, TableSkeleton, ErrorBanner, RowActions,
  FormDialog, Field, FieldRow, FieldLabel, Segmented, ToggleRow
} from '../components/ui';
import { tokens } from '../theme';

function emptyFormState() {
  const today = new Date().toISOString().split('T')[0];
  const inOneYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  return {
    code: '',
    discount: '',
    type: 'percentage',
    minAmount: '0',
    maxDiscount: '',
    validFrom: today,
    validUntil: inOneYear,
    maxUsage: '100',
    isActive: true
  };
}

function validateCouponForm(form) {
  const errors = {};
  const code = String(form.code || '').trim().toUpperCase();
  if (!code) errors.code = 'יש להזין קוד';
  else if (code.length > 64) errors.code = 'הקוד ארוך מדי';

  const discount = parseFloat(form.discount);
  if (Number.isNaN(discount) || discount <= 0) errors.discount = 'הזינו הנחה גדולה מ-0';
  else if (form.type === 'percentage' && discount > 100) errors.discount = 'אחוז ההנחה לא יכול לעבור 100';

  const minAmount = parseFloat(form.minAmount);
  if (Number.isNaN(minAmount) || minAmount < 0) errors.minAmount = 'סכום מינימום חייב להיות 0 או יותר';

  const maxDiscount = form.maxDiscount === '' || form.maxDiscount === null ? null : parseFloat(form.maxDiscount);
  if (maxDiscount !== null && (Number.isNaN(maxDiscount) || maxDiscount < 0)) {
    errors.maxDiscount = 'הזינו תקרה תקינה או השאירו ריק';
  }

  if (!form.validFrom) errors.validFrom = 'יש לבחור תאריך התחלה';
  if (!form.validUntil) errors.validUntil = 'יש לבחור תאריך סיום';
  if (form.validFrom && form.validUntil && form.validFrom > form.validUntil) {
    errors.validUntil = 'תאריך הסיום חייב להיות אחרי תאריך ההתחלה';
  }

  const maxUsage = parseInt(form.maxUsage, 10);
  if (Number.isNaN(maxUsage) || maxUsage < 1) errors.maxUsage = 'לפחות שימוש אחד';

  return { errors, code, discount, minAmount, maxDiscount, maxUsage };
}

function couponStatus(c) {
  const today = new Date().toISOString().split('T')[0];
  if (!c.isActive) return { tone: 'neutral', label: 'כבוי' };
  if (c.validUntil && c.validUntil < today) return { tone: 'error', label: 'פג תוקף' };
  if (c.validFrom && c.validFrom > today) return { tone: 'info', label: 'מתוזמן' };
  if (c.maxUsage != null && (c.usageCount ?? 0) >= c.maxUsage) return { tone: 'warning', label: 'נוצל במלואו' };
  return { tone: 'success', label: 'פעיל' };
}

const formatDiscount = (row) => (row.type === 'percentage'
  ? `${row.discount}%`
  : `₪${Number(row.discount).toFixed(2)}`);

const formatDay = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('he-IL') : '—');

export default function CouponsPage() {
  const notify = useNotify();
  const confirm = useConfirm();
  const isSmall = useMediaQuery('(max-width:900px)');
  const { data: coupons, setData: setCoupons, loading, error, reload } = useResource(async () => {
    const data = await get(API_ENDPOINTS.coupons);
    if (!Array.isArray(data.coupons)) throw new Error('תשובה לא תקינה מהשרת');
    return data.coupons;
  }, []);
  const [query, setQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyFormState);
  const [formErrors, setFormErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toggleBusyId, setToggleBusyId] = useState(null);

  const filtered = useMemo(() => coupons.filter((c) => matchesQuery(query, c.code)), [coupons, query]);

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    const keys = Object.keys(patch);
    if (keys.some((k) => formErrors[k])) setFormErrors((e) => { const n = { ...e }; keys.forEach((k) => delete n[k]); return n; });
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyFormState());
    setFormErrors({});
    setSubmitError('');
    setDialogOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      code: row.code || '',
      discount: String(row.discount ?? ''),
      type: row.type === 'fixed' ? 'fixed' : 'percentage',
      minAmount: String(row.minAmount ?? 0),
      maxDiscount: row.maxDiscount != null ? String(row.maxDiscount) : '',
      validFrom: row.validFrom || '',
      validUntil: row.validUntil || '',
      maxUsage: String(row.maxUsage ?? 100),
      isActive: !!row.isActive
    });
    setFormErrors({});
    setSubmitError('');
    setDialogOpen(true);
  };

  const save = async () => {
    const { errors, code, discount, minAmount, maxDiscount, maxUsage } = validateCouponForm(form);
    setFormErrors(errors);
    if (Object.keys(errors).length) return;

    setSaving(true);
    setSubmitError('');
    try {
      const maxDiscResolved = maxDiscount != null
        ? maxDiscount
        : form.type === 'percentage'
          ? 1_000_000
          : discount;
      const payload = {
        code,
        discount,
        type: form.type,
        minAmount,
        maxDiscount: maxDiscResolved,
        validFrom: form.validFrom,
        validUntil: form.validUntil,
        maxUsage,
        isActive: !!form.isActive
      };
      if (editing) await put(`${API_ENDPOINTS.coupons}/${editing.id}`, payload);
      else await post(API_ENDPOINTS.coupons, payload);
      setDialogOpen(false);
      notify.success(editing ? `הקופון ${code} עודכן` : `הקופון ${code} נוצר`);
      reload({ silent: true });
    } catch (e) {
      setSubmitError(e.message || 'השמירה נכשלה');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (row) => {
    setToggleBusyId(row.id);
    try {
      await put(`${API_ENDPOINTS.coupons}/${row.id}`, { isActive: !row.isActive });
      setCoupons((prev) => prev.map((c) => (c.id === row.id ? { ...c, isActive: !row.isActive } : c)));
      notify.success(row.isActive ? `הקופון ${row.code} כובה` : `הקופון ${row.code} הופעל`);
    } catch (e) {
      notify.error(e.message || 'עדכון הקופון נכשל');
    } finally {
      setToggleBusyId(null);
    }
  };

  const remove = async (row) => {
    const ok = await confirm({
      title: `למחוק את הקופון ${row.code}?`,
      message: 'הקופון יימחק לצמיתות ולקוחות לא יוכלו להשתמש בו. אפשר במקום זאת לכבות אותו.',
      confirmLabel: 'מחיקה',
      danger: true,
      onConfirm: () => del(`${API_ENDPOINTS.coupons}/${row.id}`)
    });
    if (ok) {
      setCoupons((prev) => prev.filter((c) => c.id !== row.id));
      notify.success('הקופון נמחק');
    }
  };

  const isPct = form.type === 'percentage';

  return (
    <>
      <PageHeader
        title="קופונים"
        description="קודי הנחה שלקוחות מזינים בעגלה."
        actions={<Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>קופון חדש</Button>}
      />

      <ErrorBanner error={error} onRetry={() => reload()} />

      {coupons.length > 5 ? (
        <Toolbar>
          <Box />
          <SearchInput value={query} onChange={setQuery} placeholder="חיפוש לפי קוד" />
        </Toolbar>
      ) : null}

      <Panel>
        {loading ? (
          <TableSkeleton rows={5} />
        ) : !filtered.length ? (
          <EmptyState
            icon={<LocalOfferOutlinedIcon />}
            title={coupons.length ? 'לא נמצאו קופונים' : 'אין קופונים עדיין'}
            description={coupons.length ? 'נסו קוד אחר.' : 'צרו קוד הנחה ושתפו אותו עם לקוחות.'}
            action={!coupons.length ? <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>קופון חדש</Button> : null}
          />
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>קוד</TableCell>
                  <TableCell>הנחה</TableCell>
                  <TableCell>סטטוס</TableCell>
                  {!isSmall ? <TableCell>בתוקף עד</TableCell> : null}
                  {!isSmall ? <TableCell>שימושים</TableCell> : null}
                  <TableCell>פעיל</TableCell>
                  <TableCell sx={{ width: 96 }} />
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((row) => {
                  const status = couponStatus(row);
                  const used = row.usageCount ?? 0;
                  const pct = row.maxUsage ? Math.min(100, (used / row.maxUsage) * 100) : 0;
                  return (
                    <TableRow key={row.id} hover sx={{ cursor: 'pointer' }} onClick={() => openEdit(row)}>
                      <TableCell>
                        <Typography variant="body2" dir="ltr" sx={{ fontWeight: 600, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', textAlign: 'end' }}>
                          {row.code}
                        </Typography>
                        {Number(row.minAmount) > 0 ? (
                          <Typography variant="caption">מינימום ₪{Number(row.minAmount).toFixed(0)}</Typography>
                        ) : null}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>{formatDiscount(row)}</TableCell>
                      <TableCell><StatusPill tone={status.tone}>{status.label}</StatusPill></TableCell>
                      {!isSmall ? <TableCell>{formatDay(row.validUntil)}</TableCell> : null}
                      {!isSmall ? (
                        <TableCell sx={{ minWidth: 120 }}>
                          <Typography variant="body2">{used} / {row.maxUsage ?? '—'}</Typography>
                          <LinearProgress
                            variant="determinate"
                            value={pct}
                            sx={{ mt: 0.5, height: 4, borderRadius: 2, backgroundColor: '#ececef', '& .MuiLinearProgress-bar': { backgroundColor: pct >= 100 ? '#d97706' : tokens.primary } }}
                          />
                        </TableCell>
                      ) : null}
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Tooltip title={row.isActive ? 'כיבוי' : 'הפעלה'}>
                          <Switch
                            size="small"
                            checked={!!row.isActive}
                            disabled={toggleBusyId === row.id}
                            onChange={() => toggleActive(row)}
                            inputProps={{ 'aria-label': `הפעלת הקופון ${row.code}` }}
                          />
                        </Tooltip>
                      </TableCell>
                      <TableCell sx={{ textAlign: 'end !important' }}>
                        <RowActions onEdit={() => openEdit(row)} onDelete={() => remove(row)} />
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
        title={editing ? `עריכת קופון ${editing.code}` : 'קופון חדש'}
        onSubmit={save}
        saving={saving}
        error={submitError}
        submitLabel={editing ? 'שמירה' : 'יצירת קופון'}
      >
        <Field
          label="קוד הקופון"
          required
          dir="ltr"
          value={form.code}
          disabled={!!editing}
          onChange={(e) => set({ code: e.target.value.toUpperCase() })}
          error={!!formErrors.code}
          helperText={formErrors.code || (editing ? 'אי אפשר לשנות קוד של קופון קיים' : 'נשמר באותיות גדולות, למשל SUMMER10')}
          inputProps={{ maxLength: 64, style: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', textAlign: 'left' } }}
        />

        <Box>
          <FieldLabel>סוג ההנחה</FieldLabel>
          <Segmented
            ariaLabel="סוג ההנחה"
            value={form.type}
            onChange={(v) => set({ type: v })}
            options={[{ value: 'percentage', label: 'אחוזים (%)' }, { value: 'fixed', label: 'סכום קבוע (₪)' }]}
          />
        </Box>

        <FieldRow>
          <Field
            label={isPct ? 'גובה ההנחה (%)' : 'גובה ההנחה (₪)'}
            required
            type="number"
            inputProps={{ min: 0, step: isPct ? 1 : 0.01 }}
            value={form.discount}
            onChange={(e) => set({ discount: e.target.value })}
            error={!!formErrors.discount}
            helperText={formErrors.discount}
          />
          <Field
            label="תקרת הנחה (₪)"
            type="number"
            inputProps={{ min: 0, step: 0.01 }}
            value={form.maxDiscount}
            onChange={(e) => set({ maxDiscount: e.target.value })}
            error={!!formErrors.maxDiscount}
            helperText={formErrors.maxDiscount || 'ריק = ללא תקרה (באחוזים) או גובה ההנחה (בסכום קבוע)'}
          />
        </FieldRow>

        <FieldRow>
          <Field
            label="סכום הזמנה מינימלי (₪)"
            type="number"
            inputProps={{ min: 0, step: 0.01 }}
            value={form.minAmount}
            onChange={(e) => set({ minAmount: e.target.value })}
            error={!!formErrors.minAmount}
            helperText={formErrors.minAmount || '0 = ללא מינימום'}
          />
          <Field
            label="מספר שימושים מרבי"
            type="number"
            inputProps={{ min: 1, step: 1 }}
            value={form.maxUsage}
            onChange={(e) => set({ maxUsage: e.target.value })}
            error={!!formErrors.maxUsage}
            helperText={formErrors.maxUsage}
          />
        </FieldRow>

        <FieldRow>
          <Field
            label="בתוקף מ-"
            type="date"
            value={form.validFrom}
            onChange={(e) => set({ validFrom: e.target.value })}
            error={!!formErrors.validFrom}
            helperText={formErrors.validFrom}
          />
          <Field
            label="בתוקף עד"
            type="date"
            value={form.validUntil}
            onChange={(e) => set({ validUntil: e.target.value })}
            error={!!formErrors.validUntil}
            helperText={formErrors.validUntil}
          />
        </FieldRow>

        <ToggleRow
          label="הקופון פעיל"
          description="כשכבוי, הקופון לא יתקבל בעגלה."
          checked={form.isActive}
          onChange={(v) => set({ isActive: v })}
        />
      </FormDialog>
    </>
  );
}
