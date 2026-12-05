import MomentUtility from '../utility/moment.js';
import Utility from '../utility/index.js';

const generatedIds = new WeakMap();

const defineId = (data, value) => {
	try {
		Object.defineProperty(data, 'id', { configurable: true, enumerable: true, writable: true, value: value });
		return true;
	}
	catch {
		return false;
	}
};

const idAccessor = {
	configurable: true,
	enumerable: true,
	get() {
		if (generatedIds.has(this))
			return generatedIds.get(this);
		const id = Utility.generateId();
		if (!defineId(this, id))
			generatedIds.set(this, id);
		return id;
	},
	set(value) {
		defineId(this, value);
	}
};

class Data {
	constructor() {
		// One reading for both. Two calls can straddle a millisecond boundary, which
		// makes a newly constructed record look as though it was updated after it
		// was created.
		const timestamp = MomentUtility.getTimestamp();
		Object.defineProperty(this, 'id', idAccessor);
		this.createdTimestamp = timestamp;
		this.createdUserId = null;
		this.updatedTimestamp = timestamp;
		this.updatedUserId = null;
	}

	map(requested) {
		if (!requested)
			return;

		this.id = requested.id;
		this.createdTimestamp = requested.createdTimestamp;
		this.createdUserId = requested.createdUserId;
		this.updatedTimestamp = requested.updatedTimestamp;
		this.updatedUserId = requested.updatedUserId;
	}

	mapFromClient(requested) {
		if (!requested)
			return;

		const trusted = {};
		for (const key of this._protectedKeys())
			trusted[key] = this[key];
		this.map({ ...requested, ...trusted });
	}

	_protectedKeys() {
		return [ 'id', 'createdTimestamp', 'createdUserId', 'updatedTimestamp', 'updatedUserId' ];
	}
}

export default Data;
