import LibraryMomentUtility from '../utility/moment.js';

class ChecksumUtility {
	static async checksumUpdateCheck(crypto, state, commit, name, params) {
		const internal = {};
		internal.name = name;
		internal.params = params;
		const checksum = await crypto.checksum(JSON.stringify(internal));

		const temp = state.checksumLastUpdate[checksum];
		if (!temp) {
			// state.checksumLastUpdate[checksum] = MomentUtility.getTimestamp()
			// commit('setCheckumLastUpdate', state.checksumLastUpdate)
			return false;
		}

		const now = LibraryMomentUtility.getTimestamp();
		const delta = now - temp;
		if (delta > ChecksumUtility.Window) {
			// An expired entry is no use to anyone; drop it here, or the map gains
			// one entry per distinct name and params for the life of the session,
			// and every complete re-commits the whole of it.
			delete state.checksumLastUpdate[checksum];
			commit('setCheckumLastUpdate', state.checksumLastUpdate);
			return false;
		}

		return true;
	}

	// async, and the checksum is awaited: crypto.checksum returns a promise, and
	// without the await the promise itself was used as the object key, so every
	// entry collided on "[object Promise]". The timestamp also referenced an
	// undeclared MomentUtility rather than the imported binding.
	static async checksumUpdateComplete(crypto, state, commit, name, params) {
		const internal = {};
		internal.name = name;
		internal.params = params;
		const checksum = await crypto.checksum(JSON.stringify(internal));
		const now = LibraryMomentUtility.getTimestamp();
		const entries = state.checksumLastUpdate;
		for (const key of Object.keys(entries)) {
			if (now - entries[key] > ChecksumUtility.Window)
				delete entries[key];
		}
		delete entries[checksum];
		entries[checksum] = now;

		const keys = Object.keys(entries);
		if (keys.length > ChecksumUtility.MaxEntries) {
			keys.sort((a, b) => entries[a] - entries[b]);
			for (const key of keys.slice(0, keys.length - ChecksumUtility.MaxEntries))
				delete entries[key];
		}

		commit('setCheckumLastUpdate', entries);
	}

	static MaxEntries = 500;
	static Window = 5 * 1000 * 60;
}

export default ChecksumUtility;
