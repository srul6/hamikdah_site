const test = require('node:test');
const assert = require('node:assert/strict');
const { toCsv, csvCell } = require('../src/utils/csv');

test('csvCell quotes and escapes quotes', () => {
    assert.equal(csvCell('a "b" c'), '"a ""b"" c"');
    assert.equal(csvCell(null), '""');
    assert.equal(csvCell(undefined), '""');
    assert.equal(csvCell(12), '"12"');
});

test('csvCell neutralises formulas but keeps phone numbers', () => {
    assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
    assert.equal(csvCell('@SUM(A1)'), '"\'@SUM(A1)"');
    assert.equal(csvCell('-2+3'), '"\'-2+3"');
    assert.equal(csvCell('+972-50-1234567'), '"+972-50-1234567"');
    assert.equal(csvCell('-cmd|x'), '"\'-cmd|x"');
});

test('toCsv adds a BOM, header row and CRLF lines', () => {
    const out = toCsv(
        [{ name: 'דנה', email: 'd@x.com' }],
        [{ header: 'שם', value: (r) => r.name }, { header: 'אימייל', value: (r) => r.email }]
    );
    assert.ok(out.startsWith('﻿'));
    assert.equal(out, '﻿"שם","אימייל"\r\n"דנה","d@x.com"\r\n');
});
