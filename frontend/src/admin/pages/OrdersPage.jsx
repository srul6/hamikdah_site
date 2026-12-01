import React, { useMemo, useState } from 'react';
import {
  Box, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TablePagination, Typography, Drawer, IconButton, Tooltip, useMediaQuery, Checkbox
} from '@mui/material';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import CloseIcon from '@mui/icons-material/Close';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import WidgetsOutlinedIcon from '@mui/icons-material/WidgetsOutlined';
import { API_ENDPOINTS } from '../../config';
import { get, patch, del } from '../api';
import { useResource, matchesQuery } from '../hooks';
import { useNotify, useConfirm } from '../components/feedback';
import {
  PageHeader, Panel, Toolbar, Segmented, SearchInput, StatusPill, EmptyState,
  TableSkeleton, ErrorBanner, DetailList
} from '../components/ui';
import {
  orderDate, formatDate, formatTime, formatMoney, formatAddress, groupOrderItems,
  countOrderLines, summarizeItems, exportCompletedOrdersToExcel, plural
} from '../orderUtils';
import { tokens } from '../theme';

const FILTERS = [
  { value: 'pending', label: 'ממתינות למשלוח' },
  { value: 'shipped', label: 'נשלחו' },
  { value: 'all', label: 'הכל' }
];

