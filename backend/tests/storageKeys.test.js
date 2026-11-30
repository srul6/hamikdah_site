const test = require('node:test');
const assert = require('node:assert');
const {
    slugifySegment,
    productFolderName,
    colorFolderName,
    buildUploadDir,
    buildUploadKey,
    isManagedUploadKey
} = require('../src/utils/storageKeys');

test('slugifySegment makes safe lowercase segments', () => {
    assert.strictEqual(slugifySegment('Ariel - Hamikdash Kit'), 'ariel-hamikdash-kit');
    assert.strictEqual(slugifySegment('Beige/Light Blue'), 'beige-light-blue');
    assert.strictEqual(slugifySegment('../../etc/passwd'), 'etc-passwd');
    assert.strictEqual(slugifySegment('שחור'), '');
    assert.strictEqual(slugifySegment(null), '');
});

test('productFolderName uses id + English name', () => {
    assert.strictEqual(productFolderName({ id: 1, name_en: 'Ariel - Hamikdash Kit' }), '1-ariel-hamikdash-kit');
    assert.strictEqual(productFolderName({ id: 7, name_en: '' }), '7');
    assert.strictEqual(productFolderName({ id: 'x' }), 'unsorted');
    assert.strictEqual(productFolderName(null), 'unsorted');
});

test('colorFolderName falls back to color-<n> for non-English names', () => {
    assert.strictEqual(colorFolderName({ name: 'black/white' }), 'black-white');
    assert.strictEqual(colorFolderName({ name_en: 'Beige/Purple', name: 'x' }), 'beige-purple');
    assert.strictEqual(colorFolderName({ name: 'חום' }, 1), 'color-2');
});

test('product roles go under products/<product>/<role>', () => {
    const product = { id: 4, name_en: 'Shabbat Candle' };
    assert.strictEqual(buildUploadDir({ folder: 'gallery', product }), 'products/4-shabbat-candle/gallery');
    assert.strictEqual(buildUploadDir({ folder: 'children', product }), 'products/4-shabbat-candle/children-playing');
    assert.strictEqual(buildUploadDir({ folder: 'colors', product, colorName: 'Beige/Light Blue' }), 'products/4-shabbat-candle/colors/beige-light-blue');
    assert.strictEqual(buildUploadDir({ folder: 'colors', product }), 'products/4-shabbat-candle/colors');
    assert.strictEqual(buildUploadDir({ folder: 'homepage' }), 'products/unsorted/homepage');
});

test('site-wide folders', () => {
    assert.strictEqual(buildUploadDir({ folder: 'comments' }), 'reviews');
    assert.strictEqual(buildUploadDir({ folder: 'promo-slides' }), 'promo-slides');
    assert.strictEqual(buildUploadDir({ folder: 'homepage-text' }), 'pages/homepage-text');
    assert.strictEqual(buildUploadDir({ folder: 'bundles' }), 'bundles');
});

test('unknown or malicious folders fall back to uploads/<user>', () => {
    assert.strictEqual(buildUploadDir({ folder: '../secret', userId: 'gil manor' }), 'uploads/gil_manor');
    assert.strictEqual(buildUploadDir({}), 'uploads/anonymous');
});

test('buildUploadKey appends a random file name with a safe extension', () => {
    assert.strictEqual(buildUploadKey({ folder: 'gifts', ext: 'webp', uuid: 'abc' }), 'gifts/abc.webp');
    assert.match(buildUploadKey({ folder: 'gifts', ext: 'webp' }), /^gifts\/[0-9a-f-]{36}\.webp$/);
    assert.strictEqual(buildUploadKey({ folder: 'gifts', ext: '../x', uuid: 'u' }), 'gifts/u.x');
});

test('isManagedUploadKey accepts app-generated keys only', () => {
    assert.ok(isManagedUploadKey('uploads/admin/x.webp', 'admin'));
    assert.ok(isManagedUploadKey('products/1-ariel/gallery/x.webp', 'admin'));
    assert.ok(isManagedUploadKey('pages/homepage-text/x.webp', 'admin'));
    assert.ok(isManagedUploadKey('reviews/x.webp', 'admin'));
    assert.ok(!isManagedUploadKey('uploads/someone-else/x.webp', 'admin'));
    assert.ok(!isManagedUploadKey('products/../secret', 'admin'));
    assert.ok(!isManagedUploadKey('mikdash.jpg', 'admin'));
    assert.ok(!isManagedUploadKey('', 'admin'));
});
