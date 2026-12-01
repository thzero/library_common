import { cloneDeep as _cloneDeep, debounce as _debounce, isEqual as _isEqual, merge as _merge } from "lodash-es";
// import { v4 as uuidv4 } from 'uuid';

import IdGenerator from '@thzero/library_id_nanoid';

import Response from '../response/index.js';

// One collator for the sort helpers. localeCompare resolves the locale on
// every comparison, and a sort makes n log n of them.
const collator = new Intl.Collator();

class Utility {
	static _idGenerator = IdGenerator;

	static cloneDeep(value) {
		return _cloneDeep(value);
	}

	static correlationId() {
		return Utility.generateId();
	}

	static debounce(func, ttl) {
		return _debounce(func, ttl);
	}

	static deleteArrayById(array, id, name) {
		if (!array)
			return;
		if (!id)
			return;

		name = name ?? 'id';

		// findIndex, not map().indexOf() - the latter built a whole throwaway array
		// of every key just to locate one of them.
		const i = array.findIndex(item => item[name] === id);
		if (i === -1)
			return;
		array.splice(i, 1);
	}

	static distinctArray(array, field) {
		if (!array)
			return null;
		if (String.isNullOrEmpty(field))
			return null;

		// A Set of seen keys, not findIndex inside filter. The old form rescanned the
		// array for every element, so it was O(n squared); this is O(n). First
		// occurrence still wins, so the result order is unchanged.
		const seen = new Set();
		const results = [];
		for (const value of array) {
			const key = value[field];
			if (seen.has(key))
				continue;
			seen.add(key);
			results.push(value);
		}
		return results;
	}

	static formatUrl(url) {
		if (!(typeof url === 'string' || url instanceof String))
			return Utility.formatUrlParams(url.url, url.params);
		Utility._checkRelativeUrl(url);
		return url;
	}

	static formatUrlParams(url, params) {
		Utility._checkRelativeUrl(url);
		if (!Array.isArray(params))
			params = params ? [ params ] : [];
		// A new array. This used to unshift onto the caller's own params, so a
		// params array reused across calls grew by one url each time.
		return [ url, ...params.map(param => Utility._formatUrlParam(param)) ].join('/');
	}

	// An id generator is required. It defaults to library_id_nanoid above, and
	// setIdGenerator(null) is not supported - there is no fallback to fall back to.
	// These three used to carry a guard that was commented out with the indentation
	// left in place, so they read as guarded when they were not, and generateId's
	// own guard was pointless: the fallback it chose is one of the unguarded ones.
	static generateId() {
		return Utility._idGenerator.generateId();
	}

	static generateLongId() {
		return Utility._idGenerator.generateLongId();
	}

	static generateShortId() {
		return Utility._idGenerator.generateShortId();
	}

	static instantiate(object) {
		if (!object)
			return null;

		delete object.id;
		delete object.createdTimestamp;
		delete object.createdUserId;
		delete object.updatedUserId;
		delete object.updatedTimestamp;
		return object;
	}

	// Resolved once. NODE_ENV does not change while the process runs, and a
	// process.env read goes through a native interceptor on every access.
	static get isDev() {
		if (Utility._isDev === null) {
			let value = null;
			// process.env.NODE_ENV stays a literal expression so bundlers can replace
			// it; a typeof process check would be false in the browser before that
			try {
				value = process.env.NODE_ENV;
			}
			catch {
				value = null;
			}
			if ((typeof value !== 'string') || (value.trim() === ''))
				Utility._isDev = false;
			else {
				const env = value.trim().toLowerCase();
				Utility._isDev = ((env === 'dev') || (env === 'development'));
			}
		}
		return Utility._isDev;
	}

	static isEqual(obj1, obj2) {
		return _isEqual(obj1, obj2);
	}

	static isFunction(value) {
		return (value instanceof Function);
	}

	static isNotFunction(value) {
		return !Utility.isFunction(value);
	}

