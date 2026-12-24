'use strict';
const app = require('../../app');
const assert = require('node:assert/strict');

describe('LLM: Regression tests for README behavior', () =>
{
	it('should group rows by converted numeric values', () =>
	{
		const csv = 'id;value\n01;a\n1;b\n';
		const description =
		{
			id: { type: 'number', group: 1 },
			value: { type: 'string' }
		};
		const result = app.csvToObj(csv, ';', description);

		assert.strictEqual(result.length, 1);
		assert.strictEqual(result[0].id, 1);
		assert.deepStrictEqual(result[0].value.slice().sort(), ['a', 'b']);
	});

	it('should group rows by converted boolean values', () =>
	{
		const csv = 'id;value\ntrue;a\nTRUE;b\n';
		const description =
		{
			id: { type: 'boolean', group: 1 },
			value: { type: 'string' }
		};
		const result = app.csvToObj(csv, ';', description);

		assert.strictEqual(result.length, 1);
		assert.strictEqual(result[0].id, true);
		assert.deepStrictEqual(result[0].value.slice().sort(), ['a', 'b']);
	});

	it('should preserve carriage returns through CSV round trip', () =>
	{
		const source = 'a,b\r\nok,"x\r"\r\n';
		const objects = app.csvToObj(source);

		assert.deepStrictEqual(objects, [{ a: 'ok', b: 'x\r' }]);
		const csv = app.objToCsv(objects);
		assert.deepStrictEqual(app.csvToObj(csv), objects);
	});

	it('should use arrays and nested keys in array conversion helpers', () =>
	{
		const source = [{ id: 1, product: ['book'], price: [10] }];
		const combined = app.combineArrays(source, 'items', ['product', 'price'], ['name', 'cost']);

		assert.deepStrictEqual(combined, [
			{ items: [{ name: 'book', cost: 10 }], id: 1 }
		]);

		const separated = app.separateArrays(combined, 'items', ['name', 'cost'], ['product', 'price']);
		assert.deepStrictEqual(separated, [
			{ product: ['book'], price: [10], id: 1 }
		]);

		assert.throws(() => app.combineArrays({}, 'items', ['product']), /Object is not an array/);
		assert.throws(() => app.separateArrays({}, 'items', ['name']), /Object is not an array/);
	});
});