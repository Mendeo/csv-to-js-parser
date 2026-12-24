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
 * Converting csv data to an array of JavaScript objects.
 * The delimeter and description parameters can be set in a different order: first description, then delimeter.
 * @param {string} data - csv table as a string
 * @param {string} [param1=','] - input data column delimeter
 * @param {object} [param2={columnName1 : { type: 'string', 'group': 1 }, columnName2 : { type: 'string', 'group': 1 }, ...}] - description
 * @param {...object} param2.columnName - the name of this property must match the column header in the input data.
 * @param {string} param2.columnName.type - describes the type of column values. Three options are supported: "number", "string" and "boolean".
 * @param {number} param2.columnName.group - the order of grouping. Have to be set only for the columns that need to be grouped. There must be at least one such column. The values of this property indicate the order in which the columns should be grouped. For example columns with "group: 1" are grouped first, then columns with "group: 2" are grouped inside the first grouping and so on. You can perceive the group property in the same way as a "Group By" construct in SQL.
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
		throw new Error('Incorrect parameters');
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

	const dataSplited = splitTiaQuotes(data, delimiter);
	let header = dataSplited[0];
	for (let i = 0; i < header.length; i++)
	{
		if (i <= header.length - 2 && header[i] === header[i + 1]) throw new Error('Column names in the header must not be repeated');
		if (header[i] === '__proto__') throw new Error('"__proto__" is a reserved name, so it cannot be used as a column name.');
	}
	data = dataSplited[1];
	if (data.length === 0) return [];

	//Making default description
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
		if (index === -1) throw new Error('Can\'t find selected fields in the header');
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
	if (flag) throw new Error('You have to specify at least one group field!');
	//Sorting data by groups and spliting by all constants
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
		//Sorting constantOrder
		constantOrder = constantOrder.sort(compareObjectArray('group', 'number'));
		data = [data];
		for (let i = 0; i < constantOrder.length; i++)
		{
			let auxArr = [];
			for (let j = 0; j < data.length; j++)
			{
				const constantOrderType = description[constantOrder[i].key].type;
				const constantOredrIndex = constantsIndexes[constantOrder[i].key];
				data[j] = data[j].sort(compareObjectArray(constantOredrIndex, constantOrderType));
				auxArr.push(split(data[j], constantOredrIndex, constantOrderType));
			}
			data = arrayConcat(auxArr);
		}
		function arrayConcat(data) //Concat arrays of arrays into one array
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
		function split(data, columnIndex, columnType) //Splits array to blocks with equal values in specified column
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

	if (Object.keys(arraysIndexes).length) //If we don't have group columns then we need create arrays in every object. Else we need put equal rows to separate objects.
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
				throw new Error(`Can't convert to number ("${value}" value).`);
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
				throw new Error(`Can't convert to boolean ("${value} "value)`);
			}
		}
		default:
			throw new Error('Type is incorrect');
		}
	}
	//Split by delimiter, taking into account double quotes according to rfc4180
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
		let lastQutedRow = -1; //This is required for this row is not to be deleted.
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
			if (dOrnPlace === -1) //last field
			{
				if (qPlaceOpen === -1) //last field without quotes
				{
					rowArray.push(data.slice(dataIndex, data.length));
					addRowToArray();
					break;
				}
				else if(qPlaceClosed > qPlaceOpen) //last field has more then one quotes
				{
					while (data[qPlaceClosed + 1] === '"') //qPlaceClosed refer to escape symbol of "
					{
						qPlaceClosed = data.indexOf('"', qPlaceClosed + 2);
					}
					hasNotSpaceSymbolAfterClosingQuotes = false;
					for (let i = qPlaceClosed + 1; i < data.length; i++) //After closing quotes and before delimiter we don't have space symbols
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
				else //last field has only one qoute
				{
					rowArray.push(data.slice(dataIndex, data.length));
					addRowToArray();
					break;
				}
			}
			else if (qPlaceOpen === -1) //no quotes in field;
			{
				addFieldWithNoQuotes();
				dataIndex = dOrnPlace + 1;
				addRowToArray();
			}
			else if (qPlaceOpen < dOrnPlace) //field has quotes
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
				if (fieldStartsFromQuote) //field starts from quote
				{
					for (;;)
					{
						if (data[qPlaceClosed + 1] === '"') //qPlaceClosed refer to escape symbol of "
						{
							qPlaceClosed = data.indexOf('"', qPlaceClosed + 2);
						}
						else
						{
							if (dOrnPlace < qPlaceClosed) //dOrnPlace refer to delimiter into escaped field, for example ""aa, aa
							{
								if (dPlace < qPlaceClosed) dPlace = data.indexOf(delimiter, qPlaceClosed + 1);
								if (rnPlace < qPlaceClosed) rnPlace = data.indexOf('\n', qPlaceClosed + 1);
								set_dOrnPlace();
							}
							break;
						}
					}
					hasNotSpaceSymbolAfterClosingQuotes = false;
					for (let i = qPlaceClosed + 1; i < dOrnPlace; i++) //After closing quotes and before delimiter we don't have space symbols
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
						rowArray.push(data.slice(dataIndex, dOrnPlace));
					}
					else
					{
						rowArray.push(data.slice(qPlaceOpen + 1, qPlaceClosed).replace(/""/g, '"'));
					}
					dataIndex = dOrnPlace + 1;
					addRowToArray(true);
				}
				else //field has quotes but does not start from quote
				{
					addFieldWithNoQuotes();
					dataIndex = dOrnPlace + 1;
					addRowToArray();
				}
			}
			else //no quotes in the field
			{
				addFieldWithNoQuotes();
				dataIndex = dOrnPlace + 1;
				addRowToArray();
			}
		}
		//Deleting last empty rows
		{
			let i = dataArray.length - 1;
			while (i >= 0 && i > lastQutedRow && dataArray[i].length === 1 && dataArray[i][0] === '')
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

		function addRowToArray(itIsQuotedRow)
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
					if (rowArray.length < header.length && rowArray[0] !== '') throw new Error('Not enough columns in at least one row.');
					if (rowArray.length > header.length) throw new Error('At least one row has more columns than the header.');
					if (itIsQuotedRow) lastQutedRow = dataArray.length - 1;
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
 * Reverse convert an array of objects from csvToObj to CSV text format.
 * @param {Array.<object>} obj - input array of objects (the format must match the one returned by csvToObj).
 * @param {string} [delimiter=','] - column delimiter in the output table. If not specified, then the default is comma ",".
 * @param {string} [rowDelimiter='\n'] - rows separator. If not specified, then the default is "LF" (\n). For windows, it is reasonable to specify the "CRLF" delimiter (\r\n).
 * @returns {string}
 */
module.exports.objToCsv = function(obj, delimiter, rowDelimiter)
{
	if (!Array.isArray(obj)) throw new Error('Object is not an array');
	if (!obj[0]) throw new Error('Object error');
	if (!delimiter) delimiter = ',';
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
	let keys = []; //Saving keys order
	for (let key in obj[0]) keys.push(key);
	let isConstant = new Array(keys.length);
	for (let i = 0; i < keys.length; i++)
	{
		out += needQuotesCheck(keys[i].toString());
		if (i !== keys.length - 1) out += delimiter;
		isConstant[i] = !Array.isArray(obj[0][keys[i]]);
	}
	out += rowDelimiter;
	//Body
	for (let elem of obj)
	{
		if (Object.keys(elem).length !== keys.length) throw new Error('There is an element of obj with some extra property, so obj array has inconsistent shape.');
		//Get max length of val arrays
		let arrayLength = -1;
		for (let i = 0; i < keys.length; i++)
		{
			if (elem[keys[i]] === undefined) throw new Error(`Can't find "${keys[i]}" in obj element, so obj shape is inconsitent.`);
			if (!isConstant[i])
			{
				let ln = elem[keys[i]].length;
				if (arrayLength === -1)
				{
					arrayLength = ln;
				}
				else if (arrayLength !== ln)
				{
					throw new Error('Array length in the array properties in obj element must be the same.');
				}
			}
		}
		//Filling rows
		if (arrayLength > 0) //have array properties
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

/**
 * In the objects that the csvToObj function returns, the properties that are responsible for non-grouped columns contain arrays of the same length. Using the combineArrays function, you can convert these arrays to a single array of objects, which in some cases may be a more natural representation of data in JavaScript.
 * @param {Array.<object>} obj - input object (usually from csvToObj)
 * @param {string} newKey - the name of the property in which the arrays will be combined
 * @param {Array.<string>} arrayKeys - the names of the properties in the input object that are arrays
 * @param {Array.<string>} [newArrayKeys] - if specified: the names of properties that override properties from arrayKeys, i.e. the output object will have newArrayKeys properties instead of arrayKeys properties
 * @returns {Array.<object>}
 */
module.exports.combineArrays = function(obj, newKey, arrayKeys, newArrayKeys)
{
	if (!newArrayKeys) newArrayKeys = arrayKeys;
	if (newArrayKeys.length !== arrayKeys.length) throw new Error('Parameters "arrayKeys" and "newArrayKeys" should have same length');
	if (!Array.isArray(obj)) throw new Error('Object is not array');
	if (!obj[0]) throw new Error('Object error');
	const out = new Array(obj.length);
	for (let index = 0; index < out.length; index++)
	{
		out[index] = {};
		const elem = obj[index];
		if (elem[newKey] !== undefined) throw new Error(`The newKey value = "${newKey}" can't be used, because obj element already has such property`);
		if (!Array.isArray(elem[arrayKeys[0]])) throw new Error('Object array property is not array');
		let newKeyObj = new Array(elem[arrayKeys[0]].length);
		for (let i = 0; i < newKeyObj.length; i++) newKeyObj[i] = {};
		for (let keyIndex = 0; keyIndex < arrayKeys.length; keyIndex++)
		{
			let key = arrayKeys[keyIndex];
			let newKey = newArrayKeys[keyIndex];
			let arr = elem[key];
			if (keyIndex > 0)
			{
				if (!Array.isArray(arr)) throw new Error('Object array property is not array');
				if (arr.length !== newKeyObj.length) throw new Error('Arrays have different lengths');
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
 * Reverse conversion result from combineArrays to an object with separate arrays
 * @param {Array.<object>} obj - input object (usually from combineArrays)
 * @param {string} objArrayKey - name of the property where the arrays are combined
 * @param {string} arrayKeys - names of properties in the input object to convert it to separate arrays
 * @param {Array.<string>} [newArrayKeys] - if specified, the names of properties that override properties from arrayKeys, i.e. the output object will have newArrayKeys properties instead of arrayKeys properties
 * @returns {Array.<object>}
 */
module.exports.separateArrays = function(obj, objArrayKey, arrayKeys, newArrayKeys)
{
	if (!newArrayKeys) newArrayKeys = arrayKeys;
	if (newArrayKeys.length !== arrayKeys.length) throw new Error('Parameters "arrayKeys" and "newArrayKeys" should have same length');
	if (!Array.isArray(obj)) throw new Error('Object is not array');
	if (!obj[0]) throw new Error('Object error');
	const out = new Array(obj.length);
	for (let index = 0; index < out.length; index++)
	{
		out[index] = {};
		const elem = obj[index];
		const objArray = elem[objArrayKey];
		if (!Array.isArray(objArray)) throw new Error('Object array property is not array');
		for (let keyIndex = 0; keyIndex < arrayKeys.length; keyIndex++)
		{
			if (elem[newArrayKeys[keyIndex]] !== undefined) throw new Error(`The newArrayKeys array has element named "${newArrayKeys[keyIndex]}", but this property name alredy exists in obj element, so there is collision.`);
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
