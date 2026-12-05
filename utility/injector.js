class Injector {
	constructor() {
		this._di = new Map();
	}

	addService(key, dependency) {
		if (String.isNullOrEmpty(key))
			throw Error(`Invalid injector key '${key}'.`);
		if (!dependency)
			throw Error('Invalid injector dependency.');

		if (this._di.has(key))
			return;

		this._di.set(key, { dependency: dependency });
	}

	addSingleton(key, dependency) {
		if (String.isNullOrEmpty(key))
			throw Error(`Invalid injector key '${key}'.`);
		if (!dependency)
			throw Error('Invalid injector dependency.');

		if (this._di.has(key))
			return;

		this._di.set(key, { key: key, singleton: true, dependency: dependency });
	}

	getInjector() {
		return Object.assign(Object.create(null), Object.fromEntries(this._di));
	}

	getService(key, args) {
		if (String.isNullOrEmpty(key))
			throw Error(`Invalid injector key '${key}'.`);

		const result = this._di.get(key);
		if (!result)
			return null;

		if (result.singleton)
			return result.dependency;

		return new result.dependency.prototype.constructor(args);
	}

	getServices() {
		return [ ...this._di.values() ];
	}

	getSingletons() {
		return [ ...this._di.values() ].filter(l => l.singleton).map(l => l.dependency);
	}
}

const singletonInstance = new Injector();
Object.freeze(singletonInstance);
export default singletonInstance;
