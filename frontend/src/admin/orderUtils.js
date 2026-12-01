import * as XLSX from 'xlsx';

/** Hebrew count with singular/plural: plural(1, 'הזמנה', 'הזמנות') → "הזמנה אחת". */
export function plural(n, one, many, oneWord = 'אחת') {
  return n === 1 ? `${one} ${oneWord}` : `${n} ${many}`;
}

/** Purchase time, falling back to row creation time. */
export function orderDate(order) {
  const raw = order?.purchase_timestamp || order?.created_at;
  const d = raw ? new Date(raw) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

export function formatDate(d) {
  return d ? d.toLocaleDateString('he-IL') : '—';
}

export function formatTime(d) {
  return d ? d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) : '';
}

export function formatMoney(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return '—';
  return `₪${n.toLocaleString('he-IL', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/** Street + number (+ apartment / floor), then city. */
export function formatAddress(order, { withCountry = false } = {}) {
  if (!order) return '';
  const street = [order.customer_street, order.customer_house_number].filter(Boolean).join(' ');
  const extras = [
    order.customer_apartment_number ? `דירה ${order.customer_apartment_number}` : '',
    order.customer_floor ? `קומה ${order.customer_floor}` : ''
  ].filter(Boolean);
  return [street, ...extras, order.customer_city, withCountry ? order.customer_country : '']
    .filter(Boolean)
    .join(', ');
}

/**
 * Order lines for display: bundle components (same bundleRowKey) collapse into one bundle line.
 * Returns [{ kind: 'bundle', key, item, components } | { kind: 'item', key, item }]
 */
export function groupOrderItems(items) {
  if (!Array.isArray(items)) return [];
  const rows = [];
  const seen = new Set();
  items.forEach((item, index) => {
    if (item?.bundleRowKey) {
      if (seen.has(item.bundleRowKey)) return;
      seen.add(item.bundleRowKey);
      rows.push({
        kind: 'bundle',
        key: item.bundleRowKey,
        item,
        components: items.filter((i) => i.bundleRowKey === item.bundleRowKey)
      });
      return;
    }
    rows.push({ kind: 'item', key: `${index}-${item?.id ?? ''}`, item });
  });
  return rows;
}

/** Number of order lines (a bundle counts once). */
export function countOrderLines(items) {
  return groupOrderItems(items).length;
}

/** Short one-line summary of what was bought. */
export function summarizeItems(items) {
  return groupOrderItems(items)
    .map((row) => {
      const qty = Number(row.item.quantity) || 1;
      const name = row.kind === 'bundle'
        ? (row.item.bundleName_he || row.item.bundleName_en || 'באנדל')
        : (row.item.name_he || row.item.name_en || 'מוצר');
      return qty > 1 ? `${name} ×${qty}` : name;
    })
    .join(' · ');
}

/** Same columns and content as the original export: completed orders only, no prices per item. */
export function exportCompletedOrdersToExcel(orders) {
  const completedOrders = orders.filter((order) => order.status === 'completed');
  if (completedOrders.length === 0) return 0;

  const exportData = completedOrders.map((order) => {
    const itemsText = (() => {
      if (!Array.isArray(order.items) || !order.items.length) return 'אין פריטים';
      const bundleKeys = new Set();
      const parts = [];
      for (const item of order.items) {
        if (item.bundleRowKey) {
          if (bundleKeys.has(item.bundleRowKey)) continue;
          bundleKeys.add(item.bundleRowKey);
          const comps = order.items
            .filter((i) => i.bundleRowKey === item.bundleRowKey)
            .map((c) => c.name_he || c.name_en || '')
            .filter(Boolean)
            .join(', ');
          parts.push(
            `באנדל: ${item.bundleName_he || item.bundleName_en || 'באנדל'} x${item.quantity || 1}` +
              (comps ? ` (${comps})` : '')
          );
        } else {
          parts.push(`${item.name_he || item.name_en} (כמות: ${item.quantity || 1})`);
        }
      }
      return parts.join('; ');
    })();

    const fullAddress = `${order.customer_street || ''} ${order.customer_house_number || ''}${order.customer_apartment_number ? `, דירה ${order.customer_apartment_number}` : ''
      }${order.customer_floor ? `, קומה ${order.customer_floor}` : ''}, ${order.customer_city || ''}, ${order.customer_country || ''}`.trim();

    return {
      'שם לקוח': order.customer_name,
      'אימייל': order.customer_email,
      'טלפון': order.customer_phone || 'לא זמין',
      'כתובת מלאה': fullAddress,
      'פריטים': itemsText,
      'סכום': `₪${order.amount}`
    };
  });

  const ws = XLSX.utils.json_to_sheet(exportData);
  ws['!cols'] = [{ wch: 20 }, { wch: 30 }, { wch: 15 }, { wch: 50 }, { wch: 60 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'הזמנות');
  const filename = `completed_orders_${new Date().toLocaleDateString('he-IL').replace(/\./g, '-')}.xlsx`;
  XLSX.writeFile(wb, filename);
  return completedOrders.length;
}
