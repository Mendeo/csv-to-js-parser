/*
The MIT License (MIT)

Copyright (c) Aleksandr Meniailo (Александр Меняйло), Mendeo 2024 (deorathemen@gmail.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

'use strict';
/**
 * Converting CSV data to an array of JavaScript objects.
 * The delimiter and description parameters can be provided in either order.
 * @param {string} data - csv table as a string
 * @param {string} [param1=','] - input data column delimiter
 * @param {object} [param2={columnName1 : { type: 'string', 'group': 1 }, columnName2 : { type: 'string', 'group': 1 }, ...}] - description
 * @param {...object} param2.columnName - the name of this property must match the column header in the input data.
 * @param {string} param2.columnName.type - describes the type of column values. Three options are supported: "number", "string" and "boolean".
 * @param {number} param2.columnName.group - the order of grouping. Must be set only for columns that need to be grouped. There must be at least one such column. The values of this property indicate the order in which the columns should be grouped. For example, columns with "group: 1" are grouped first, then columns with "group: 2" are grouped inside the first grouping and so on. You can think of the group property in the same way as a "Group By" construct in SQL.
 * @returns {Array.<object>}
 */
module.exports.csvToObj = function(data, param1, param2)
{
	if (typeof data !== 'string' ||
		(typeof param1 === 'object' && typeof param2 === 'object') ||
		(typeof param1 === 'string' && typeof param2 === 'string') ||
		(param1 && (typeof param1 !== 'object' && typeof param1 !== 'string')) ||
		(param2 && (typeof param2 !== 'object' && typeof param2 !== 'string')))
	{
		throw new Error('Invalid parameters.');
	}

	let description;
	let delimiter;
	if (param1 || param2)
	{
		if (param1)
		{
			if (typeof param1 === 'string')
			{
				delimiter = param1;
			}
			else
			{
				description = param1;
			}
		}
		if (param2)
		{
			if (typeof param2 === 'string')
			{
				delimiter = param2;
			}
			else
			{
				description = param2;
			}
		}
	}

	if (!delimiter) delimiter = ',';
	if (delimiter.length !== 1) throw new Error('The column delimiter must be a single character.');

	const parsedData = splitTiaQuotes(data, delimiter);
	const header = parsedData[0];
	{
		const headerSet = new Set(header);
		if (headerSet.size !== header.length) throw new Error('Column names in the header must be unique.');
		if (headerSet.has('__proto__')) throw new Error('The name "__proto__" is reserved and cannot be used as a column name.');
		headerSet.clear();
	}

	data = parsedData[1];
	if (data.length === 0) return [];

	// Make the default description.
	if (!description)
	{
		description = {};
		for (let key of header)
		{
			description[key] = { type: 'string', group: 1 };
		}
	}

	let constantsIndexes = {};
	let constantOrder = [];
	let arraysIndexes = {};
	let flag = true;

	for (let key in description)
	{
		let index = header.indexOf(key, 0);
		if (index === -1) throw new Error('Cannot find the specified fields in the header.');
		if (Number(description[key].group) > 0)
		{
			flag = false;
			constantsIndexes[key] = index;
			constantOrder.push({ group: description[key].group, key: key });
		}
		else
		{
			arraysIndexes[key] = index;
		}
	}
	if (flag) throw new Error('You must specify at least one group field.');
	// Sort data by groups and split by all constant columns.
	{
		function compare(a, b)
		{
			if (a > b) return 1;
			if (a === b) return 0;
			return -1;
		}
		function compareObjectArray(key, type)
		{
			return function(a, b)
			{
				a = convertToType(a[key], type);
				b = convertToType(b[key], type);
				return compare(a, b);
			};
		}
		// Sort constantOrder.
		constantOrder = constantOrder.sort(compareObjectArray('group', 'number'));
		data = [data];
		for (let i = 0; i < constantOrder.length; i++)
		{
			let auxArr = [];
			for (let j = 0; j < data.length; j++)
			{
				const constantOrderType = description[constantOrder[i].key].type;
				const constantOrderIndex = constantsIndexes[constantOrder[i].key];
				data[j] = data[j].sort(compareObjectArray(constantOrderIndex, constantOrderType));
				auxArr.push(split(data[j], constantOrderIndex, constantOrderType));
			}
			data = arrayConcat(auxArr);
		}
		function arrayConcat(data) // Concatenate the arrays into one array.
		{
			let out = [];
			for (let i = 0; i < data.length; i++)
			{
				for (let j = 0; j < data[i].length; j++)
				{
					out.push(data[i][j]);
				}
			}
			return out;
		}
		function split(data, columnIndex, columnType) // Split the array into blocks with equal values in the specified column.
		{
			let out = [];
			let flag = true;
			let index = 0;
			let row = getRow(0);
			let keyValue = convertToType(row[columnIndex], columnType);
			let keyValueOld = keyValue;

			while (flag)
			{
				let auxArr = [];
				while (keyValue === keyValueOld)
				{
					auxArr.push(row);
					index++;
					if (index === data.length || !data[index])
					{
						flag = false;
						break;
					}
					row = getRow(index);
					keyValue = convertToType(row[columnIndex], columnType);
				}
				out.push(auxArr);
				if (flag) keyValueOld = keyValue;
			}
			return out;

			function getRow(index)
			{
				const row = data[index];
				if (row.length < header.length)
				{
					const emptyRow = new Array(header.length);
					for (let i = 0; i < emptyRow.length; i++)
					{
						emptyRow[i] = '';
					}
					return emptyRow;
				}
				return row;
			}
		}
	}

	let out = [];

	if (Object.keys(arraysIndexes).length) // If there are no group columns, create array properties for each object. Otherwise, put equal rows into separate objects.
	{
		for (let i = 0; i < data.length; i++)
		{
			let obj = {};
			for (let key in constantsIndexes)
			{
				let value = data[i][0][constantsIndexes[key]];
				obj[key] = convertToType(value, description[key].type);
			}
			for (let key in arraysIndexes)
			{
				obj[key] = new Array(data[i].length);
			}
			for (let j = 0; j < data[i].length; j++)
			{
				for (let key in arraysIndexes)
				{
					let value = data[i][j][arraysIndexes[key]];
					obj[key][j] = convertToType(value, description[key].type);
				}
			}
			out.push(obj);
		}
	}
	else
	{
		for (let i = 0; i < data.length; i++)
		{
			for (let j = 0; j < data[i].length; j++)
			{
				let obj = {};
				for (let key in constantsIndexes)
				{
					let value = data[i][j][constantsIndexes[key]];
					obj[key] = convertToType(value, description[key].type);
				}
				out.push(obj);
			}
		}
	}
	return out;

	function convertToType(value, type)
	{
		if (value === '') return null;
		switch(type.toLowerCase())
		{
		case 'string':
			return String(value);
		case 'number':
		{
			const v = Number(value);
			if (isNaN(v) || !isFinite(v))
			{
				throw new Error(`Cannot convert "${value}" to a number.`);
			}
			return v;
		}
		case 'boolean':
		{
			const v = value.toLowerCase();
			if (v === 'true')
			{
				return true;
			}
			else if(v === 'false')
			{
				return false;
			}
			else
			{
				throw new Error(`Cannot convert "${value}" to a boolean.`);
			}
		}
		default:
			throw new Error('Invalid column type.');
		}
	}
	// Split by delimiter, taking double quotes into account according to RFC 4180.
	function splitTiaQuotes(data, delimiter)
	{
		const dataArray = [];
		let header = null;
		let rowArray = [];
		let dataIndex = 0;
		let qPlaceOpen = 0;
		let dOrnPlace = 0;
		let dPlace = 0;
		let rnPlace = 0;
		let qPlaceClosed = -1;
		let hasNotSpaceSymbolAfterClosingQuotes;
		let lastQuotedRow = -1; // Required to prevent this row from being deleted.
		const nonClosedQuoteErrorMessage = 'An unclosed double quote (") is not allowed in a CSV field according to RFC 4180. To escape a double quote within a quoted field, use "" (two double quotes).';
		for (;;)
		{
			if (dPlace >= 0 && dPlace <= dOrnPlace) dPlace = data.indexOf(delimiter, dataIndex);
			if (rnPlace >= 0 && rnPlace <= dOrnPlace) rnPlace = data.indexOf('\n', dataIndex);
			set_dOrnPlace();
			if (qPlaceOpen !== -1 && ((dOrnPlace >= 0 && qPlaceOpen <= dOrnPlace) || dOrnPlace === -1))
			{
				qPlaceOpen = data.indexOf('"', dataIndex);
				qPlaceClosed = qPlaceOpen === -1 ? -1 : data.indexOf('"', qPlaceOpen + 1);
			}
			if (dOrnPlace === -1) // Last field.
			{
				if (qPlaceOpen === -1) // Last field without quotes.
				{
					rowArray.push(data.slice(dataIndex, data.length));
					addRowToArray();
					break;
				}
				else if(qPlaceClosed > qPlaceOpen) // The last field has more than one quote.
				{
					while (data[qPlaceClosed + 1] === '"') // qPlaceClosed refers to the closing quote character.
					{
						qPlaceClosed = data.indexOf('"', qPlaceClosed + 2);
					}
					hasNotSpaceSymbolAfterClosingQuotes = false;
					for (let i = qPlaceClosed + 1; i < data.length; i++) // After the closing quote and before the delimiter, there are no space characters.
					{
						if (data[i] !== ' ')
						{
							hasNotSpaceSymbolAfterClosingQuotes = true;
							break;
						}
					}
					if (hasNotSpaceSymbolAfterClosingQuotes)
					{
						rowArray.push(data.slice(dataIndex, data.length));
					}
					else
					{
						rowArray.push(data.slice(qPlaceOpen + 1, qPlaceClosed).replace(/""/g, '"'));
					}
					addRowToArray(true);
					break;
				}
				else // The last field has only one quote.
				{
					if (qPlaceOpen === dataIndex || qPlaceOpen === data.length - 1) throw new Error(nonClosedQuoteErrorMessage); // If a quote opens at the end of the field.
					rowArray.push(data.slice(dataIndex, data.length));
					addRowToArray();
					break;
				}
			}
			else if (qPlaceOpen === -1) // No quotes in the field;
			{
				addFieldWithNoQuotes();
				dataIndex = dOrnPlace + 1;
				addRowToArray();
			}
			else if (qPlaceOpen < dOrnPlace) // The field has quotes.
			{
				let fieldStartsFromQuote;
				if (qPlaceOpen === dataIndex)
				{
					fieldStartsFromQuote = true;
				}
				else
				{
					fieldStartsFromQuote = true;
					for (let i = dataIndex; i < qPlaceOpen; i++)
					{
						if (data[i] !== ' ')
						{
							fieldStartsFromQuote = false;
							break;
						}
					}
				}
				if (fieldStartsFromQuote) // The field starts with a quote.
				{
					for (;;)
					{
						if (data[qPlaceClosed + 1] === '"') // qPlaceClosed refers to the closing quote character.
						{
							qPlaceClosed = data.indexOf('"', qPlaceClosed + 2);
						}
						else
						{
							if (dOrnPlace < qPlaceClosed) // dOrnPlace refers to the delimiter in the escaped field, for example ""aa, aa.
							{
								if (dPlace < qPlaceClosed) dPlace = data.indexOf(delimiter, qPlaceClosed + 1);
								if (rnPlace < qPlaceClosed) rnPlace = data.indexOf('\n', qPlaceClosed + 1);
								set_dOrnPlace();
							}
							break;
						}
					}
					if (qPlaceClosed === -1 || (dOrnPlace > 0 && qPlaceClosed > dOrnPlace)) throw new Error(nonClosedQuoteErrorMessage); // If a quote opens at the start of the field but is not closed.
					hasNotSpaceSymbolAfterClosingQuotes = false;
					for (let i = qPlaceClosed + 1; i < dOrnPlace; i++) // After the closing quote and before the delimiter, there are no space characters.
					{
						let s = data[i];
						if (!(s === ' ' || s === '\r'))
						{
							hasNotSpaceSymbolAfterClosingQuotes = true;
							break;
						}
					}
					if (hasNotSpaceSymbolAfterClosingQuotes)
					{
						if (dOrnPlace > 0 && qPlaceClosed + 1 !== dOrnPlace) throw new Error(nonClosedQuoteErrorMessage); // If a quote opens at the start of the field but is not closed.
						rowArray.push(data.slice(dataIndex, dOrnPlace));
					}
					else
					{
						rowArray.push(data.slice(qPlaceOpen + 1, qPlaceClosed).replace(/""/g, '"'));
					}
					dataIndex = dOrnPlace + 1;
					addRowToArray(true);
					if (dOrnPlace === -1) break; // It was last field;
				}
				else // The field has quotes but does not start with a quote.
				{
					if ((dPlace > 0 && qPlaceOpen === dPlace - 1) || qPlaceOpen === rnPlace - (data[rnPlace - 1] === '\r' ? 2 : 1)) throw new Error(nonClosedQuoteErrorMessage); // If a quote opens at the end of the field.
					addFieldWithNoQuotes();
					dataIndex = dOrnPlace + 1;
					addRowToArray();
				}
			}
			else // No quotes in the field.
			{
				addFieldWithNoQuotes();
				dataIndex = dOrnPlace + 1;
				addRowToArray();
			}
		}
		// Delete trailing empty rows.
		{
			let i = dataArray.length - 1;
			while (i >= 0 && i > lastQuotedRow && dataArray[i].length === 1 && dataArray[i][0] === '')
			{
				dataArray.pop();
				i--;
			}
		}
		return [header, dataArray];

		function addFieldWithNoQuotes()
		{
			if (dOrnPlace === rnPlace && data[dOrnPlace - 1] === '\r')
			{
				rowArray.push(data.slice(dataIndex, dOrnPlace - 1));
			}
			else
			{
				rowArray.push(data.slice(dataIndex, dOrnPlace));
			}
		}

		function addRowToArray(isQuotedRow)
		{
			if (dOrnPlace === rnPlace)
			{
				if (header === null)
				{
					header = rowArray;
				}
				else
				{
					dataArray.push(rowArray);
					if (rowArray.length < header.length && (rowArray.length > 1 || (rowArray.length === 1 && rowArray[0] !== ''))) throw new Error('At least one row has fewer columns than the header.');
					if (rowArray.length > header.length) throw new Error('At least one row has more columns than the header.');
					if (isQuotedRow) lastQuotedRow = dataArray.length - 1;
				}
				rowArray = [];
			}
		}

		function set_dOrnPlace()
		{
			if (dPlace === -1)
			{
				dOrnPlace = rnPlace;
			}
			else if (rnPlace === -1)
			{
				dOrnPlace = dPlace;
			}
			else if (rnPlace < dPlace)
			{
				dOrnPlace = rnPlace;
			}
			else
			{
				dOrnPlace = dPlace;
			}
		}
	}
};

