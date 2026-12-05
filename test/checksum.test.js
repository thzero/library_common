import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import MomentUtility from '../utility/moment.js';
import ChecksumUtility from '../utility/checksum.js';

MomentUtility.initDateTime();

// crypto.checksum is async in every real implementation, so the stub is too.
const crypto = { async checksum(value) { return 'sum:' + JSON.stringify(value); } };

const newState = () => ({ checksumLastUpdate: {} });

describe('ChecksumUtility.checksumUpdateComplete', () => {
	// Regression: the timestamp referenced an undeclared MomentUtility, so every
	// call threw ReferenceError.
	it('records a timestamp without throwing', async () => {
		const state = newState();
		await ChecksumUtility.checksumUpdateComplete(crypto, state, () => {}, 'n', { a: 1 });
		const keys = Object.keys(state.checksumLastUpdate);
		assert.equal(keys.length, 1);
		assert.equal(typeof state.checksumLastUpdate[keys[0]], 'number');
	});

	// Regression: crypto.checksum was not awaited, so the pending promise was used
	// as the key and every distinct input collided on "[object Promise]".
	it('keys on the resolved checksum, not a pending promise', async () => {
		const state = newState();
		await ChecksumUtility.checksumUpdateComplete(crypto, state, () => {}, 'one', { a: 1 });
		await ChecksumUtility.checksumUpdateComplete(crypto, state, () => {}, 'two', { b: 2 });

		const keys = Object.keys(state.checksumLastUpdate);
		assert.equal(keys.length, 2, 'two distinct inputs must produce two keys');
		assert.ok(!keys.includes('[object Promise]'), 'a promise must not be used as a key');
	});

	it('notifies the commit callback', async () => {
		const state = newState();
		let committed = null;
		await ChecksumUtility.checksumUpdateComplete(crypto, state, (name) => { committed = name; }, 'n', {});
		assert.equal(committed, 'setCheckumLastUpdate');
	});
});

describe('ChecksumUtility.checksumUpdateComplete pruning', () => {
	it('drops expired entries when a new one is recorded', async () => {
		const state = newState();
		await ChecksumUtility.checksumUpdateComplete(crypto, state, () => {}, 'old', { a: 1 });
		for (const key of Object.keys(state.checksumLastUpdate))
			state.checksumLastUpdate[key] -= (6 * 60 * 1000);
		await ChecksumUtility.checksumUpdateComplete(crypto, state, () => {}, 'new', { b: 2 });
		const keys = Object.keys(state.checksumLastUpdate);
		assert.equal(keys.length, 1);
		assert.ok(keys[0].includes('new'));
	});

	it('caps the number of entries, dropping the oldest', async () => {
		const state = newState();
		const max = ChecksumUtility.MaxEntries;
		for (let i = 0; i < max; i++)
			state.checksumLastUpdate['seed' + i] = MomentUtility.getTimestamp() - (max - i);
		await ChecksumUtility.checksumUpdateComplete(crypto, state, () => {}, 'n', { a: 1 });
		const keys = Object.keys(state.checksumLastUpdate);
		assert.equal(keys.length, max);
		assert.ok(!keys.includes('seed0'));
		assert.equal(await ChecksumUtility.checksumUpdateCheck(crypto, state, () => {}, 'n', { a: 1 }), true);
	});
});

describe('ChecksumUtility input', () => {
	it('hands crypto a string, so distinct inputs cannot collide on "[object Object]"', async () => {
		const seen = [];
		const recording = { async checksum(value) { seen.push(value); return String(value); } };
		const state = newState();
		await ChecksumUtility.checksumUpdateComplete(recording, state, () => {}, 'one', { a: 1 });
		await ChecksumUtility.checksumUpdateComplete(recording, state, () => {}, 'two', { b: 2 });

		assert.ok(seen.every(value => typeof value === 'string'));
		assert.equal(Object.keys(state.checksumLastUpdate).length, 2);
	});
});

describe('ChecksumUtility.checksumUpdateCheck', () => {
	it('is false when nothing has been recorded', async () => {
		assert.equal(await ChecksumUtility.checksumUpdateCheck(crypto, newState(), () => {}, 'n', {}), false);
	});

	it('is true immediately after a matching complete', async () => {
		const state = newState();
		await ChecksumUtility.checksumUpdateComplete(crypto, state, () => {}, 'n', { a: 1 });
		assert.equal(await ChecksumUtility.checksumUpdateCheck(crypto, state, () => {}, 'n', { a: 1 }), true);
	});

	it('is false once the recorded entry is older than the window', async () => {
		const state = newState();
		await ChecksumUtility.checksumUpdateComplete(crypto, state, () => {}, 'n', { a: 1 });
		// the window is five minutes
		for (const key of Object.keys(state.checksumLastUpdate))
			state.checksumLastUpdate[key] -= (6 * 60 * 1000);
		assert.equal(await ChecksumUtility.checksumUpdateCheck(crypto, state, () => {}, 'n', { a: 1 }), false);
	});

	// The map used to keep every expired entry for the life of the session, and
	// every complete re-committed the whole of it.
	it('drops an expired entry and commits the pruned map', async () => {
		const state = newState();
		let committed = 0;
		await ChecksumUtility.checksumUpdateComplete(crypto, state, () => {}, 'n', { a: 1 });
		for (const key of Object.keys(state.checksumLastUpdate))
			state.checksumLastUpdate[key] -= (6 * 60 * 1000);
		await ChecksumUtility.checksumUpdateCheck(crypto, state, () => { committed++; }, 'n', { a: 1 });
		assert.deepEqual(state.checksumLastUpdate, {});
		assert.equal(committed, 1);
	});

	it('leaves a live entry alone on a check', async () => {
		const state = newState();
		let committed = 0;
		await ChecksumUtility.checksumUpdateComplete(crypto, state, () => {}, 'n', { a: 1 });
		await ChecksumUtility.checksumUpdateCheck(crypto, state, () => { committed++; }, 'n', { a: 1 });
		assert.equal(Object.keys(state.checksumLastUpdate).length, 1);
		assert.equal(committed, 0);
	});

	it('does not match a different input', async () => {
		const state = newState();
		await ChecksumUtility.checksumUpdateComplete(crypto, state, () => {}, 'n', { a: 1 });
		assert.equal(await ChecksumUtility.checksumUpdateCheck(crypto, state, () => {}, 'other', { b: 2 }), false);
	});
});
