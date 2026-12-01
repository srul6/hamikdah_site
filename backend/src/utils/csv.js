/**
 * Minimal CSV builder for admin exports.
 * - UTF-8 BOM so Excel opens Hebrew correctly.
 * - Quotes every cell and doubles inner quotes.
 * - Neutralises spreadsheet formulas (=, +, -, @) so a subscriber can't plant one,
 *   but leaves plain phone numbers like +972-50-1234567 alone.
 */

const FORMULA_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^[+-]?[\d\s().-]+$/;

function csvCell(value) {
    if (value === null || value === undefined) return '""';
    let s = value instanceof Date ? value.toISOString() : String(value);
    if (FORMULA_START.test(s) && !PLAIN_NUMBER.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
}

/**
 * @param {Array<object>} rows
 * @param {Array<{ header: string, value: (row: object) => any }>} columns
 * @returns {string}
 */
function toCsv(rows, columns) {
    const lines = [columns.map((c) => csvCell(c.header)).join(',')];
    for (const row of rows) {
        lines.push(columns.map((c) => csvCell(c.value(row))).join(','));
    }
    return `﻿${lines.join('\r\n')}\r\n`;
}

module.exports = { toCsv, csvCell };
