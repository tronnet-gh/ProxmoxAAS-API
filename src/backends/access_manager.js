import axios from "axios";
import { ACCESS_BACKEND } from "./backends.js";
import * as setCookie from "set-cookie-parser";

export default class ACCESS_MANAGER_API extends ACCESS_BACKEND {
	#apiURL = null;

	constructor (config) {
		super();
		this.#apiURL = config.url;
	}

	/**
	 * Send HTTP request to paas-LDAP API.
	 * @param {*} path  HTTP path, prepended with the paas-LDAP API base url
	 * @param {*} method HTTP method
	 * @param {*} auth HTTP auth cookies
	 * @param {*} body body parameters and data to be sent. Optional.
	 * @returns {Object} HTTP response object
	 */
	async #requestAPI (path, method, auth = null, body = null) {
		const url = `${this.#apiURL}${path}`;
		const content = {
			method,
			mode: "cors",
			credentials: "include",
			headers: {
				"Content-Type": "application/json"
			},
			data: body
		};

		if (auth) {
			content.headers.Cookie = `PAASAccessManagerTicket=${auth.PAASAccessManagerTicket};`;
		}

		try {
			const result = await axios.request(url, content);
			return {
				ok: result.status === 200,
				status: result.status,
				data: result.data,
				headers: result.headers
			};
		}
		catch (error) {
			console.log(`access: error ocuured in access.requestAPI: ${method} ${path} resulted in ${error}`);
			const result = error.response;
			result.ok = result.status === 200;
			return result;
		}
	}

	async openSession (user, password) {
		const credentials = { username: `${user.uid}@${user.realm}`, password };
		const response = await this.#requestAPI("/ticket", "POST", null, credentials);
		if (response.ok) {
			const cookies = setCookie.parse(response.headers["set-cookie"]);
			cookies.forEach((e) => {
				e.expiresMSFromNow = e.expires - Date.now();
			});
			return {
				ok: true,
				status: response.status,
				message: "",
				cookies
			};
		}
		else {
			return {
				ok: false,
				status: response.status,
				message: response.data.error,
				cookies: []
			};
		}
	}

	async closeSession(tokens) {
		const response = await this.#requestAPI("/ticket", "DELETE", tokens);
		return response;
	}

	async addUser (user, attributes, params) {
		const body = {
			cn: attributes.cn,
			sn: attributes.sn,
			mail: attributes.mail,
			password: attributes.password
		};
		const response = await this.#requestAPI(`/users/${user.uid}@${user.realm}`, "POST", params, body);
		if (response.ok) { // if ok, return success
			return {
				ok: true,
				status: response.status,
				message: ""
			};
		}
		else { // else return error
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async getUser (user, params) {
		const response = await this.#requestAPI(`/users/${user.uid}@${user.realm}`, "GET", params);
		if (response.ok) { // if ok, return user data
			return {
				ok: true,
				status: response.status,
				user: response.data.user
			};
		}
		else { // else return null
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async getAllUsers (params) {
		const users = {};

		let usernames = await this.#requestAPI("/users", "GET", params);
		if (!usernames.ok) {
			return {
				ok: false,
				status: usernames.status,
				message: usernames.data.error
			};
		}

		usernames = usernames.data.usernames;
		for (const usernameObj of usernames) {
			if (usernameObj.realm === "pam") {
				continue;
			}
			let user = await this.getUser(usernameObj, params);
			if (!user.ok) {
				continue;
			}
			user = user.user;
			users[`${user.username.uid}@${user.username.realm}`] = user;
		}

		return {
			ok: true,
			status: 200,
			users: users
		};
	}

	async setUser (user, attributes, params) {
		// empty or omitted attributes are left unchanged by the access manager
		const body = {
			cn: attributes.cn,
			sn: attributes.sn,
			mail: attributes.mail,
			password: attributes.password
		};
		const response = await this.#requestAPI(`/users/${user.uid}@${user.realm}/modify`, "POST", params, body);
		if (response.ok) { // if ok, return success
			return {
				ok: true,
				status: response.status,
				message: ""
			};
		}
		else { // else return error
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async delUser (user, params) {
		const response = await this.#requestAPI(`/users/${user.uid}@${user.realm}`, "DELETE", params);
		if (response.ok) { // if ok, return success
			return {
				ok: true,
				status: response.status,
				message: ""
			};
		}
		else { // else return error
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async addGroup (group, _attributes, params) {
		const response = await this.#requestAPI(`/groups/${group.gid}-${group.realm}`, "POST", params, {});
		if (response.ok) { // if ok, return success
			return {
				ok: true,
				status: response.status,
				message: ""
			};
		}
		else { // else return error
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async getGroup (group, params) {
		const response = await this.#requestAPI(`/groups/${group.gid}-${group.realm}`, "GET", params);
		if (response.ok) { // if ok, return user data
			return {
				ok: true,
				status: response.status,
				group: response.data.group
			};
		}
		else { // else return null
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async getAllGroups (params) {
		const groups = {};

		let groupnames = await this.#requestAPI("/groups", "GET", params);
		if (!groupnames.ok) {
			return {
				ok: false,
				status: groupnames.status,
				message: groupnames.data.error
			};
		}

		groupnames = groupnames.data.groupnames;
		for (const groupnameObj of groupnames) {
			if (groupnameObj.realm === "pam") {
				continue;
			}
			let group = await this.getGroup(groupnameObj, params);
			if (!group.ok) {
				continue;
			}
			group = group.group;
			groups[`${group.groupname.gid}-${group.groupname.realm}`] = group;
		}

		return {
			ok: true,
			status: 200,
			groups: groups
		};
	}

	async setGroup (group, _attributes, params) {
		// groups have no attributes which the access manager modifies
		const response = await this.#requestAPI(`/groups/${group.gid}-${group.realm}/modify`, "POST", params, {});
		if (response.ok) { // if ok, return success
			return {
				ok: true,
				status: response.status,
				message: ""
			};
		}
		else { // else return error
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async delGroup (group, _attributes, params) {
		const response = await this.#requestAPI(`/groups/${group.gid}-${group.realm}`, "DELETE", params);
		if (response.ok) { // if ok, return success
			return {
				ok: true,
				status: response.status,
				message: ""
			};
		}
		else { // else return error
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async addUserToGroup (user, group, params) {
		const response = await this.#requestAPI(`/groups/${group.gid}-${group.realm}/users/${user.uid}@${user.realm}`, "POST", params);
		if (response.ok) { // if ok, return success
			return {
				ok: true,
				status: response.status,
				message: ""
			};
		}
		else { // else return error
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async delUserFromGroup (user, group, params) {
		const response = await this.#requestAPI(`/groups/${group.gid}-${group.realm}/users/${user.uid}@${user.realm}`, "DELETE", params);
		if (response.ok) { // if ok, return success
			return {
				ok: true,
				status: response.status,
				message: ""
			};
		}
		else { // else return error
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async addPool (pool, _attributes, params) {
		// new pools start with empty (default deny) configs, an omitted map is stored as null which consumers do not expect
		const body = {
			resources: {},
			"nodes-allowed": {},
			templates: { instances: { lxc: {}, qemu: {} } }
		};
		const response = await this.#requestAPI(`/pools/${pool}`, "POST", params, body);
		if (response.ok) { // if ok, return success
			return {
				ok: true,
				status: response.status,
				message: ""
			};
		}
		else { // else return error
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async getPool (pool, params) {
		const response = await this.#requestAPI(`/pools/${pool}`, "GET", params);
		if (response.ok) { // if ok, return user data
			return {
				ok: true,
				status: response.status,
				pool: response.data.pool
			};
		}
		else { // else return null
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async getAllPools (params) {
		const pools = {};

		let poolnames = await this.#requestAPI("/pools", "GET", params);
		if (!poolnames.ok) {
			return {
				ok: false,
				status: poolnames.status,
				message: poolnames.data.error
			};
		}

		poolnames = poolnames.data.poolnames;
		for (const poolname of poolnames) {
			const pool = await this.getPool(poolname, params);
			if (!pool.ok) {
				continue;
			}
			pools[poolname] = pool.pool;
		}

		return {
			ok: true,
			status: 200,
			pools: pools
		};
	}

	async setPool (pool, attributes, params) {
		// omitted attributes are left unchanged by the access manager
		const body = {
			resources: attributes.resources,
			"nodes-allowed": attributes["nodes-allowed"],
			"vmid-allowed": attributes["vmid-allowed"],
			"backups-allowed": attributes["backups-allowed"],
			templates: attributes.templates
		};
		const response = await this.#requestAPI(`/pools/${pool}/modify`, "POST", params, body);
		if (response.ok) { // if ok, return success
			return {
				ok: true,
				status: response.status,
				message: ""
			};
		}
		else { // else return error
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async delPool (pool, params) {
		const response = await this.#requestAPI(`/pools/${pool}`, "DELETE", params);
		if (response.ok) { // if ok, return success
			return {
				ok: true,
				status: response.status,
				message: ""
			};
		}
		else { // else return error
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async addGroupToPool (group, pool, params) {
		const response = await this.#requestAPI(`/pools/${pool}/groups/${group.gid}-${group.realm}`, "POST", params);
		if (response.ok) { // if ok, return success
			return {
				ok: true,
				status: response.status,
				message: ""
			};
		}
		else { // else return error
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}

	async delGroupFromPool (group, pool, params) {
		const response = await this.#requestAPI(`/pools/${pool}/groups/${group.gid}-${group.realm}`, "DELETE", params);
		if (response.ok) { // if ok, return success
			return {
				ok: true,
				status: response.status,
				message: ""
			};
		}
		else { // else return error
			return {
				ok: false,
				status: response.status,
				message: response.data.error
			};
		}
	}
}