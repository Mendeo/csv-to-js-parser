'use strict';

const assert = require('node:assert/strict');
const app = require('../../app');

const canonicalizeRows = rows => rows.map(row =>
{
	const entries = Object.entries(row).sort(([a], [b]) => a.localeCompare(b));
	return JSON.stringify(Object.fromEntries(entries));
}).sort();

const assertRowsEqual = (actual, expected) =>
{
	assert.deepStrictEqual(canonicalizeRows(actual), canonicalizeRows(expected));
};

describe('LLM: Additional input and conversion regressions', () =>
{
	it('should preserve null values in empty fields', () =>
	{
		const csv = 'a,b\n1,\n,2\n2,2';
		const expected = [
			{ a: '1', b: null },
			{ a: null, b: '2' },
			{ a: '2', b: '2' }
		];

		assertRowsEqual(app.csvToObj(csv), expected);
	});

	it('should preserve blank rows as null rows', () =>
	{
		const csv = 'a,b\n1,2\n\n3,4\n';
		const expected = [
			{ a: '1', b: '2' },
			{ a: null, b: null },
			{ a: '3', b: '4' }
		];

		assertRowsEqual(app.csvToObj(csv), expected);
	});

	it('should support multi-character delimiters and delimiters in quoted data', () =>
	{
		assert.deepStrictEqual(
			app.csvToObj('a||b\n1||2\n', '||'),
			[{ a: '1', b: '2' }]
		);
		assert.deepStrictEqual(
			app.csvToObj('a||b\n"1||2"||x\n', '||'),
			[{ a: '1||2', b: 'x' }]
		);
	});

	it('should reject an unclosed quoted field', () =>
	{
		assert.throws(
			() => app.csvToObj('a,b\n"1,2\n'),
			/quote|quoted|closed|parse/i
		);
	});

	it('should reject non-adjacent duplicate headers', () =>
	{
		assert.throws(
			() => app.csvToObj('a,b,a\n1,2,3\n'),
			/duplicate|header|column/i
		);
	});

	it('should reject duplicate output keys in combineArrays', () =>
	{
		assert.throws(
			() => app.combineArrays(
				[{ id: 1, x: [2], y: [3] }],
				'items',
				['x', 'y'],
				['same', 'same']
			),
			/key|collision|duplicate|exists/i
		);
	});

	it('should reject duplicate output keys in separateArrays', () =>
	{
		assert.throws(
			() => app.separateArrays(
				[{ id: 1, items: [{ x: 2, y: 3 }] }],
				'items',
				['x', 'y'],
				['same', 'same']
			),
			/key|collision|duplicate|exists/i
		);
	});

	it('should reject existing undefined keys in combineArrays', () =>
	{
		assert.throws(
			() => app.combineArrays(
				[{ id: 1, x: [2], items: undefined }],
				'items',
				['x']
			),
			/key|collision|exists/i
		);
	});

	it('should reject existing undefined keys in separateArrays', () =>
	{
		assert.throws(
			() => app.separateArrays(
				[{ id: 1, items: [{ x: 2 }], same: undefined }],
				'items',
				['x'],
				['same']
			),
			/key|collision|exists/i
		);
	});

	it('should reject short rows instead of losing values', () =>
	{
		assert.throws(
			() => app.csvToObj('a,b,c\n,x\n'),
			/row|field|column|columns/i
		);
	});

	it('should reject scalar and array shape mismatches in objToCsv', () =>
	{
		assert.throws(
			() => app.objToCsv([{ id: 1, x: 3 }, { id: 2, x: [2] }]),
			/array|shape|consistent|type/i
		);
		assert.throws(
			() => app.objToCsv([{ id: 1, x: [2] }, { id: 2, x: 3 }]),
			/array|shape|consistent|type/i
		);
	});

	it('should not emit a blank data row for empty arrays in objToCsv', () =>
	{
		assert.strictEqual(app.objToCsv([{ id: 1, x: [] }]), 'id,x\n');
	});
});
