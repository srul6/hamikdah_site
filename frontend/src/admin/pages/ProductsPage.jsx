import React, { useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Box, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, useMediaQuery
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import { API_ENDPOINTS } from '../../config';
import { get, del } from '../api';
import { useResource, matchesQuery } from '../hooks';
import { useNotify, useConfirm } from '../components/feedback';
import {
  PageHeader, Panel, Toolbar, SearchInput, StatusPill, Tag, Thumb, EmptyState, TableSkeleton, ErrorBanner, RowActions
} from '../components/ui';
import PriceDisplay from '../../components/PriceDisplay';
import { computeProductPricing } from '../../utils/productPricing';
import { adminPath } from '../navigation';

export const PAGE_TYPES = {
  '': 'רגיל',
  mikdash: 'המקדש',
  third_temple: 'בית המקדש השלישי'
};

export function StockPill({ quantity }) {
  const qty = Number(quantity) || 0;
  if (qty <= 0) return <StatusPill tone="error">אזל מהמלאי</StatusPill>;
  if (qty <= 3) return <StatusPill tone="warning">{qty} במלאי</StatusPill>;
  return <StatusPill tone="success">{qty} במלאי</StatusPill>;
}

export default function ProductsPage() {
  const navigate = useNavigate();
  const notify = useNotify();
  const confirm = useConfirm();
  const isSmall = useMediaQuery('(max-width:900px)');
  const [query, setQuery] = useState('');
  const { data: products, setData: setProducts, loading, error, reload } = useResource(async () => {
    const data = await get(API_ENDPOINTS.products);
    return Array.isArray(data) ? data : [];
  }, []);

  const filtered = useMemo(
    () => products.filter((p) => matchesQuery(query, p.name_he, p.name_en, p.id, p.slug)),
    [products, query]
  );

  const handleDelete = async (product) => {
    const name = product.name_he || product.name_en;
    const ok = await confirm({
      title: `למחוק את "${name}"?`,
      message: 'המוצר יוסר מהאתר לצמיתות. באנדלים ומבצעי מתנה שמשתמשים בו עלולים להפסיק לעבוד.',
      confirmLabel: 'מחיקת מוצר',
      danger: true,
      onConfirm: () => del(`${API_ENDPOINTS.products}/${product.id}`)
    });
    if (ok) {
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      notify.success('המוצר נמחק');
    }
  };

  return (
    <>
      <PageHeader
        title="מוצרים"
        description="המוצרים שמוצגים בחנות: מחיר, מלאי, תמונות וצבעים."
        actions={
          <Button component={RouterLink} to={adminPath('products/new')} variant="contained" startIcon={<AddIcon />}>
            מוצר חדש
          </Button>
        }
      />

      <ErrorBanner error={error} onRetry={() => reload()} />

      {products.length > 5 ? (
        <Toolbar>
          <Box />
          <SearchInput value={query} onChange={setQuery} placeholder="חיפוש מוצר" />
        </Toolbar>
      ) : null}

      <Panel>
        {loading ? (
          <TableSkeleton rows={4} />
        ) : !filtered.length ? (
          <EmptyState
            icon={<Inventory2OutlinedIcon />}
            title={products.length ? 'לא נמצאו מוצרים' : 'אין מוצרים עדיין'}
            description={products.length ? 'נסו חיפוש אחר.' : 'הוסיפו את המוצר הראשון כדי שיופיע בחנות.'}
            action={!products.length ? (
              <Button component={RouterLink} to={adminPath('products/new')} variant="contained" startIcon={<AddIcon />}>מוצר חדש</Button>
            ) : null}
          />
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>מוצר</TableCell>
                  {!isSmall ? <TableCell>סוג דף</TableCell> : null}
                  <TableCell>מחיר</TableCell>
                  <TableCell>מלאי</TableCell>
                  <TableCell sx={{ width: 96 }} />
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((product) => {
                  const pricing = computeProductPricing(product);
                  const colors = Array.isArray(product.colors) ? product.colors.length : 0;
                  const pageType = product.specialPage || product.special_page || '';
                  return (
                    <TableRow
                      key={product.id}
                      hover
                      sx={{ cursor: 'pointer' }}
                      onClick={() => navigate(adminPath(`products/${product.id}`))}
                    >
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                          <Thumb src={product.homepageimage} size={44} alt="" />
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                              {product.name_he || product.name_en}
                            </Typography>
                            <Typography variant="caption" noWrap component="div">
                              #{product.id}
                              {colors ? ` · ${colors} צבעים` : ''}
                            </Typography>
                          </Box>
                        </Box>
                      </TableCell>
                      {!isSmall ? (
                        <TableCell>
                          <Tag>{PAGE_TYPES[pageType] || pageType}</Tag>
                        </TableCell>
                      ) : null}
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Typography variant="body2" component="div" sx={{ fontWeight: 600 }}>
                          <PriceDisplay pricing={pricing} />
                        </Typography>
                        {pricing.hasDiscount ? (
                          <Typography variant="caption" sx={{ color: 'warning.dark' }}>
                            {product.discount_type === 'percentage'
                              ? `הנחה ${Number(product.discount_value)}%`
                              : `הנחה ₪${Number(product.discount_value).toFixed(2)}`}
                          </Typography>
                        ) : null}
                      </TableCell>
                      <TableCell><StockPill quantity={product.quantity} /></TableCell>
                      <TableCell sx={{ textAlign: 'end !important' }}>
                        <RowActions
                          onEdit={() => navigate(adminPath(`products/${product.id}`))}
                          onDelete={() => handleDelete(product)}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Panel>
    </>
  );
}
