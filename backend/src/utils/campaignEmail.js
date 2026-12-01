/**
 * Newsletter campaign email renderer (shared by the editor preview, test sends and real sends).
 *
 * Content model (stored as JSON on the campaign):
 *   { settings: { bodyBg, contentBg, textColor, accent, showLogo },
 *     blocks: [{ id, type, ...props, style: { bg, padTop, padBottom, padX } }] }
 *
 * Block types: heading, text, image, button, product, imageText, divider, spacer.
 * Text uses a tiny safe markup (everything is HTML-escaped first):
 *   **bold**  *italic*  [label](https://link)  lines starting with "- " → bullet list
 *   blank line → new paragraph, single newline → line break.
 *
 * Email-client rules followed here: table layout, inline styles, 600px max width,
 * fluid columns that stack on phones without media queries, MSO fallbacks for Outlook.
 * The unsubscribe link is the placeholder UNSUBSCRIBE_PLACEHOLDER so one render can be
 * personalised per recipient with a string replace.
 */

const UNSUBSCRIBE_PLACEHOLDER = '%%UNSUBSCRIBE_URL%%';
const CONTENT_WIDTH = 600;

const BRAND = {
    red: '#d8472a',
    cream: '#f5f0e3',
    navy: '#002144',
    beige: '#ebe4d4',
    gold: '#8a7845'
};

const DEFAULT_SETTINGS = {
    bodyBg: BRAND.beige,
    contentBg: '#ffffff',
    textColor: BRAND.navy,
    accent: BRAND.red,
    showLogo: true
};

// The site uses only Sunday Light (bold text is the browser's synthetic bold of it).
// A private family name keeps a locally installed "Sunday" family from changing the look.
const FONT_STACK = "'BmikdashSunday', 'Segoe UI', Arial, Helvetica, sans-serif";
const DEFAULT_FONT_BASE = 'https://api.bmikdash.com/fonts';
const BLOCK_TYPES = ['heading', 'text', 'image', 'button', 'product', 'imageText', 'divider', 'spacer'];

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/** Only #rgb / #rrggbb colours reach the HTML. */
function safeColor(value, fallback) {
    return typeof value === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim()) ? value.trim() : fallback;
}

/** Only http(s), mailto and tel links reach the HTML. */
function safeUrl(value) {
    if (typeof value !== 'string') return '';
    const s = value.trim();
    if (!s) return '';
    if (/^(https?:\/\/|mailto:|tel:)/i.test(s)) return s;
    if (/^www\./i.test(s)) return `https://${s}`;
    return '';
}

function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
}

function safeAlign(value, fallback = 'center') {
    return ['right', 'center', 'left'].includes(value) ? value : fallback;
}

/** Inline markup → HTML (input is escaped first, so only our tags survive). */
function inlineMarkup(text, linkColor) {
    let s = escapeHtml(text);
    s = s.replace(/\[([^\]\n]{1,200})\]\(([^)\s]{1,500})\)/g, (m, label, rawUrl) => {
        const url = safeUrl(rawUrl.replace(/&amp;/g, '&'));
        if (!url) return label;
        return `<a href="${escapeHtml(url)}" style="color:${linkColor};text-decoration:underline;">${label}</a>`;
    });
    // Sunday Light has no bold face, so bold gets a thin outline (Gmail/Outlook use Arial's real bold)
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong style="font-weight:700;-webkit-text-stroke:0.45px currentColor;">$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    return s;
}

/** Paragraphs, line breaks and "- " bullet lists. */
function richText(text, { color, linkColor, size, align }) {
    const paragraphs = String(text || '').replace(/\r\n?/g, '\n').split(/\n{2,}/);
    const pStyle = `margin:0 0 12px;font-size:${size}px;line-height:1.6;color:${color};text-align:${align};`;
    return paragraphs
        .map((para) => para.replace(/^\n+|\n+$/g, ''))
        .filter(Boolean)
        .map((para) => {
            const lines = para.split('\n');
            if (lines.every((l) => /^\s*-\s+/.test(l))) {
                const items = lines
                    .map((l) => `<li style="margin:0 0 6px;">${inlineMarkup(l.replace(/^\s*-\s+/, ''), linkColor)}</li>`)
                    .join('');
                return `<ul style="${pStyle}padding-right:20px;padding-left:0;text-align:right;">${items}</ul>`;
            }
            return `<p style="${pStyle}">${lines.map((l) => inlineMarkup(l, linkColor)).join('<br>')}</p>`;
        })
        .join('');
}

/** Drop the bottom margin of the last paragraph so block padding alone controls spacing. */
function trimLastMargin(html) {
    const i = html.lastIndexOf('margin:0 0 12px;');
    return i < 0 ? html : `${html.slice(0, i)}margin:0;${html.slice(i + 'margin:0 0 12px;'.length)}`;
}

