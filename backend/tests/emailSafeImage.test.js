const test = require('node:test');
const assert = require('node:assert');
const { emailSafeImageUrl, _cache } = require('../src/utils/emailSafeImage');

const fakeFetch = (existing) => async (url) => ({ ok: existing.includes(url) });

test('webp with a jpg original → returns the jpg', async () => {
    _cache.clear();
    const url = await emailSafeImageUrl('https://cdn.x/a/b.webp', { fetchImpl: fakeFetch(['https://cdn.x/a/b.jpg']) });
    assert.strictEqual(url, 'https://cdn.x/a/b.jpg');
});

test('prefers jpg, then jpeg, then png', async () => {
    _cache.clear();
    const url = await emailSafeImageUrl('https://cdn.x/c.webp', { fetchImpl: fakeFetch(['https://cdn.x/c.png', 'https://cdn.x/c.jpeg']) });
    assert.strictEqual(url, 'https://cdn.x/c.jpeg');
});

test('webp without an original → unchanged', async () => {
    _cache.clear();
    const url = await emailSafeImageUrl('https://cdn.x/new.webp', { fetchImpl: fakeFetch([]) });
    assert.strictEqual(url, 'https://cdn.x/new.webp');
});

test('non-webp and empty values are returned untouched without fetching', async () => {
    _cache.clear();
    let calls = 0;
    const f = async () => { calls += 1; return { ok: true }; };
    assert.strictEqual(await emailSafeImageUrl('https://cdn.x/d.png', { fetchImpl: f }), 'https://cdn.x/d.png');
    assert.strictEqual(await emailSafeImageUrl('', { fetchImpl: f }), '');
    assert.strictEqual(calls, 0);
});

test('network errors fall back to the original url', async () => {
    _cache.clear();
    const url = await emailSafeImageUrl('https://cdn.x/e.webp', { fetchImpl: async () => { throw new Error('down'); } });
    assert.strictEqual(url, 'https://cdn.x/e.webp');
});
