const test = require('node:test');
const assert = require('node:assert/strict');
const {
    renderCampaignEmail, inlineMarkup, safeUrl, safeColor, UNSUBSCRIBE_PLACEHOLDER
} = require('../src/utils/campaignEmail');

const render = (blocks, extra = {}) => renderCampaignEmail({ subject: 'S', content: { blocks }, ...extra });

test('inline markup escapes HTML and supports bold, italic and links', () => {
    assert.equal(inlineMarkup('<b>x</b>', '#000'), '&lt;b&gt;x&lt;/b&gt;');
    assert.match(inlineMarkup('**bold** and *it*', '#000'), /^<strong style="[^"]*">bold<\/strong> and <em>it<\/em>$/);
    assert.match(inlineMarkup('[site](https://bmikdash.com/a?b=1&c=2)', '#d8472a'), /href="https:\/\/bmikdash\.com\/a\?b=1&amp;c=2"/);
});

test('unsafe links and colours are dropped', () => {
    assert.equal(safeUrl('javascript:alert(1)'), '');
    assert.equal(safeUrl('data:text/html,x'), '');
    assert.equal(safeUrl('www.example.com'), 'https://www.example.com');
    assert.doesNotMatch(inlineMarkup('[x](javascript:alert(1))', '#000'), /href|javascript:alert\(1\)\)$/);
    assert.equal(inlineMarkup('[x](javascript:void)', '#000'), 'x');
    assert.equal(safeColor('red;background:url(x)', '#fff'), '#fff');
    assert.equal(safeColor('#C53C21', '#fff'), '#C53C21');
});

test('text block makes paragraphs, line breaks and bullet lists', () => {
    const { html } = render([{ type: 'text', text: 'line1\nline2\n\n- a\n- b' }]);
    assert.match(html, /line1<br>line2/);
    assert.match(html, /<ul[^>]*><li[^>]*>a<\/li><li[^>]*>b<\/li><\/ul>/);
});

test('blocks render with their content and unknown types are ignored', () => {
    const { html, text } = render([
        { type: 'heading', text: 'כותרת' },
        { type: 'button', label: 'לחנות', url: 'https://bmikdash.com' },
        { type: 'image', url: 'https://cdn.bmikdash.com/a.jpg', alt: 'תמונה' },
        { type: 'script', text: '<script>' },
        { type: 'divider' },
        { type: 'spacer', height: 30 }
    ]);
    assert.match(html, /כותרת<\/h2>/);
    assert.match(html, /href="https:\/\/bmikdash\.com"[^>]*>לחנות<\/a>/);
    assert.match(html, /src="https:\/\/cdn\.bmikdash\.com\/a\.jpg"/);
    assert.doesNotMatch(html, /<script>/);
    assert.match(text, /לחנות: https:\/\/bmikdash\.com/);
});

test('button colour colours the button, not the whole block', () => {
    const { html } = render([{ type: 'button', label: 'x', url: 'https://bmikdash.com', buttonColor: '#123456' }]);
    assert.match(html, /<td align="center" bgcolor="#123456"/);
    assert.doesNotMatch(html, /<tr><td bgcolor="#123456" dir="rtl"/);
});

test('image without a safe URL renders nothing', () => {
    const { html } = render([{ type: 'image', url: 'javascript:x' }]);
    assert.doesNotMatch(html, /<img[^>]+javascript/);
});

test('product block shows sale price with the regular price struck through', () => {
    const { html } = render([{
        type: 'product',
        product: { name: 'ערכת המקדש', price: 690, salePrice: 590, url: 'https://bmikdash.com/product/x', imageUrl: 'https://cdn.bmikdash.com/x.jpg' }
    }]);
    assert.match(html, /line-through[^>]*>₪690<\/span>&nbsp; ₪590/);
    assert.match(html, /ערכת המקדש/);
});

test('every email has the unsubscribe placeholder (or the given URL) and the preheader', () => {
    const a = render([], { preheader: 'טקסט מקדים' });
    assert.ok(a.html.includes(UNSUBSCRIBE_PLACEHOLDER));
    assert.ok(a.text.includes(UNSUBSCRIBE_PLACEHOLDER));
    assert.match(a.html, /טקסט מקדים/);
    const b = render([], { unsubscribeUrl: 'https://api.bmikdash.com/u?token=abc' });
    assert.match(b.html, /href="https:\/\/api\.bmikdash\.com\/u\?token=abc"/);
});

test('settings colours are validated', () => {
    const { html } = renderCampaignEmail({ content: { settings: { bodyBg: '#123456', accent: 'nope' }, blocks: [] } });
    assert.match(html, /bgcolor="#123456"/);
    assert.match(html, /a \{ color: #d8472a; \}/);
});