function CopyButton({ value, label }) {
  const notify = useNotify();
  if (!value) return null;
  return (
    <Tooltip title={`העתקת ${label}`}>
      <IconButton
        size="small"
        aria-label={`העתקת ${label}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(String(value));
            notify.success(`${label} הועתק`);
          } catch (_) {
            notify.error('ההעתקה נכשלה');
          }
        }}
        sx={{ p: 0.5 }}
      >
        <ContentCopyIcon sx={{ fontSize: 15 }} />
      </IconButton>
    </Tooltip>
  );
}

function ShippingPill({ shipped }) {
  return shipped
    ? <StatusPill tone="success">נשלחה</StatusPill>
    : <StatusPill tone="warning">ממתינה למשלוח</StatusPill>;
}

function OrderItems({ order }) {
  const rows = groupOrderItems(order.items);
  const currency = order.currency || 'ILS';
  if (!rows.length) {
    return <Typography variant="body2" color="text.secondary">אין מידע על פריטים</Typography>;
  }
  return (
    <Box sx={{ border: `1px solid ${tokens.border}`, borderRadius: `${tokens.radiusSm}px`, overflow: 'hidden' }}>
      {rows.map((row, i) => {
        const { item } = row;
        const qty = Number(item.quantity) || 1;
        const isBundle = row.kind === 'bundle';
        const unit = isBundle ? item.bundleUnitPrice : item.price;
        const regular = isBundle ? item.bundleUnitRegularPrice : item.regular_price;
        const discounted = regular != null && Number(regular) > Number(unit);
        return (
          <Box key={row.key} sx={{ p: 1.5, borderTop: i ? `1px solid ${tokens.border}` : 0, display: 'flex', gap: 1.5 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 0.75 }}>
                {isBundle ? <WidgetsOutlinedIcon sx={{ fontSize: 16, color: tokens.textMuted }} /> : null}
                {isBundle
                  ? `באנדל: ${item.bundleName_he || item.bundleName_en || 'Bundle'}`
                  : (item.name_he || item.name_en || 'מוצר לא ידוע')}
              </Typography>
              {isBundle ? (
                <Box component="ul" sx={{ m: 0, mt: 0.5, paddingInlineStart: '20px', color: tokens.textMuted, fontSize: '0.8125rem' }}>
                  {row.components.map((c) => (
                    <li key={c.uniqueId || `${c.id}-${c.name_he}`}>
                      {c.name_he || c.name_en}{c.id != null ? ` (מוצר ${c.id})` : ''}
                    </li>
                  ))}
                </Box>
              ) : item.id != null ? (
                <Typography variant="caption">מוצר #{item.id}</Typography>
              ) : null}
            </Box>
            <Box sx={{ textAlign: 'end', flexShrink: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }} dir="ltr">
                {qty} × {unit} {currency}
              </Typography>
              {discounted ? (
                <Typography variant="caption" sx={{ textDecoration: 'line-through' }} dir="ltr">
                  {regular} {currency}
                </Typography>
              ) : null}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

function OrderDrawer({ order, onClose, onToggleShipped, onDelete, busy }) {
  const isMobile = useMediaQuery('(max-width:600px)');
  const d = order ? orderDate(order) : null;
  return (
    <Drawer
      anchor="left"
      open={!!order}
      onClose={onClose}
      PaperProps={{ sx: { width: isMobile ? '100%' : 460, borderInlineStart: `1px solid ${tokens.border}` }, dir: 'rtl' }}
    >
      {order ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <Box sx={{ px: 2.5, py: 2, borderBottom: `1px solid ${tokens.border}`, display: 'flex', alignItems: 'flex-start', gap: 1 }}>
            <Box sx={{ flex: 1 }}>
              <Typography variant="h2" component="h2">הזמנה #{order.id}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                {formatDate(d)} · {formatTime(d)}
              </Typography>
              <Box sx={{ display: 'flex', gap: 0.75, mt: 1.25, flexWrap: 'wrap' }}>
                <ShippingPill shipped={order.is_shipped} />
                <StatusPill tone={order.status === 'completed' ? 'success' : 'neutral'}>
                  {order.status === 'completed' ? 'שולמה' : (order.status || 'לא ידוע')}
                </StatusPill>
              </Box>
            </Box>
            <IconButton aria-label="סגירה" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
          </Box>

          <Box sx={{ flex: 1, overflowY: 'auto', px: 2.5, py: 2.5, display: 'grid', gap: 3, alignContent: 'start' }}>
            <Box>
              <Typography variant="overline" color="text.secondary">לקוח</Typography>
              <Box sx={{ mt: 1 }}>
                <DetailList
                  items={[
                    { label: 'שם', value: order.customer_name },
                    {
                      label: 'אימייל',
                      value: order.customer_email ? (
                        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                          <a href={`mailto:${order.customer_email}`} style={{ color: 'inherit' }} dir="ltr">{order.customer_email}</a>
                          <CopyButton value={order.customer_email} label="האימייל" />
                        </Box>
                      ) : '—'
                    },
                    {
                      label: 'טלפון',
                      value: order.customer_phone ? (
                        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                          <a href={`tel:${order.customer_phone}`} style={{ color: 'inherit' }} dir="ltr">{order.customer_phone}</a>
                          <CopyButton value={order.customer_phone} label="הטלפון" />
                        </Box>
                      ) : 'לא זמין'
                    },
                    {
                      label: 'כתובת',
                      value: (
                        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'flex-start', gap: 0.5 }}>
                          <span>{formatAddress(order, { withCountry: true }) || '—'}</span>
                          <CopyButton value={formatAddress(order, { withCountry: true })} label="הכתובת" />
                        </Box>
                      )
                    },
                    order.dedication ? { label: 'הקדשה', value: order.dedication } : null,
                    order.marketing_consent != null
                      ? { label: 'דיוור', value: order.marketing_consent ? 'הסכים/ה לקבל דיוור' : 'לא הסכים/ה' }
                      : null
                  ]}
                />
              </Box>
            </Box>

            <Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 1 }}>
                <Typography variant="overline" color="text.secondary">פריטים</Typography>
                <Typography variant="subtitle1">{formatMoney(order.amount)}</Typography>
              </Box>
              <OrderItems order={order} />
            </Box>

            <Box>
              <Typography variant="overline" color="text.secondary">פרטי תשלום</Typography>
              <Box sx={{ mt: 1 }}>
                <DetailList
                  items={[
                    { label: 'סכום', value: `${order.amount} ${order.currency || ''}` },
                    { label: 'מזהה טופס', value: <span dir="ltr">{order.form_id || '—'}</span> },
                    order.document_id ? { label: 'מזהה מסמך', value: <span dir="ltr">{order.document_id}</span> } : null,
                    order.payment_id ? { label: 'מזהה תשלום', value: <span dir="ltr">{order.payment_id}</span> } : null,
                    { label: 'נוצרה', value: order.created_at ? new Date(order.created_at).toLocaleString('he-IL') : '—' }
                  ]}
                />
              </Box>
            </Box>
          </Box>

          <Box sx={{ px: 2.5, py: 1.75, borderTop: `1px solid ${tokens.border}`, backgroundColor: tokens.surfaceMuted, display: 'flex', gap: 1 }}>
            <Button
              variant={order.is_shipped ? 'outlined' : 'contained'}
              startIcon={<LocalShippingOutlinedIcon />}
              onClick={() => onToggleShipped(order)}
              disabled={busy}
              sx={{ flex: 1 }}
            >
              {order.is_shipped ? 'ביטול סימון כנשלחה' : 'סימון כנשלחה'}
            </Button>
            <Tooltip title="מחיקת ההזמנה">
              <IconButton
                aria-label="מחיקת ההזמנה"
                onClick={() => onDelete(order)}
                sx={{ border: `1px solid ${tokens.border}`, '&:hover': { color: 'error.main' } }}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
      ) : null}
    </Drawer>
  );
}

export default function OrdersPage() {
  const notify = useNotify();
  const confirm = useConfirm();
  const { data: orders, setData: setOrders, loading, error, reload } = useResource(
    async () => (await get(API_ENDPOINTS.orders)).orders || [],
    []
  );
  const [filter, setFilter] = useState('pending');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [selectedId, setSelectedId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const isSmall = useMediaQuery('(max-width:900px)');

  const counts = useMemo(() => ({
    pending: orders.filter((o) => !o.is_shipped).length,
    shipped: orders.filter((o) => o.is_shipped).length,
    all: orders.length
  }), [orders]);

  const filtered = useMemo(() => orders.filter((o) => {
    if (filter === 'pending' && o.is_shipped) return false;
    if (filter === 'shipped' && !o.is_shipped) return false;
    return matchesQuery(query, o.id, `#${o.id}`, o.customer_name, o.customer_email, o.customer_phone, o.customer_city);
  }), [orders, filter, query]);

  const pageRows = filtered.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);
  const selectedOrder = orders.find((o) => o.id === selectedId) || null;

  const toggleShipped = async (order) => {
    const next = !order.is_shipped;
    setBusyId(order.id);
    // Optimistic update — revert on failure
    setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, is_shipped: next } : o)));
    try {
      await patch(`${API_ENDPOINTS.orders}/${order.id}/shipped`, { isShipped: next });
      notify.success(next ? `הזמנה #${order.id} סומנה כנשלחה` : `הסימון בוטל להזמנה #${order.id}`);
    } catch (e) {
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, is_shipped: !next } : o)));
      notify.error(e.message || 'עדכון סטטוס המשלוח נכשל');
    } finally {
      setBusyId(null);
    }
  };

  const deleteOrder = async (order) => {
    const ok = await confirm({
      title: `למחוק את הזמנה #${order.id}?`,
      message: 'ההזמנה תימחק לצמיתות מהמערכת. אי אפשר לבטל את הפעולה.',
      confirmLabel: 'מחיקה',
      danger: true,
      onConfirm: () => del(`${API_ENDPOINTS.orders}/${order.id}`)
    });
    if (ok) {
      setSelectedId(null);
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      notify.success('ההזמנה נמחקה');
    }
  };

  const handleExport = () => {
    try {
      const n = exportCompletedOrdersToExcel(orders);
      if (!n) notify.info('אין הזמנות שהושלמו לייצוא');
      else notify.success(`${n} הזמנות יוצאו לקובץ Excel`);
    } catch (e) {
      console.error('Excel export failed:', e);
      notify.error('הייצוא לאקסל נכשל. נסו שוב.');
    }
  };

  return (
    <>
      <PageHeader
        title="הזמנות"
        description="כל ההזמנות ששולמו באתר. לחצו על הזמנה כדי לראות פרטים ולסמן אותה כנשלחה."
        actions={
          <Button variant="outlined" startIcon={<FileDownloadOutlinedIcon />} onClick={handleExport} disabled={!orders.length}>
            ייצוא ל-Excel
          </Button>
        }
      />

      <ErrorBanner error={error} onRetry={() => reload()} />

      <Toolbar>
        <Segmented
          ariaLabel="סינון הזמנות"
          value={filter}
          onChange={(v) => { setFilter(v); setPage(0); }}
          options={FILTERS.map((f) => ({ ...f, count: counts[f.value] }))}
        />
        <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(0); }} placeholder="חיפוש לפי שם, אימייל, טלפון או מספר" />
      </Toolbar>

      <Panel>
        {loading ? (
          <TableSkeleton rows={6} />
        ) : !filtered.length ? (
          <EmptyState
            icon={<ReceiptLongOutlinedIcon />}
            title={orders.length ? 'לא נמצאו הזמנות' : 'אין הזמנות עדיין'}
            description={
              orders.length
                ? (query ? 'נסו חיפוש אחר או סינון אחר.' : filter === 'pending' ? 'כל ההזמנות נשלחו. כל הכבוד!' : 'אין הזמנות בסינון הזה.')
                : 'הזמנות יופיעו כאן אחרי תשלום מוצלח באתר.'
            }
          />
        ) : (
          <>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox" sx={{ paddingInlineStart: '16px' }}>
                      <Tooltip title="נשלחה"><LocalShippingOutlinedIcon sx={{ fontSize: 18, verticalAlign: 'middle' }} /></Tooltip>
                    </TableCell>
                    <TableCell>הזמנה</TableCell>
                    <TableCell>לקוח</TableCell>
                    {!isSmall ? <TableCell>פריטים</TableCell> : null}
                    {!isSmall ? <TableCell>עיר</TableCell> : null}
                    <TableCell>סטטוס</TableCell>
                    <TableCell sx={{ textAlign: 'end !important' }}>סכום</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pageRows.map((order) => {
                    const d = orderDate(order);
                    return (
                      <TableRow
                        key={order.id}
                        hover
                        onClick={() => setSelectedId(order.id)}
                        sx={{ cursor: 'pointer', ...(order.is_shipped ? { '& td': { color: tokens.textMuted } } : null) }}
                      >
                        <TableCell padding="checkbox" sx={{ paddingInlineStart: '8px' }} onClick={(e) => e.stopPropagation()}>
                          <Tooltip title={order.is_shipped ? 'ביטול סימון כנשלחה' : 'סימון כנשלחה'}>
                            <Checkbox
                              checked={!!order.is_shipped}
                              disabled={busyId === order.id}
                              onChange={() => toggleShipped(order)}
                              inputProps={{ 'aria-label': `סימון הזמנה ${order.id} כנשלחה` }}
                              sx={{ '&.Mui-checked': { color: 'success.main' } }}
                            />
                          </Tooltip>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="body2" sx={{ fontWeight: 600, color: 'inherit' }}>#{order.id}</Typography>
                          <Typography variant="caption">{formatDate(d)} · {formatTime(d)}</Typography>
                        </TableCell>
                        <TableCell sx={{ maxWidth: 220 }}>
                          <Typography variant="body2" sx={{ fontWeight: 500, color: 'inherit' }} noWrap>{order.customer_name}</Typography>
                          <Typography variant="caption" noWrap component="div" dir="ltr" sx={{ textAlign: 'end' }}>
                            {order.customer_phone || order.customer_email}
                          </Typography>
                        </TableCell>
                        {!isSmall ? (
                          <TableCell sx={{ maxWidth: 260 }}>
                            <Typography variant="body2" noWrap sx={{ color: 'inherit' }} title={summarizeItems(order.items)}>
                              {summarizeItems(order.items) || '—'}
                            </Typography>
                            <Typography variant="caption">{plural(countOrderLines(order.items), 'פריט', 'פריטים', 'אחד')}</Typography>
                          </TableCell>
                        ) : null}
                        {!isSmall ? <TableCell>{order.customer_city || '—'}</TableCell> : null}
                        <TableCell><ShippingPill shipped={order.is_shipped} /></TableCell>
                        <TableCell sx={{ textAlign: 'end !important', fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {formatMoney(order.amount)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={filtered.length}
              page={page}
              onPageChange={(_, p) => setPage(p)}
              rowsPerPage={rowsPerPage}
              onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
              rowsPerPageOptions={[10, 25, 50, 100]}
              labelRowsPerPage="שורות בעמוד:"
              labelDisplayedRows={({ from, to, count }) => `${from}–${to} מתוך ${count}`}
            />
          </>
        )}
      </Panel>

      <OrderDrawer
        order={selectedOrder}
        onClose={() => setSelectedId(null)}
        onToggleShipped={toggleShipped}
        onDelete={deleteOrder}
        busy={busyId === selectedOrder?.id}
      />
    </>
  );
}