function plainText(text) {
    return String(text || '')
        .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, '$1 ($2)')
        .replace(/\*\*([^*\n]+)\*\*/g, '$1')
        .replace(/\*([^*\n]+)\*/g, '$1');
}

function formatPrice(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '';
    return `₪${Number.isInteger(v) ? v : v.toFixed(2)}`;
}

/** A centred button (bulletproof: padded <a> inside a table cell, works in Outlook). */
function buttonHtml({ label, url, bg, color, align = 'center', radius = 8, size = 16 }) {
    const href = safeUrl(url) || '#';
    return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="${align}" style="margin:0 ${align === 'center' ? 'auto' : '0'};">
  <tr>
    <td align="center" bgcolor="${bg}" style="border-radius:${radius}px;background:${bg};">
      <a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:13px 28px;font-family:${FONT_STACK};font-size:${size}px;font-weight:400;line-height:1.2;color:${color};text-decoration:none;border-radius:${radius}px;">${escapeHtml(label)}</a>
    </td>
  </tr>
</table>`;
}

function imageHtml({ url, alt, link, widthPct, align, radius }) {
    const src = safeUrl(url);
    if (!src) return '';
    const px = Math.round(((CONTENT_WIDTH - 48) * widthPct) / 100);
    const img = `<img src="${escapeHtml(src)}" width="${px}" alt="${escapeHtml(alt)}" style="display:block;width:100%;max-width:${px}px;height:auto;border:0;outline:none;text-decoration:none;border-radius:${radius}px;margin:0 ${align === 'center' ? 'auto' : '0'};">`;
    const href = safeUrl(link);
    return href ? `<a href="${escapeHtml(href)}" target="_blank" style="text-decoration:none;">${img}</a>` : img;
}

/** Normalise one block's props (defaults + validation). Unknown types return null. */
function normalizeBlock(block, settings) {
    if (!block || !BLOCK_TYPES.includes(block.type)) return null;
    const style = block.style || {};
    const base = {
        type: block.type,
        bg: safeColor(style.bg, ''),
        padTop: clampNumber(style.padTop, 0, 80, 12),
        padBottom: clampNumber(style.padBottom, 0, 80, 12),
        padX: clampNumber(style.padX, 0, 60, 24)
    };
    const color = safeColor(block.color, settings.textColor);
    switch (block.type) {
        case 'heading':
            return { ...base, text: String(block.text || ''), size: { lg: 30, md: 24, sm: 19 }[block.size] || 24, align: safeAlign(block.align), color: safeColor(block.color, settings.accent) };
        case 'text':
            return { ...base, text: String(block.text || ''), size: clampNumber(block.fontSize, 13, 22, 16), align: safeAlign(block.align, 'right'), color };
        case 'image':
            return { ...base, url: block.url, alt: String(block.alt || ''), link: block.link, widthPct: clampNumber(block.width, 20, 100, 100), align: safeAlign(block.align), radius: clampNumber(block.radius, 0, 32, 8) };
        case 'button':
            return { ...base, label: String(block.label || 'לאתר'), url: block.url, buttonBg: safeColor(block.buttonColor, settings.accent), textColor: safeColor(block.textColor, BRAND.cream), align: safeAlign(block.align), radius: clampNumber(block.radius, 0, 30, 8) };
        case 'product':
            return { ...base, product: block.product || null, buttonLabel: String(block.buttonLabel || 'לרכישה באתר'), showPrice: block.showPrice !== false, color };
        case 'imageText':
            return { ...base, url: block.url, alt: String(block.alt || ''), link: block.link, heading: String(block.heading || ''), text: String(block.text || ''), imageSide: block.imageSide === 'left' ? 'left' : 'right', color };
        case 'divider':
            return { ...base, lineColor: safeColor(block.lineColor, '#e2d9c6'), thickness: clampNumber(block.thickness, 1, 6, 1) };
        case 'spacer':
            return { ...base, height: clampNumber(block.height, 4, 120, 24), padTop: 0, padBottom: 0 };
        default:
            return null;
    }
}

function blockInner(b, settings) {
    switch (b.type) {
        case 'heading':
            if (!b.text.trim()) return '';
            return `<h2 style="margin:0;font-family:${FONT_STACK};font-size:${b.size}px;line-height:1.3;font-weight:400;color:${b.color};text-align:${b.align};">${inlineMarkup(b.text, b.color).replace(/\n/g, '<br>')}</h2>`;
        case 'text':
            return trimLastMargin(richText(b.text, { color: b.color, linkColor: settings.accent, size: b.size, align: b.align }));
        case 'image':
            return imageHtml(b);
        case 'button':
            return buttonHtml({ label: b.label, url: b.url, bg: b.buttonBg, color: b.textColor, align: b.align, radius: b.radius });
        case 'divider':
            return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:${b.thickness}px solid ${b.lineColor};font-size:0;line-height:0;height:0;">&nbsp;</td></tr></table>`;
        case 'spacer':
            return `<div style="height:${b.height}px;line-height:${b.height}px;font-size:0;">&nbsp;</div>`;
        case 'product':
            return productHtml(b, settings);
        case 'imageText':
            return imageTextHtml(b, settings);
        default:
            return '';
    }
}

