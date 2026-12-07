import { Router } from "express";
export const router = Router({ mergeParams: true });

const config = global.config;
const checkAuth = global.utils.checkAuth;

/**
 * GET - get all groups
 * responses:
 * - 200: {auth: true, groups: {[groupname]: Object}}
 * - 401: {auth: false}
 * - PVE error: {auth: true, error: string}
 */
router.get("/", async (req, res) => {
	// check auth
	const auth = await global.utils.checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// get all groups
	let users = await global.access.getAllUsers(req.cookies);
	if (!users.ok) {
		res.status(users.status).send({ error: users.message });
		res.end();
		return;
	}
	users = users.users;

	res.status(200).send({ auth: true, users });
});


/**
 * GET - get specific user
 * request:
 * - username: username (id@realm) of user to get
 * responses:
 * - 200: {auth: true, user: Object}
 * - 401: {auth: false}
 */
router.get("/:username", async (req, res) => {
	const params = {
		username: req.params.username
	};
	// check auth
	const auth = await global.utils.checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// attempt to parse user from username
	const userObj = global.utils.getUserObjFromUsername(params.username);
	if (userObj === null) {
		res.status(400).send({ auth:true, error:`username ${params.username} does not match format uid@realm.` });
		return;
	}

	// get user
	const u = await global.access.getUser(userObj, req.cookies);
	if (u.ok !== true) {
		res.status(u.status).send({ auth: true, error: u });
		return;
	}
	const user = u.user;

	res.status(200).send({ user });
});

/**
 * POST - create a new user
 * request:
 * - username: username (id@realm) of user to create
 * - cn: first name
 * - sn: last name
 * - mail: email address
 * - password: initial password
 * responses:
 * - 200: {auth: true}
 * - 400: {auth: true, error: string} malformed username or missing attributes
 * - 401: {auth: false}
 * - 409: {auth: true, error: string} user already exists
 * - access error: {auth: true, error: string}
 */
router.post("/:username", async (req, res) => {
	const params = {
		username: req.params.username,
		cn: req.body.cn,
		sn: req.body.sn,
		mail: req.body.mail,
		password: req.body.password
	};
	// check auth
	const auth = await checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// attempt to parse user from username
	const userObj = global.utils.getUserObjFromUsername(params.username);
	if (userObj === null) {
		res.status(400).send({ auth: true, error: `username ${params.username} does not match format uid@realm.` });
		return;
	}

	// require all attributes
	if (!params.cn || !params.sn || !params.mail || !params.password) {
		res.status(400).send({ auth: true, error: "requires all of cn, sn, mail, password." });
		return;
	}

	// create user
	const attributes = { cn: params.cn, sn: params.sn, mail: params.mail, password: params.password };
	const result = await global.access.addUser(userObj, attributes, req.cookies);
	if (!result.ok) {
		res.status(result.status).send({ auth: true, error: result.message });
		return;
	}

	res.status(200).send({ auth: true });
});

/**
 * POST - modify an existing user
 * request:
 * - username: username (id@realm) of user to modify
 * - cn: first name, optional
 * - sn: last name, optional
 * - mail: email address, optional
 * responses:
 * - 200: {auth: true}
 * - 400: {auth: true, error: string} malformed username or no attributes to change
 * - 401: {auth: false}
 * - access error: {auth: true, error: string}
 */
router.post("/:username/modify", async (req, res) => {
	const params = {
		username: req.params.username,
		cn: req.body.cn,
		sn: req.body.sn,
		mail: req.body.mail
	};
	// check auth
	const auth = await checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// attempt to parse user from username
	const userObj = global.utils.getUserObjFromUsername(params.username);
	if (userObj === null) {
		res.status(400).send({ auth: true, error: `username ${params.username} does not match format uid@realm.` });
		return;
	}

	// require at least one attribute to change
	if (!params.cn && !params.sn && !params.mail) {
		res.status(400).send({ auth: true, error: "requires at least one of cn, sn, mail." });
		return;
	}

	// modify user
	const attributes = { cn: params.cn, sn: params.sn, mail: params.mail };
	const result = await global.access.setUser(userObj, attributes, req.cookies);
	if (!result.ok) {
		res.status(result.status).send({ auth: true, error: result.message });
		return;
	}

	res.status(200).send({ auth: true });
});

/**
 * DELETE - delete a user
 * request:
 * - username: username (id@realm) of user to delete
 * responses:
 * - 200: {auth: true}
 * - 400: {auth: true, error: string} malformed username or deleting the logged in user
 * - 401: {auth: false}
 * - access error: {auth: true, error: string}
 */
router.delete("/:username", async (req, res) => {
	const params = {
		username: req.params.username
	};
	// check auth
	const auth = await checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// attempt to parse user from username
	const userObj = global.utils.getUserObjFromUsername(params.username);
	if (userObj === null) {
		res.status(400).send({ auth: true, error: `username ${params.username} does not match format uid@realm.` });
		return;
	}

	// refuse to delete the logged in user, which would lock them out mid session
	const self = global.utils.getUserObjFromUsername(req.cookies.username);
	if (userObj.uid === self.uid && userObj.realm === self.realm) {
		res.status(400).send({ auth: true, error: "cannot delete the logged in user." });
		return;
	}

	// delete user
	const result = await global.access.delUser(userObj, req.cookies);
	if (!result.ok) {
		res.status(result.status).send({ auth: true, error: result.message });
		return;
	}

	res.status(200).send({ auth: true });
});

/**
 * GET - get user accessible iso files
 * response:
 * - 200: Array.<Object>
 * - 401: {auth: false}
 */
router.get("/:username/vm-isos", async (req, res) => {
	const params = {
		username: req.params.username
	};
	// check auth
	const auth = await checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}
	// check requested username is current user
	if (req.cookies.username !== params.username) {
		res.status(401).send({ auth: false  });
		return;
	}
	// get user iso config
	const userIsoConfig = config.useriso;
	// get all isos
	const content = await global.pve.requestPVE(`/nodes/${userIsoConfig.node}/storage/${userIsoConfig.storage}/content?content=iso`, "GET", { token: true });
	if (content.status !== 200) {
		res.status(content.status).send({ error: content.statusText });
		return;
	}
	const isos = content.data;
	const userIsos = [];
	isos.forEach((iso) => {
		iso.name = iso.volid.replace(`${userIsoConfig.storage}:iso/`, "");
		userIsos.push(iso);
	});
	userIsos.sort();
	res.status(200).send(userIsos);
});

/**
 * GET - get user accessible container template files
 * response:
 * - 200: Array.<Object>
 * - 401: {auth: false}
 */
router.get("/:username/ct-templates", async (req, res) => {
	const params = {
		username: req.params.username
	};
	// check auth
	const auth = await checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}
	// check requested username is current user
	if (req.cookies.username !== params.username) {
		res.status(401).send({ auth: false  });
		return;
	}
	// get user iso config
	const userIsoConfig = config.useriso;
	// get all isos
	const content = await global.pve.requestPVE(`/nodes/${userIsoConfig.node}/storage/${userIsoConfig.storage}/content?content=vztmpl`, "GET", { token: true });
	if (content.status !== 200) {
		res.status(content.status).send({ error: content.statusText });
		return;
	}
	const isos = content.data;
	const userIsos = [];
	isos.forEach((iso) => {
		iso.name = iso.volid.replace(`${userIsoConfig.storage}:vztmpl/`, "");
		userIsos.push(iso);
	});
	userIsos.sort();
	res.status(200).send(userIsos);
});