	static isNotNull(value) {
		return !Utility.isNull(value);
	}

	static isNotObject(value) {
		return !Utility.isObject(value);
	}

	static isNull(value) {
		// null or undefined, nothing else. This used to also report an empty array
		// as null, which meant isNotNull([]) was false and the helper could not be
		// used wherever a value might legitimately be an empty array.
		return (value === null) || (value === undefined);
	}

	static isObject(value) {
		return value === Object(value);
	}

	static map(obj1, obj2, resetTimestamps) {
		if (!obj1 || !obj2)
			return obj1;

		obj1.map(obj2);
		obj1.id = obj2.id;

		if (resetTimestamps) {
			obj1.createdTimestamp = obj2.createdTimestamp;
			obj1.updatedTimestamp = obj2.updatedTimestamp;
		}

		return obj1;
	}

	static merge2(x, y) {
		return _merge(x, y);
		// return Object.assign(x, y)
	}

	static merge3(x, y, z) {
		return _merge(x, y, z);
		// return Object.assign(x, y, z)
	}

	static promiseTimeout(executingPromise, ttl) {
		let id;

		// Create a promise that rejects in <ttl> milliseconds
		const timeoutPromise = new Promise((resolve, reject) => {
			id = setTimeout(() => {
				reject(Response.error(null, null, `Timed out in ${ttl}ms.`));
			}, ttl);
		});

		// A race between the timeout and the promise passed in. The timer is
		// cleared however it ends: it used to be cleared only on resolve, so every
		// rejection left it armed for the full ttl, holding the closure and, in
		// Node, the process.
		return Promise.race([
			executingPromise,
			timeoutPromise
		]).finally(() => {
			clearTimeout(id);
		});
	}

	static randomKeyGen() {
		const high = 100000000000;
		const low = 0;
		const words = globalThis.crypto.getRandomValues(new Uint32Array(2));
		const random = ((words[0] % 0x200000) * 0x100000000 + words[1]) / 0x20000000000000;
		return Math.floor(random * (high - low) + low);
	}

	static removeNulls(array) {
		if (!array || !Array.isArray(array) || array.length === 0)
			return;

		return array.filter((val) => Boolean(val));
	}

	static selectBlank(array, prompt) {
		if (!array)
			return array;

		prompt = prompt ? '<' + prompt + '>' : '';

		// One copy. slice then unshift copied the array and then shifted every
		// element along by one.
		return [ { id: null, name: prompt }, ...array ];
	}

	static setIdGenerator(generator) {
		Utility._idGenerator = generator;
	}

	static setIdGeneratorAlphabet(alphabet) {
		if (Utility._idGenerator)
			Utility._idGenerator.setAlphabet(alphabet);
	}

	static setIdGeneratorLengthLong(length) {
		if (Utility._idGenerator)
			Utility._idGenerator.setLengthLong(length);
	}

	static setIdGeneratorLengthShort(length) {
		if (Utility._idGenerator)
			Utility._idGenerator.setLengthShort(length);
	}

	static sortByName(values, ascending) {
		if (!values || !Array.isArray(values))
			return values;

		if (ascending)
			return values.sort((a, b) => Utility.sortByString(a, b, (v) => { return v ? v.name : null }));

		return values.sort((a, b) => Utility.sortByString(b, a, (v) => { return v ? v.name : null }));
	}

	static sortByNumber(a, b, field) {
		if (a && !b)
			return 1;
		if (!a && b)
			return -1;
		if (!a && !b)
			return 0;
		if (field) {
			a = field(a);
			b = field(b);
		}
		return (b - a);
	}

	static sortByNumberEx(values, field, ascending) {
		if (!values || !Array.isArray(values))
			return values;

		if (ascending)
			return values.sort((a, b) => Utility.sortByNumber(a, b, field));

		return values.sort((a, b) => Utility.sortByNumber(b, a, field));
	}

