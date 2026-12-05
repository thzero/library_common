import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import '../utility/string.js';
import Utility from '../utility/index.js';

// Each test here corresponds to a defect found in the audit. They exist to stop
// the same mistake coming back, so the comment names what went wrong.

describe('Utility.isNull / isNotNull', () => {
	it('reports null and undefined, and nothing else', () => {
		assert.equal(Utility.isNull(null), true);
		assert.equal(Utility.isNull(undefined), true);
		for (const value of [0, '', false, NaN, 'x', 1, {}, [1]])
			assert.equal(Utility.isNull(value), false, `isNull(${JSON.stringify(value)})`);
	});

	// Regression: isNull([]) used to return true, so isNotNull([]) was false and the
	// helper could not be used anywhere a value might legitimately be an empty array.
	it('does not report an empty array as null', () => {
		assert.equal(Utility.isNull([]), false);
		assert.equal(Utility.isNotNull([]), true);
	});

	it('isNotNull is the exact inverse', () => {
		for (const value of [null, undefined, 0, '', false, NaN, 'x', 1, {}, [], [1]])
			assert.equal(Utility.isNotNull(value), !Utility.isNull(value));
	});
});

describe('Utility.distinctArray', () => {
	it('keeps the first occurrence of each key, in order', () => {
		const result = Utility.distinctArray(
			[{ id: 'a' }, { id: 'b' }, { id: 'a' }, { id: 'c' }, { id: 'b' }], 'id');
		assert.deepEqual(result.map(l => l.id), ['a', 'b', 'c']);
	});

	it('handles falsy keys as distinct values', () => {
		const result = Utility.distinctArray(
			[{ id: 0 }, { id: false }, { id: '' }, { id: 0 }], 'id');
		assert.equal(result.length, 3);
	});

	// Regression: the old filter/findIndex form compared NaN with ===, which never
	// matches, so every element failed the index check and the result was empty.
	it('does not drop everything when the key is NaN', () => {
		const result = Utility.distinctArray([{ id: NaN }, { id: NaN }], 'id');
		assert.equal(result.length, 1);
	});

	it('returns null for a missing array or field', () => {
		assert.equal(Utility.distinctArray(null, 'id'), null);
		assert.equal(Utility.distinctArray([{ id: 'a' }], null), null);
	});

	it('is linear, not quadratic', () => {
		// 20k items took ~225ms with the old O(n^2) form and ~1.4ms with a Set.
		const input = Array.from({ length: 20000 }, (_, i) => ({ id: i % 5000 }));
		const started = process.hrtime.bigint();
		const result = Utility.distinctArray(input, 'id');
		const ms = Number(process.hrtime.bigint() - started) / 1e6;
		assert.equal(result.length, 5000);
		assert.ok(ms < 100, `took ${ms.toFixed(1)}ms — expected well under 100ms`);
	});
});

describe('Utility.deleteArrayById', () => {
	it('removes the matching entry in place', () => {
		const array = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
		Utility.deleteArrayById(array, 'b');
		assert.deepEqual(array.map(l => l.id), ['a', 'c']);
	});

	it('leaves the array alone when there is no match', () => {
		const array = [{ id: 'a' }];
		Utility.deleteArrayById(array, 'zz');
		assert.deepEqual(array.map(l => l.id), ['a']);
	});

	it('honours a custom key name', () => {
		const array = [{ key: 'a' }, { key: 'b' }];
		Utility.deleteArrayById(array, 'a', 'key');
		assert.deepEqual(array.map(l => l.key), ['b']);
	});
});

describe('Utility.tagToUrl', () => {
	// Known defect, not yet fixed: replace() without /g changes only the first
	// occurrence. This test documents current behaviour - flip it when fixed.
	it('currently replaces only the first = (known defect)', () => {
		assert.equal(Utility.tagToUrl(null, 'a=b=c'), 'a-b=c');
	});
});

