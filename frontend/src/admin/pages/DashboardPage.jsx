import React, { useMemo } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Typography, Button, Skeleton } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AddIcon from '@mui/icons-material/Add';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { API_ENDPOINTS } from '../../config';
import { get } from '../api';
import { useResource } from '../hooks';
import { PageHeader, Panel, StatusPill, EmptyState, ErrorBanner, Thumb } from '../components/ui';
import { orderDate, formatDate, formatMoney, summarizeItems, plural } from '../orderUtils';
import { adminPath } from '../navigation';
import { tokens } from '../theme';

const LOW_STOCK = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

function Stat({ label, value, hint, to, loading }) {
  const content = (
    <Panel
      sx={{
        p: 2.25,
        height: '100%',
        transition: 'border-color 120ms ease, box-shadow 120ms ease',
        ...(to ? { '&:hover': { borderColor: tokens.borderStrong, boxShadow: tokens.shadowMd } } : null)
      }}
    >
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      {loading ? (
        <Skeleton width="50%" height={36} />
      ) : (
        <Typography sx={{ fontSize: '1.625rem', fontWeight: 650, mt: 0.5, letterSpacing: '-0.01em' }}>{value}</Typography>
      )}
      {hint ? <Typography variant="caption" sx={{ display: 'block', mt: 0.25 }}>{hint}</Typography> : null}
    </Panel>
  );
  return to ? (
    <Box component={RouterLink} to={to} sx={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>{content}</Box>
  ) : content;
}

function CardHeader({ title, to, linkLabel = 'לכל הרשימה' }) {
  return (
    <Box sx={{ px: 2.25, py: 1.75, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: `1px solid ${tokens.border}` }}>
      <Typography variant="h3" component="h2">{title}</Typography>
      {to ? (
        <Button component={RouterLink} to={to} size="small" variant="text" endIcon={<ArrowBackIcon sx={{ fontSize: '16px !important' }} />}>
          {linkLabel}
        </Button>
      ) : null}
    </Box>
  );
}

export default function DashboardPage() {
  const ordersRes = useResource(async () => (await get(API_ENDPOINTS.orders)).orders || [], []);
  const productsRes = useResource(async () => {
    const data = await get(API_ENDPOINTS.products);
    return Array.isArray(data) ? data : [];
  }, []);

  const orders = ordersRes.data;
  const products = productsRes.data;

  const stats = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const last30 = now.getTime() - 30 * DAY_MS;
    const completed = orders.filter((o) => o.status === 'completed');
    const sum = (list) => list.reduce((s, o) => s + (Number(o.amount) || 0), 0);
    const thisMonth = completed.filter((o) => { const d = orderDate(o); return d && d >= monthStart; });
    const recent = completed.filter((o) => { const d = orderDate(o); return d && d.getTime() >= last30; });
    return {
      pending: orders.filter((o) => !o.is_shipped),
      monthRevenue: sum(thisMonth),
      monthCount: thisMonth.length,
      recentCount: recent.length,
      avgOrder: recent.length ? sum(recent) / recent.length : 0
    };
  }, [orders]);

  const lowStock = useMemo(
    () => products
      .filter((p) => (Number(p.quantity) || 0) <= LOW_STOCK)
      .sort((a, b) => (Number(a.quantity) || 0) - (Number(b.quantity) || 0)),
    [products]
  );

  const monthName = new Date().toLocaleDateString('he-IL', { month: 'long' });
  const loading = ordersRes.loading;

  return (
    <>
      <PageHeader
        title="סקירה כללית"
        description="מה דורש טיפול עכשיו, ואיך החנות מתקדמת החודש."
        actions={
          <Button component={RouterLink} to={adminPath('products/new')} variant="contained" startIcon={<AddIcon />}>
            מוצר חדש
          </Button>
        }
      />

      <ErrorBanner error={ordersRes.error} onRetry={() => ordersRes.reload()} />

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, mb: 3 }}>
        <Stat
          label="ממתינות למשלוח"
          value={stats.pending.length}
          hint={stats.pending.length ? 'לחצו לטיפול' : 'הכל נשלח'}
          to={adminPath('orders')}
          loading={loading}
        />
        <Stat label={`הכנסות ב${monthName}`} value={formatMoney(stats.monthRevenue)} hint={plural(stats.monthCount, 'הזמנה', 'הזמנות')} loading={loading} />
        <Stat label="הזמנות ב-30 יום" value={stats.recentCount} loading={loading} />
        <Stat label="ממוצע הזמנה (30 יום)" value={formatMoney(Math.round(stats.avgOrder))} loading={loading} />
      </Box>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '3fr 2fr' }, alignItems: 'start' }}>
        <Panel>
          <CardHeader title="ממתינות למשלוח" to={adminPath('orders')} />
          {loading ? (
            <Box sx={{ p: 2 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={44} />)}</Box>
          ) : !stats.pending.length ? (
            <EmptyState icon={<CheckCircleOutlineIcon />} title="אין הזמנות שממתינות למשלוח" description="הזמנות חדשות יופיעו כאן." sx={{ py: 5 }} />
          ) : (
            stats.pending.slice(0, 6).map((o, i) => (
              <Box
                key={o.id}
                component={RouterLink}
                to={adminPath('orders')}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  px: 2.25,
                  py: 1.5,
                  borderTop: i ? `1px solid ${tokens.border}` : 0,
                  textDecoration: 'none',
                  color: 'inherit',
                  '&:hover': { backgroundColor: tokens.surfaceMuted }
                }}
              >
                <Box sx={{ width: 32, height: 32, borderRadius: '8px', backgroundColor: '#fef3c7', color: '#92400e', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <LocalShippingOutlinedIcon sx={{ fontSize: 18 }} />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                    #{o.id} · {o.customer_name}
                  </Typography>
                  <Typography variant="caption" noWrap component="div">{summarizeItems(o.items)}</Typography>
                </Box>
                <Box sx={{ textAlign: 'end', flexShrink: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatMoney(o.amount)}</Typography>
                  <Typography variant="caption">{formatDate(orderDate(o))}</Typography>
                </Box>
              </Box>
            ))
          )}
        </Panel>

        <Panel>
          <CardHeader title="מלאי נמוך" to={adminPath('products')} linkLabel="למוצרים" />
          {productsRes.loading ? (
            <Box sx={{ p: 2 }}>{[0, 1].map((i) => <Skeleton key={i} height={44} />)}</Box>
          ) : !lowStock.length ? (
            <EmptyState icon={<CheckCircleOutlineIcon />} title="המלאי תקין" description={`אין מוצרים עם ${LOW_STOCK} יחידות או פחות.`} sx={{ py: 5 }} />
          ) : (
            lowStock.map((p, i) => {
              const qty = Number(p.quantity) || 0;
              return (
                <Box
                  key={p.id}
                  component={RouterLink}
                  to={adminPath(`products/${p.id}`)}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    px: 2.25,
                    py: 1.25,
                    borderTop: i ? `1px solid ${tokens.border}` : 0,
                    textDecoration: 'none',
                    color: 'inherit',
                    '&:hover': { backgroundColor: tokens.surfaceMuted }
                  }}
                >
                  <Thumb src={p.homepageimage} size={36} />
                  <Typography variant="body2" sx={{ flex: 1, fontWeight: 500 }} noWrap>{p.name_he || p.name_en}</Typography>
                  <StatusPill tone={qty === 0 ? 'error' : 'warning'}>{qty === 0 ? 'אזל' : `${qty} במלאי`}</StatusPill>
                </Box>
              );
            })
          )}
        </Panel>
      </Box>
    </>
  );
}