/**
 * Convert an array of objects produced by csvToObj back to CSV text format.
 * @param {Array.<object>} obj - input array of objects (the format must match the one returned by csvToObj).
 * @param {string} [delimiter=','] - column delimiter in the output table. If not specified, then the default is comma ",".
 * @param {string} [rowDelimiter='\n'] - row separator. If not specified, then the default is "LF" (\n). For Windows, it is reasonable to specify the "CRLF" delimiter (\r\n).
 * @returns {string}
 */
module.exports.objToCsv = function(obj, delimiter, rowDelimiter)
{
	if (!Array.isArray(obj)) throw new Error('obj must be an array.');
	if (!obj[0]) throw new Error('obj must contain at least one object.');
	if (!delimiter) delimiter = ',';
	if (delimiter.length !== 1) throw new Error('The column delimiter must be a single character.');
	if (!rowDelimiter)
	{
		rowDelimiter = '\n';
	}
	else if (rowDelimiter.toLowerCase() === 'lf')
	{
		rowDelimiter = '\n';
	}
	else if (rowDelimiter.toLowerCase() === 'crlf')
	{
		rowDelimiter = '\r\n';
	}
	let out = '';
	let keys = []; // Save the key order.
	for (let key in obj[0]) keys.push(key);
	let isConstant = new Array(keys.length);
	for (let i = 0; i < keys.length; i++)
	{
		out += needQuotesCheck(keys[i].toString());
		if (i !== keys.length - 1) out += delimiter;
		isConstant[i] = !Array.isArray(obj[0][keys[i]]);
	}
	out += rowDelimiter;
	// Body.
	for (let elem of obj)
	{
		if (Object.keys(elem).length !== keys.length) throw new Error('Every element of obj must have the same properties; found an inconsistent object shape.');
		let arrayLength = -1;
		for (let i = 0; i < keys.length; i++)
		{
			if (elem[keys[i]] === undefined) throw new Error(`Cannot find "${keys[i]}" in an element of obj; object shapes are inconsistent.`);
			if ((Array.isArray(elem[keys[i]]) && isConstant[i]) || (!Array.isArray(elem[keys[i]]) && !isConstant[i])) throw new Error(`The shape of "${keys[i]}" is inconsistent: expected ${isConstant[i] ? 'a scalar value' : 'an array'} in every element of obj.`);
			if (!isConstant[i])
			{
				let ln = elem[keys[i]].length;
				if (arrayLength === -1)
				{
					arrayLength = ln;
				}
				else if (arrayLength !== ln)
				{
					throw new Error('All array properties in an element of obj must have the same length.');
				}
			}
		}
		// Fill rows.
		if (arrayLength > 0) // Have array properties.
		{
			for (let i = 0; i < arrayLength; i++)
			{
				for (let j = 0; j < keys.length; j++)
				{
					if (isConstant[j])
					{
						let val = elem[keys[j]];
						if (val !== null) out += needQuotesCheck(val.toString());
					}
					else
					{
						let val = elem[keys[j]][i];
						if (val !== null) out += needQuotesCheck(val.toString());
					}
					if (j !== keys.length - 1) out += delimiter;
				}
				out += rowDelimiter;
			}
		}
		else
		{
			for (let i = 0; i < keys.length; i++)
			{
				let val = elem[keys[i]];
				if (val !== null) out += needQuotesCheck(val.toString());
				if (i !== keys.length - 1) out += delimiter;
			}
			out += rowDelimiter;
		}
	}
	return out;

	function needQuotesCheck(val)
	{
		if (val.indexOf('"') === -1)
		{
			if (val.indexOf(delimiter) === -1 && val.indexOf('\n') === -1 && val.indexOf('\r') === -1)  return val;
		}
		else
		{
			val = val.replace(/"/g, '""');
		}
		return `"${val}"`;
	}
};

function combineArraysAndSeparateArraysCommonReturns_newArrayKeys(obj, newArrayKeys, arrayKeys)
{
	if (!Array.isArray(obj)) throw new Error('Object is not an array.');
	if (!obj[0]) throw new Error('obj must contain at least one object.');
	if (newArrayKeys !== undefined)
	{
		if (newArrayKeys.length !== arrayKeys.length) throw new Error('Parameters "arrayKeys" and "newArrayKeys" must have the same length.');
		const newArrayKeysSet = new Set(newArrayKeys);
		if (newArrayKeys.length !== newArrayKeysSet.size) throw new Error('The values in "newArrayKeys" must be unique.');
	}
	else
	{
		newArrayKeys = arrayKeys;
	}
	return newArrayKeys;
}

/**
 * In the objects returned by csvToObj, properties for non-grouped columns contain arrays of the same length. Use combineArrays to convert these arrays into a single array of objects, which may be a more natural representation of the data in JavaScript.
 * @param {Array.<object>} obj - input array of objects (usually returned by csvToObj)
 * @param {string} newKey - the name of the property in which the arrays will be combined
 * @param {Array.<string>} arrayKeys - the names of the array properties in each input object
 * @param {Array.<string>} [newArrayKeys] - if specified, names of the corresponding output properties; if omitted, arrayKeys are used
 * @returns {Array.<object>}
 */
module.exports.combineArrays = function(obj, newKey, arrayKeys, newArrayKeys)
{
	newArrayKeys = combineArraysAndSeparateArraysCommonReturns_newArrayKeys(obj, newArrayKeys, arrayKeys);
	const out = new Array(obj.length);
	for (let index = 0; index < out.length; index++)
	{
		out[index] = {};
		const elem = obj[index];
		if (Object.hasOwn(elem, newKey)) throw new Error(`Cannot use newKey "${newKey}": an element of obj already has this property.`);
		if (!Array.isArray(elem[arrayKeys[0]])) throw new Error('The specified property must be an array.');
		let newKeyObj = new Array(elem[arrayKeys[0]].length);
		for (let i = 0; i < newKeyObj.length; i++) newKeyObj[i] = {};
		for (let keyIndex = 0; keyIndex < arrayKeys.length; keyIndex++)
		{
			let key = arrayKeys[keyIndex];
			let newKey = newArrayKeys[keyIndex];
			let arr = elem[key];
			if (keyIndex > 0)
			{
				if (!Array.isArray(arr)) throw new Error('The specified property must be an array.');
				if (arr.length !== newKeyObj.length) throw new Error('Arrays must have the same length.');
			}
			for(let i = 0; i < arr.length; i++)	newKeyObj[i][newKey] = arr[i];
		}
		out[index][newKey] = newKeyObj;
		for (let key in elem)
		{
			if (!arrayKeys.includes(key)) out[index][key] = elem[key];
		}
	}
	return out;
};

/**
 * Convert the result of combineArrays into an object with separate arrays.
 * @param {Array.<object>} obj - input array of objects (usually returned by combineArrays)
 * @param {string} objArrayKey - name of the property where the arrays are combined
 * @param {Array.<string>} arrayKeys - names of properties inside each object of the array to convert into separate arrays
 * @param {Array.<string>} [newArrayKeys] - if specified, names of the corresponding output properties; if omitted, arrayKeys are used
 * @returns {Array.<object>}
 */
module.exports.separateArrays = function(obj, objArrayKey, arrayKeys, newArrayKeys)
{
	newArrayKeys = combineArraysAndSeparateArraysCommonReturns_newArrayKeys(obj, newArrayKeys, arrayKeys);
	const out = new Array(obj.length);
	for (let index = 0; index < out.length; index++)
	{
		out[index] = {};
		const elem = obj[index];
		const objArray = elem[objArrayKey];
		if (!Array.isArray(objArray)) throw new Error('The specified property must be an array.');
		for (let keyIndex = 0; keyIndex < arrayKeys.length; keyIndex++)
		{
			if (Object.hasOwn(elem, newArrayKeys[keyIndex])) throw new Error(`Cannot use "${newArrayKeys[keyIndex]}" as a new array key because it already exists in an element of obj.`);
			const newObjArray = new Array(objArray.length);
			out[index][newArrayKeys[keyIndex]] = newObjArray;
			for (let i = 0; i < objArray.length; i++)
			{
				newObjArray[i] = objArray[i][arrayKeys[keyIndex]];
			}
		}
		for (let key in elem)
		{
			if (key !== objArrayKey) out[index][key] = elem[key];
		}
	}
	return out;
};