describe('Utility.promiseTimeout', () => {
	it('resolves when the inner promise wins', async () => {
		const result = await Utility.promiseTimeout(Promise.resolve('done'), 1000);
		assert.equal(result, 'done');
	});

	it('rejects with a failed Response when the timeout wins', async () => {
		// unref so the pending timer does not hold the test runner open
		const slow = new Promise(resolve => setTimeout(resolve, 5000).unref());
		await assert.rejects(() => Utility.promiseTimeout(slow, 10));
	});

	// Regression: the timer was cleared only on resolve. A rejection left it
	// armed for the full ttl, holding the closure and, in Node, the process.
	it('clears the timer when the inner promise rejects', async () => {
		const cleared = [];
		const original = globalThis.clearTimeout;
		globalThis.clearTimeout = (id) => { cleared.push(id); return original(id); };
		try {
			await assert.rejects(() => Utility.promiseTimeout(Promise.reject(new Error('boom')), 60000), /boom/);
		}
		finally {
			globalThis.clearTimeout = original;
		}
		assert.equal(cleared.length, 1);
	});

	it('rejects with the inner error, not the timeout', async () => {
		await assert.rejects(() => Utility.promiseTimeout(Promise.reject(new Error('inner')), 1000), /inner/);
	});
});

describe('Utility.formatUrlParams', () => {
	// Regression: it unshifted the url onto the caller's own params array, so an
	// array reused across calls grew by one url each time.
	it('does not mutate the params it is handed', () => {
		const params = [ 'a', 'b' ];
		assert.equal(Utility.formatUrlParams('base', params), 'base/a/b');
		assert.equal(Utility.formatUrlParams('base', params), 'base/a/b');
		assert.deepEqual(params, [ 'a', 'b' ]);
	});

	it('accepts a single value or nothing', () => {
		assert.equal(Utility.formatUrlParams('base', 'x'), 'base/x');
		assert.equal(Utility.formatUrlParams('base', null), 'base');
	});

	it('encodes each param as a single path segment', () => {
		assert.equal(Utility.formatUrlParams('users', '../admin/users?x='), 'users/..%2Fadmin%2Fusers%3Fx%3D');
		assert.equal(Utility.formatUrlParams('news/latest', 1700000000000), 'news/latest/1700000000000');
		assert.equal(Utility.formatUrl({ url: 'base', params: [ 'a b', '#c' ] }), 'base/a%20b/%23c');
	});

	it('rejects \'.\' and \'..\' params, also when encoded', () => {
		for (const param of [ '.', '..', '%2e', '%2E%2e', '.%2e', '%252e%252e' ])
			assert.throws(() => Utility.formatUrlParams('admin/news', param), Error, param);
		assert.throws(() => Utility.formatUrl({ url: 'admin/news', params: [ 'a', '..' ] }), Error);
		assert.equal(Utility.formatUrlParams('admin/news', '...'), 'admin/news/...');
		assert.equal(Utility.formatUrlParams('admin/news', 'a.b'), 'admin/news/a.b');
		assert.equal(Utility.formatUrlParams('admin/news', '%zz'), 'admin/news/%25zz');
	});
});

describe('Utility.formatUrl', () => {
	it('rejects absolute and protocol-relative urls', () => {
		for (const url of [ 'https://evil.example/x', 'http:evil', 'javascript:alert(1)', '//evil.example', '\\\\evil.example', ' //evil.example', '/\t/evil.example' ]) {
			assert.throws(() => Utility.formatUrl(url), Error, url);
			assert.throws(() => Utility.formatUrlParams(url, 'a'), Error, url);
			assert.throws(() => Utility.formatUrl({ url, params: [ 'a' ] }), Error, url);
		}
	});

	it('returns a relative url as is', () => {
		assert.equal(Utility.formatUrl('admin/news'), 'admin/news');
		assert.equal(Utility.formatUrl('/admin/news?x=http://a'), '/admin/news?x=http://a');
	});
});

