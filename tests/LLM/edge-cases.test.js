'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const app = require('../../app');

describe('LLM: Input validation and edge-case regressions', () =>
{
	it('should reject NaN in a group field without hanging', () =>
	{
		const appPath = require.resolve('../../app');
		const script = `
const app = require(${JSON.stringify(appPath)});
const csv = ['id,value', 'abc,x', ''].join(String.fromCharCode(10));
try {
	app.csvToObj(csv, {
		id: { type: 'number', group: 1 },
		value: { type: 'string' }
	});
	console.log('NO_ERROR');
} catch (error) {
	console.log(error.message);
}
`;
		const result = spawnSync(process.execPath, ['-e', script], {
			encoding: 'utf8',
			timeout: 1000
		});

		assert.ifError(result.error);
		assert.strictEqual(result.status, 0);
		assert.ok(/number|finite|invalid/i.test(result.stdout));
	});

	it('should return an empty array for empty or header-only input', () =>
	{
		for (const csv of ['', 'a,b', 'a,b\n'])
		{
			assert.deepStrictEqual(app.csvToObj(csv), []);
		}
	});

	it('should skip blank rows between data rows', () =>
	{
		const csv = 'a,b\n1,2\n\n3,4\n';
		assert.deepStrictEqual(app.csvToObj(csv), [
			{ a: '1', b: '2' },
			{ a: '3', b: '4' }
		]);
	});

	it('should preserve a single empty quoted field', () =>
	{
		for (const csv of ['a\n""\n', 'a\n""'])
		{
			assert.deepStrictEqual(app.csvToObj(csv), [{ a: null }]);
		}
	});

	it('should reject rows with missing fields', () =>
	{
		assert.throws(
			() => app.csvToObj('a,b\n1\n'),
			/row|field|column/i
		);
	});

	it('should reject rows with extra fields', () =>
	{
		assert.throws(
			() => app.csvToObj('a,b\n1,2,3\n'),
			/row|field|column/i
		);
	});

	it('should reject an unclosed quoted field', () =>
	{
		assert.throws(
			() => app.csvToObj('a,b\n"1,2\n'),
			/quote|quoted|closed|parse/i
		);
	});

	it('should reject a multi-character delimiter', () =>
	{
		assert.throws(
			() => app.csvToObj('a||b\n1||2\n', '||'),
			/delimiter|separator|single/i
		);
	});

	it('should reject duplicate headers', () =>
	{
		assert.throws(
			() => app.csvToObj('a,a\n1,2\n'),
			/duplicate|header|column/i
		);
	});

	it('should reject unsafe prototype-like headers', () =>
	{
		assert.throws(
			() => app.csvToObj('__proto__,x\n1,2\n'),
			/unsafe|reserved|prototype/i
		);
	});

	it('should reject combineArrays key collisions', () =>
	{
		assert.throws(
			() => app.combineArrays([{ id: 1, x: [2] }], 'id', ['x']),
			/key|collision|exists/i
		);
	});

	it('should reject separateArrays output key collisions', () =>
	{
		assert.throws(
			() => app.separateArrays(
				[{ id: 1, items: [{ x: 2 }] }],
				'items',
				['x'],
				['id']
			),
			/key|collision|exists/i
		);
	});

	it('should reject inconsistent array lengths in objToCsv', () =>
	{
		assert.throws(
			() => app.objToCsv([{ id: 1, x: [2, 3], y: [4] }]),
			/array|length|same/i
		);
	});

	it('should reject inconsistent object shapes in objToCsv', () =>
	{
		assert.throws(
			() => app.objToCsv([{ id: 1 }, { id: 2, extra: 'x' }]),
			/key|shape|consistent/i
		);
	});

	it('should reject invalid numbers outside group fields', () =>
	{
		assert.throws(
			() => app.csvToObj('id,value\n1,abc\n', {
				id: { type: 'number', group: 1 },
				value: { type: 'number' }
			}),
			/number|finite|invalid/i
		);
	});
});
