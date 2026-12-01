import React, { useState } from 'react';
import {
  Box, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, MenuItem, Checkbox
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import CardGiftcardOutlinedIcon from '@mui/icons-material/CardGiftcardOutlined';
import { API_ENDPOINTS } from '../../config';
import { get, post, put, del } from '../api';
import { useResource } from '../hooks';
import { useNotify, useConfirm } from '../components/feedback';
import {
  PageHeader, Section, StatusPill, Tag, Thumb, EmptyState, TableSkeleton, ErrorBanner, RowActions,
  FormDialog, Field, FieldRow, FieldLabel, ToggleRow
} from '../components/ui';
import ImageUploader from '../components/ImageUploader';
import { tokens } from '../theme';

const emptyBook = () => ({ title: '', imageUrls: [], active: true });
const formatDay = (d) => (d ? new Date(String(d).slice(0, 10)).toLocaleDateString('he-IL') : null);

export default function GiftsPage() {
  const notify = useNotify();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useResource(async () => {
    const [booksData, promosData, productsData] = await Promise.all([
      get(`${API_ENDPOINTS.gifts}/admin/books`),
      get(`${API_ENDPOINTS.gifts}/admin/promotions`),
      get(API_ENDPOINTS.products)
    ]);
    return {
      books: booksData.books || [],
      promotions: promosData.promotions || [],
      products: Array.isArray(productsData) ? productsData : []
    };
  }, { books: [], promotions: [], products: [] });
  const { books, promotions, products } = data;

  const [bookDialog, setBookDialog] = useState(false);
  const [editingBook, setEditingBook] = useState(null);
  const [bookForm, setBookForm] = useState(emptyBook);
  const [promoDialog, setPromoDialog] = useState(false);
  const [editingPromo, setEditingPromo] = useState(null);
  const [promoForm, setPromoForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const productName = (id) => {
    const p = products.find((x) => String(x.id) === String(id));
    return p ? (p.name_he || p.name_en || `#${id}`) : `#${id}`;
  };

  /* Books */
  const openBook = (b) => {
    setEditingBook(b || null);
    setBookForm(b ? { title: b.title, imageUrls: b.imageUrls || b.image_urls || [], active: !!b.active } : emptyBook());
    setSubmitError('');
    setBookDialog(true);
  };

  const saveBook = async () => {
    setSaving(true);
    setSubmitError('');
    try {
      if (editingBook) await put(`${API_ENDPOINTS.gifts}/admin/books/${editingBook.id}`, bookForm);
      else await post(`${API_ENDPOINTS.gifts}/admin/books`, bookForm);
      setBookDialog(false);
      notify.success(editingBook ? 'הספר עודכן' : 'הספר נוסף');
      reload({ silent: true });
    } catch (e) {
      setSubmitError(e.message || 'השמירה נכשלה');
    } finally {
      setSaving(false);
    }
  };

  const removeBook = async (b) => {
    const ok = await confirm({
      title: `למחוק את "${b.title}"?`,
      message: 'הספר יוסר גם ממבצעי המתנה שמשתמשים בו.',
      confirmLabel: 'מחיקה',
      danger: true,
      onConfirm: () => del(`${API_ENDPOINTS.gifts}/admin/books/${b.id}`)
    });
    if (ok) { notify.success('הספר נמחק'); reload({ silent: true }); }
  };

  /* Promotions */
  const openPromo = (p) => {
    setEditingPromo(p || null);
    setPromoForm(p ? {
      productId: String(p.productId),
      giftsPerUnit: String(p.giftsPerUnit),
      bookIds: p.bookIds || (p.books || []).map((b) => b.id),
      active: !!p.active,
      startDate: p.startDate ? String(p.startDate).slice(0, 10) : '',
      endDate: p.endDate ? String(p.endDate).slice(0, 10) : ''
    } : {
      productId: products[0]?.id ? String(products[0].id) : '',
      giftsPerUnit: '1',
      bookIds: [],
      active: true,
      startDate: '',
      endDate: ''
    });
    setSubmitError('');
    setPromoDialog(true);
  };

  const savePromo = async () => {
    setSaving(true);
    setSubmitError('');
    try {
      const payload = {
        productId: parseInt(promoForm.productId, 10),
        giftsPerUnit: parseInt(promoForm.giftsPerUnit, 10) || 1,
        bookIds: promoForm.bookIds,
        active: promoForm.active,
        startDate: promoForm.startDate || null,
        endDate: promoForm.endDate || null
      };
      if (editingPromo) await put(`${API_ENDPOINTS.gifts}/admin/promotions/${editingPromo.id}`, payload);
      else await post(`${API_ENDPOINTS.gifts}/admin/promotions`, payload);
      setPromoDialog(false);
      notify.success(editingPromo ? 'המבצע עודכן' : 'המבצע נוצר');
      reload({ silent: true });
    } catch (e) {
      setSubmitError(e.message || 'השמירה נכשלה');
    } finally {
      setSaving(false);
    }
  };

  const removePromo = async (p) => {
    const ok = await confirm({
      title: 'למחוק את מבצע המתנה?',
      message: `לקוחות שיקנו את "${productName(p.productId)}" לא יקבלו יותר מתנה.`,
      confirmLabel: 'מחיקה',
      danger: true,
      onConfirm: () => del(`${API_ENDPOINTS.gifts}/admin/promotions/${p.id}`)
    });
    if (ok) { notify.success('המבצע נמחק'); reload({ silent: true }); }
  };

  const toggleBookId = (id) => setPromoForm((f) => ({
    ...f,
    bookIds: f.bookIds.map(Number).includes(Number(id))
      ? f.bookIds.filter((x) => Number(x) !== Number(id))
      : [...f.bookIds, Number(id)]
  }));

  const promoDates = (p) => {
    const s = formatDay(p.startDate);
    const e = formatDay(p.endDate);
    if (!s && !e) return 'ללא הגבלת זמן';
    return `${s || '…'} – ${e || '…'}`;
  };

  return (
    <>
      <PageHeader
        title="מתנות"
        description="ספרים שלקוחות מקבלים במתנה בקניית מוצרים מסוימים. קודם מוסיפים ספרים, ואז יוצרים מבצע שמחבר מוצר לספרים."
      />

      <ErrorBanner error={error} onRetry={() => reload()} />

      <Box sx={{ display: 'grid', gap: 2.5 }}>
        <Section
          title="מבצעי מתנה"
          description="איזה מוצר מזכה במתנה, כמה מתנות לכל יחידה, ומאילו ספרים הלקוח בוחר."
          actions={<Button size="small" variant="contained" startIcon={<AddIcon />} onClick={() => openPromo(null)} disabled={!products.length}>מבצע חדש</Button>}
          contentSx={{ p: 0 }}
        >
          {loading ? <TableSkeleton rows={2} /> : !promotions.length ? (
            <EmptyState icon={<CardGiftcardOutlinedIcon />} title="אין מבצעי מתנה" description="צרו מבצע כדי שלקוחות יקבלו ספר במתנה." sx={{ py: 5 }} />
          ) : (
            <TableContainer sx={{ borderTop: `1px solid ${tokens.border}`, borderRadius: 0 }}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>מוצר</TableCell>
                    <TableCell>מתנות ליחידה</TableCell>
                    <TableCell>ספרים</TableCell>
                    <TableCell>תקופה</TableCell>
                    <TableCell>סטטוס</TableCell>
                    <TableCell sx={{ width: 96 }} />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {promotions.map((p) => (
                    <TableRow key={p.id} hover sx={{ cursor: 'pointer' }} onClick={() => openPromo(p)}>
                      <TableCell sx={{ fontWeight: 600 }}>{productName(p.productId)}</TableCell>
                      <TableCell>{p.giftsPerUnit}</TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                          {(p.books || []).length ? p.books.map((b) => <Tag key={b.id}>{b.title}</Tag>) : '—'}
                        </Box>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{promoDates(p)}</TableCell>
                      <TableCell>{p.active ? <StatusPill tone="success">פעיל</StatusPill> : <StatusPill>כבוי</StatusPill>}</TableCell>
                      <TableCell sx={{ textAlign: 'end !important' }}>
                        <RowActions onEdit={() => openPromo(p)} onDelete={() => removePromo(p)} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Section>

        <Section
          title="ספרי מתנה"
          description="הספרים שאפשר לבחור מהם במבצעים."
          actions={<Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => openBook(null)}>ספר חדש</Button>}
          contentSx={{ p: 0 }}
        >
          {loading ? <TableSkeleton rows={3} /> : !books.length ? (
            <EmptyState icon={<MenuBookOutlinedIcon />} title="אין ספרים עדיין" description="הוסיפו ספר כדי להשתמש בו במבצע." sx={{ py: 5 }} />
          ) : (
            <TableContainer sx={{ borderTop: `1px solid ${tokens.border}`, borderRadius: 0 }}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>ספר</TableCell>
                    <TableCell>סטטוס</TableCell>
                    <TableCell sx={{ width: 96 }} />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {books.map((b) => {
                    const imgs = b.imageUrls || b.image_urls || [];
                    return (
                      <TableRow key={b.id} hover sx={{ cursor: 'pointer' }} onClick={() => openBook(b)}>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                            <Thumb src={imgs[0]} size={40} ratio={0.75} />
                            <Box>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>{b.title}</Typography>
                              <Typography variant="caption">{imgs.length} תמונות</Typography>
                            </Box>
                          </Box>
                        </TableCell>
                        <TableCell>{b.active ? <StatusPill tone="success">פעיל</StatusPill> : <StatusPill>כבוי</StatusPill>}</TableCell>
                        <TableCell sx={{ textAlign: 'end !important' }}>
                          <RowActions onEdit={() => openBook(b)} onDelete={() => removeBook(b)} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Section>
      </Box>

      <FormDialog
        open={bookDialog}
        onClose={() => setBookDialog(false)}
        title={editingBook ? 'עריכת ספר' : 'ספר חדש'}
        onSubmit={saveBook}
        saving={saving}
        error={submitError}
        submitDisabled={!bookForm.title.trim()}
      >
        <Field label="שם הספר" required value={bookForm.title} onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })} />
        <ImageUploader
          label="תמונות"
          multiple
          folder="gifts"
          value={bookForm.imageUrls}
          onChange={(imgs) => setBookForm((f) => ({ ...f, imageUrls: Array.isArray(imgs) ? imgs : [] }))}
        />
        <ToggleRow label="ספר פעיל" description="ספר כבוי לא מוצג ללקוחות." checked={bookForm.active} onChange={(v) => setBookForm({ ...bookForm, active: v })} />
      </FormDialog>

      {promoForm ? (
        <FormDialog
          open={promoDialog}
          onClose={() => setPromoDialog(false)}
          title={editingPromo ? 'עריכת מבצע מתנה' : 'מבצע מתנה חדש'}
          onSubmit={savePromo}
          saving={saving}
          error={submitError}
          submitDisabled={!promoForm.productId}
        >
          <FieldRow>
            <Field select label="מוצר מזכה" required value={promoForm.productId} onChange={(e) => setPromoForm({ ...promoForm, productId: e.target.value })}>
              {products.map((p) => (
                <MenuItem key={p.id} value={String(p.id)}>{p.name_he || p.name_en || p.id}</MenuItem>
              ))}
            </Field>
            <Field
              label="מתנות לכל יחידה"
              type="number"
              inputProps={{ min: 1, step: 1 }}
              value={promoForm.giftsPerUnit}
              onChange={(e) => setPromoForm({ ...promoForm, giftsPerUnit: e.target.value })}
            />
          </FieldRow>

          <Box>
            <FieldLabel hint={`${promoForm.bookIds.length} נבחרו`}>ספרים לבחירה</FieldLabel>
            {!books.length ? (
              <Typography variant="body2" color="text.secondary">אין ספרים. הוסיפו ספר קודם.</Typography>
            ) : (
              <Box sx={{ display: 'grid', gap: 0.75, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                {books.map((b) => {
                  const checked = promoForm.bookIds.map(Number).includes(Number(b.id));
                  return (
                    <Box
                      key={b.id}
                      component="label"
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        p: 0.5,
                        paddingInlineEnd: '8px',
                        border: `1px solid ${checked ? tokens.primary : tokens.border}`,
                        borderRadius: `${tokens.radiusSm}px`,
                        cursor: 'pointer'
                      }}
                    >
                      <Checkbox checked={checked} onChange={() => toggleBookId(b.id)} sx={{ p: 0.5 }} />
                      <Typography variant="body2" noWrap sx={{ flex: 1 }}>{b.title}</Typography>
                      {!b.active ? <StatusPill>כבוי</StatusPill> : null}
                    </Box>
                  );
                })}
              </Box>
            )}
          </Box>

          <FieldRow>
            <Field label="תאריך התחלה" type="date" value={promoForm.startDate} onChange={(e) => setPromoForm({ ...promoForm, startDate: e.target.value })} helperText="ריק = מיד" />
            <Field label="תאריך סיום" type="date" value={promoForm.endDate} onChange={(e) => setPromoForm({ ...promoForm, endDate: e.target.value })} helperText="ריק = ללא סיום" />
          </FieldRow>

          <ToggleRow label="מבצע פעיל" checked={promoForm.active} onChange={(v) => setPromoForm({ ...promoForm, active: v })} />
        </FormDialog>
      ) : null}
    </>
  );
}