describe('Utility.randomKeyGen', () => {
	it('returns 128 random bits as 32 hex characters', () => {
		const values = new Set();
		for (let i = 0; i < 100; i++) {
			const value = Utility.randomKeyGen();
			assert.match(value, /^[0-9a-f]{32}$/);
			values.add(value);
		}
		assert.equal(values.size, 100);
	});

	it('draws 16 bytes from the CSPRNG', () => {
		const original = globalThis.crypto.getRandomValues;
		let requested = 0;
		globalThis.crypto.getRandomValues = (array) => {
			requested += array.byteLength;
			return original.call(globalThis.crypto, array);
		};
		try {
			Utility.randomKeyGen();
		}
		finally {
			globalThis.crypto.getRandomValues = original;
		}
		assert.equal(requested, 16);
	});

	it('does not use Math.random', () => {
		const original = Math.random;
		Math.random = () => { throw new Error('Math.random used'); };
		try {
			assert.doesNotThrow(() => Utility.randomKeyGen());
		}
		finally {
			Math.random = original;
		}
	});
});

describe('Utility.selectBlank', () => {
	it('prepends the blank entry to a copy', () => {
		const values = [ { id: 1, name: 'one' } ];
		const result = Utility.selectBlank(values, 'pick');
		assert.deepEqual(result, [ { id: null, name: '<pick>' }, { id: 1, name: 'one' } ]);
		assert.equal(values.length, 1, 'the original is untouched');
	});
});

describe('Utility.sortByName', () => {
	it('sorts by name in either direction', () => {
		const values = [ { name: 'beta' }, { name: 'Alpha' }, { name: 'gamma' } ];
		assert.deepEqual(Utility.sortByName([ ...values ], true).map(v => v.name), [ 'Alpha', 'beta', 'gamma' ]);
		assert.deepEqual(Utility.sortByName([ ...values ], false).map(v => v.name), [ 'gamma', 'beta', 'Alpha' ]);
	});

	it('keeps entries without a name from throwing', () => {
		assert.doesNotThrow(() => Utility.sortByName([ { name: 'b' }, null, { name: 'a' }, {} ], true));
	});
});

describe('Utility.updateArrayById with forceNew', () => {
	it('returns a new array with the entry replaced at the end', () => {
		const values = [ { id: 1, v: 'a' }, { id: 2, v: 'b' } ];
		const result = Utility.updateArrayById(values, 1, { id: 1, v: 'c' }, true);
		assert.deepEqual(result, [ { id: 2, v: 'b' }, { id: 1, v: 'c' } ]);
		assert.notEqual(result, values);
		assert.deepEqual(values, [ { id: 1, v: 'a' }, { id: 2, v: 'b' } ]);
	});
});

describe('Utility.isDev', () => {
	it('is resolved once and answers as a boolean', () => {
		const first = Utility.isDev;
		assert.equal(typeof first, 'boolean');
		assert.equal(Utility.isDev, first);
	});

	const resolve = (env) => {
		const original = process.env.NODE_ENV;
		const cached = Utility._isDev;
		if (env === undefined)
			delete process.env.NODE_ENV;
		else
			process.env.NODE_ENV = env;
		Utility._isDev = null;
		try {
			return Utility.isDev;
		}
		finally {
			if (original === undefined)
				delete process.env.NODE_ENV;
			else
				process.env.NODE_ENV = original;
			Utility._isDev = cached;
		}
	};

	it('treats an unset or empty NODE_ENV as not dev', () => {
		assert.equal(resolve(undefined), false);
		assert.equal(resolve(''), false);
		assert.equal(resolve('  '), false);
	});

	it('is dev only for dev or development', () => {
		assert.equal(resolve('development'), true);
		assert.equal(resolve('DEV'), true);
		assert.equal(resolve('production'), false);
		assert.equal(resolve('test'), false);
	});

	it('is not dev when process is not defined', () => {
		const original = globalThis.process;
		const cached = Utility._isDev;
		Utility._isDev = null;
		try {
			globalThis.process = undefined;
			assert.equal(Utility.isDev, false);
		}
		finally {
			globalThis.process = original;
			Utility._isDev = cached;
		}
	});
});
