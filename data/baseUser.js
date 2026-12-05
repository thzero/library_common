import Data from './index.js';

import NotImplementedError from '../errors/notImplemented.js';

class BaseUserData extends Data {
	constructor() {
		super();

		this.email = null;
		this.planId = null;
		this.roles = [];
		this.settings = this._initUserSettings();
		this.user = null;
	}

	map(requested) {
		super.map(requested);

		if (!requested)
			return;

		this.email = requested.email;
		this.planId = requested.planId;
		this.roles = requested.roles;
	}

	_protectedKeys() {
		return [ ...super._protectedKeys(), 'planId', 'roles' ];
	}

	_initUserSettings() {
		throw new NotImplementedError();
	}
}

export default BaseUserData;