	static sortByOrder(values, ascending) {
		if (!values || !Array.isArray(values))
			return values;

		if (ascending)
			return values.sort((a, b) => Utility.sortByNumber(b, a, (v) => { return v ? v.order : null }));

		return values.sort((a, b) => Utility.sortByNumber(a, b, (v) => { return v ? v.order : null }));
	}

	static sortByString(a, b, field) {
		if (a && !b)
			return 1;
		if (!a && b)
			return -1;
		if (!a && !b)
			return 0;
		if (field) {
			a = field(a);
			b = field(b);
		}
		// One collator for the module. localeCompare resolves the locale on every
		// comparison, and a sort makes n log n of them.
		return (a && collator.compare(a, b));
	}

	static sortByTimestamp(values, ascending) {
		if (!values || !Array.isArray(values))
			return values;

		if (ascending)
			return values.sort((a, b) => Utility.sortByNumber(a, b, (v) => { return v ? v.timestamp : null }));

		return values.sort((a, b) => Utility.sortByNumber(b, a, (v) => { return v ? v.timestamp : null }));
	}

	static stringify(value) {
		return JSON.stringify(value, Utility._replacer);
	}

	static tagToUrl(correlationId, tag) {
		if (!tag)
			return tag;
		
		// ['"_\-a-zA-Z0-9 
		tag = tag.replace('=', '-');
		return tag;
	}

	static timerStart() {
		return process.hrtime.bigint();
	}

	static timerStop(start, output) {
		const delta = process.hrtime.bigint() - start;
		const ms = Number(delta) / 1000000;
		if (output)
			return `${delta}ns ${ms}ms`;
		return { ns: delta, ms: ms };
	}

	static translateToShortId(id) {
		if (Utility._idGenerator)
			return Utility._idGenerator.translateToShortId(id);
		return null;
	}

	static translateToId(id) {
		if (Utility._idGenerator)
			return Utility._idGenerator.translateToId(id);
		return null;
	}

	static update(object) {
		if (!object)
			return null;

		delete object.createdTimestamp;
		delete object.createdUserId;
		delete object.updatedUserId;
		return object;
	}

	static updateArrayById(array, id, object, forceNew, name) {
		if (String.isNullOrEmpty(id))
			return null;

		name = name ?? 'id';

		if (!forceNew) {
			let index = array.findIndex(l => l[name] === id);
			if (index === -1)
				array.push(object);
			else
				array[index] = object;
			return array;
		}

		// filter then push: one copy, not a filtered copy and then a spread of it.
		const result = array.filter(element => element[name] !== id);
		result.push(object);
		return result;
	}

	static updateArrayByObject(array, object, forceNew) {
		if (!object)
			return null;

		if (!forceNew) {
			let index = array.findIndex(l => l.id === object.id);
			if (index === -1)
				array.push(object);
			else
				array[index] = object;
			return array;
		}

		const result = array.filter(element => element.id !== object.id);
		result.push(object);
		return result;
	}

	static _checkRelativeUrl(url) {
		if (url === null || url === undefined)
			return;
		const value = String(url).replace(/[\t\n\r]/g, '').trim();
		if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value) || /^[/\\]{2}/.test(value))
			throw new Error('Invalid url: only relative urls are allowed.');
	}

	static _formatUrlParam(param) {
		let value = String(param);
		for (let i = 0; i < 3; i++) {
			if (Utility._dotSegments.has(value))
				throw new Error('Invalid url param: \'.\' and \'..\' are not allowed.');
			let decoded;
			try {
				decoded = decodeURIComponent(value);
			}
			catch {
				break;
			}
			if (decoded === value)
				break;
			value = decoded;
		}
		return encodeURIComponent(String(param));
	}

	static _dotSegments = new Set([ '.', '..' ]);

	static _isDev = null;

	static _replacer(key, value) {
		if (value === null)
			return undefined;

		return value;
	}
}

export default Utility;