function productHtml(b, settings) {
    const p = b.product;
    if (!p || !p.url) {
        return `<p style="margin:0;text-align:center;color:#999;font-size:14px;">בחרו מוצר</p>`;
    }
    const img = p.imageUrl
        ? `<a href="${escapeHtml(safeUrl(p.url))}" target="_blank" style="text-decoration:none;"><img src="${escapeHtml(safeUrl(p.imageUrl))}" width="320" alt="${escapeHtml(p.name)}" style="display:block;width:100%;max-width:320px;height:auto;border:0;border-radius:10px;margin:0 auto;"></a>`
        : '';
    const price = b.showPrice && p.price != null
        ? (p.salePrice != null && p.salePrice < p.price
            ? `<p style="margin:6px 0 0;font-size:17px;font-weight:400;color:${settings.accent};"><span style="color:#8a8a8a;font-weight:400;text-decoration:line-through;font-size:14px;">${formatPrice(p.price)}</span>&nbsp; ${formatPrice(p.salePrice)}</p>`
            : `<p style="margin:6px 0 0;font-size:17px;font-weight:400;color:${settings.accent};">${formatPrice(p.price)}</p>`)
        : '';
    return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${settings.accent};border-radius:12px;border-collapse:separate;">
  <tr><td align="center" style="padding:20px 16px;">
    ${img}
    <p style="margin:14px 0 0;font-family:${FONT_STACK};font-size:20px;font-weight:400;line-height:1.3;color:${b.color};">${escapeHtml(p.name)}</p>
    ${price}
    <div style="height:14px;line-height:14px;font-size:0;">&nbsp;</div>
    ${buttonHtml({ label: b.buttonLabel, url: p.url, bg: settings.accent, color: BRAND.cream, size: 15 })}
  </td></tr>
</table>`;
}

/** Image + text side by side; two fluid inline-blocks that stack on narrow screens. */
function imageTextHtml(b, settings) {
    const colWidth = Math.floor((CONTENT_WIDTH - 2 * b.padX) / 2);
    const src = safeUrl(b.url);
    const href = safeUrl(b.link);
    const imgTag = src
        ? `<img src="${escapeHtml(src)}" width="${colWidth - 16}" alt="${escapeHtml(b.alt)}" style="display:block;width:100%;max-width:${colWidth - 16}px;height:auto;border:0;border-radius:10px;">`
        : '';
    const imageCell = href && imgTag ? `<a href="${escapeHtml(href)}" target="_blank">${imgTag}</a>` : imgTag;
    const textCell = `${b.heading.trim() ? `<h3 style="margin:0 0 8px;font-family:${FONT_STACK};font-size:20px;line-height:1.3;font-weight:400;color:${settings.accent};text-align:right;">${escapeHtml(b.heading)}</h3>` : ''}${trimLastMargin(richText(b.text, { color: b.color, linkColor: settings.accent, size: 15, align: 'right' }))}`;
    // In an RTL email the first inline-block sits on the right
    const cells = b.imageSide === 'right' ? [imageCell, textCell] : [textCell, imageCell];
    const col = (inner) => `
<!--[if mso]><td width="${colWidth}" valign="middle"><![endif]-->
<div style="display:inline-block;width:100%;max-width:${colWidth}px;vertical-align:middle;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:8px;" dir="rtl">${inner}</td></tr></table>
</div>
<!--[if mso]></td><![endif]-->`;
    return `
<div style="font-size:0;text-align:center;" dir="rtl">
<!--[if mso]><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" dir="rtl"><tr><![endif]-->
${col(cells[0])}${col(cells[1])}
<!--[if mso]></tr></table><![endif]-->
</div>`;
}

function blockText(b) {
    switch (b.type) {
        case 'heading': return b.text;
        case 'text': return plainText(b.text);
        case 'button': return safeUrl(b.url) ? `${b.label}: ${safeUrl(b.url)}` : b.label;
        case 'image': return safeUrl(b.link) ? `${b.alt || 'תמונה'}: ${safeUrl(b.link)}` : '';
        case 'product': return b.product?.url ? `${b.product.name}${b.showPrice && b.product.price != null ? ` - ${formatPrice(b.product.salePrice ?? b.product.price)}` : ''}\n${b.product.url}` : '';
        case 'imageText': return [b.heading, plainText(b.text)].filter(Boolean).join('\n');
        case 'divider': return '---';
        default: return '';
    }
}

function normalizeSettings(raw) {
    const s = raw || {};
    return {
        bodyBg: safeColor(s.bodyBg, DEFAULT_SETTINGS.bodyBg),
        contentBg: safeColor(s.contentBg, DEFAULT_SETTINGS.contentBg),
        textColor: safeColor(s.textColor, DEFAULT_SETTINGS.textColor),
        accent: safeColor(s.accent, DEFAULT_SETTINGS.accent),
        showLogo: s.showLogo !== false
    };
}

/**
 * @param {{ subject?: string, preheader?: string, content: object, siteOrigin?: string,
 *           unsubscribeUrl?: string, fontBaseUrl?: string }} opts
 * @returns {{ html: string, text: string }}
 */
function renderCampaignEmail({
    subject = '',
    preheader = '',
    content,
    siteOrigin = 'https://bmikdash.com',
    unsubscribeUrl = UNSUBSCRIBE_PLACEHOLDER,
    fontBaseUrl
} = {}) {
    const settings = normalizeSettings(content?.settings);
    const blocks = (Array.isArray(content?.blocks) ? content.blocks : [])
        .slice(0, 80)
        .map((b) => normalizeBlock(b, settings))
        .filter(Boolean);
    const origin = String(siteOrigin).replace(/\/$/, '');
    const fonts = String(fontBaseUrl || DEFAULT_FONT_BASE).replace(/\/$/, '');

    const rows = blocks.map((b) => {
        const inner = blockInner(b, settings);
        if (!inner) return '';
        const bg = b.bg ? ` bgcolor="${b.bg}"` : '';
        const bgStyle = b.bg ? `background:${b.bg};` : '';
        return `
<tr><td${bg} dir="rtl" style="${bgStyle}padding:${b.padTop}px ${b.padX}px ${b.padBottom}px;font-family:${FONT_STACK};">${inner}</td></tr>`;
    }).join('');

    const logo = settings.showLogo
        ? `
<tr><td align="center" style="padding:28px 24px 12px;">
  <a href="${escapeHtml(origin)}" target="_blank"><img src="${escapeHtml(origin)}/logo.png" width="72" alt="חנות המקדש" style="display:block;width:72px;max-width:72px;height:auto;border:0;margin:0 auto;"></a>
</td></tr>`
        : '';

    const footer = `
<tr><td align="center" dir="rtl" style="padding:28px 24px 30px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.7;color:#8a8a8a;">
  <p style="margin:0 0 6px;">קיבלת את המייל הזה כי נרשמת לניוזלטר של <a href="${escapeHtml(origin)}" target="_blank" style="color:#8a8a8a;">חנות המקדש</a>.</p>
  <p style="margin:0;"><a href="${escapeHtml(unsubscribeUrl)}" target="_blank" style="color:#8a8a8a;text-decoration:underline;">להסרה מרשימת התפוצה</a></p>
</td></tr>`;

    const preheaderHtml = preheader
        ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${settings.bodyBg};opacity:0;">${escapeHtml(preheader)}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>`
        : '';

    const html = `<!DOCTYPE html>
<html lang="he" dir="rtl" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(subject)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
  @font-face { font-family: 'BmikdashSunday'; font-weight: 300; font-style: normal; src: url('${fonts}/Sunday-Light.woff2') format('woff2'); }
  body { margin: 0 !important; padding: 0 !important; width: 100% !important; }
  a { color: ${settings.accent}; }
  img { -ms-interpolation-mode: bicubic; }
  @media only screen and (max-width: 620px) {
    .email-container { width: 100% !important; border-radius: 0 !important; }
  }
</style>
</head>
<body dir="rtl" style="margin:0;padding:0;background:${settings.bodyBg};">
${preheaderHtml}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${settings.bodyBg}" style="background:${settings.bodyBg};">
<tr><td align="center" style="padding:24px 8px;">
<!--[if mso]><table role="presentation" width="${CONTENT_WIDTH}" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="email-container" width="100%" cellpadding="0" cellspacing="0" border="0" dir="rtl" bgcolor="${settings.contentBg}" style="max-width:${CONTENT_WIDTH}px;width:100%;background:${settings.contentBg};border-radius:14px;border-collapse:separate;overflow:hidden;">
${logo}${rows}${footer}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;

    const text = [
        ...blocks.map(blockText).filter((t) => t && t.trim()),
        '',
        `חנות המקדש: ${origin}`,
        `להסרה מרשימת התפוצה: ${unsubscribeUrl}`
    ].join('\n\n');

    return { html, text };
}

module.exports = {
    renderCampaignEmail,
    normalizeBlock,
    inlineMarkup,
    safeUrl,
    safeColor,
    UNSUBSCRIBE_PLACEHOLDER,
    BLOCK_TYPES,
    DEFAULT_SETTINGS,
    BRAND
};
