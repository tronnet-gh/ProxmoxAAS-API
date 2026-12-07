import { Router } from "express";
export const router = Router({ mergeParams: true });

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
	let groups = await global.access.getAllGroups(req.cookies);
	if (!groups.ok) {
		res.status(groups.status).send({ error: groups.message });
		res.end();
		return;
	}
	groups = groups.groups;

	res.status(200).send({ auth: true, groups });
});

/**
 * GET - get specific group
 * request:
 * - groupname: name of group to get
 * responses:
 * - 200: {auth: true, group: Object}
 * - 401: {auth: false}
 */
router.get("/:groupname", async (req, res) => {
	const params = {
		groupname: req.params.groupname
	};
	// check auth
	const auth = await global.utils.checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// attempt to parse group from groupname
	const groupObj = global.utils.getGroupObjFromGroupname(params.groupname);
	if (groupObj === null) {
		res.status(400).send({ auth: true, error:`Groupname ${params.groupname} does not match format gid-realm or gid.` });
		return;
	}
	
	// get group
	const g = await global.access.getGroup(groupObj, req.cookies);
	if (g.ok !== true) {
		res.status(g.status).send({ auth:true, error:g });
		return;
	}
	const group = g.group;

	res.status(200).send({ auth:true, group });
});

/**
 * POST - create a new group
 * request:
 * - groupname: name of group to create, gid-realm (a bare gid is treated as the pam realm and rejected by the access manager)
 * responses:
 * - 200: {auth: true}
 * - 400: {auth: true, error: string} malformed groupname
 * - 401: {auth: false}
 * - access error: {auth: true, error: string}
 */
router.post("/:groupname", async (req, res) => {
	const params = {
		groupname: req.params.groupname
	};
	// check auth
	const auth = await global.utils.checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// attempt to parse group from groupname
	const groupObj = global.utils.getGroupObjFromGroupname(params.groupname);
	if (groupObj === null) {
		res.status(400).send({ auth: true, error: `Groupname ${params.groupname} does not match format gid-realm or gid.` });
		return;
	}

	// create group
	const result = await global.access.addGroup(groupObj, {}, req.cookies);
	if (!result.ok) {
		res.status(result.status).send({ auth: true, error: result.message });
		return;
	}

	res.status(200).send({ auth: true });
});

/**
 * POST - modify an existing group
 * request:
 * - groupname: name of group to modify, gid-realm
 * responses:
 * - 200: {auth: true}
 * - 400: {auth: true, error: string} malformed groupname
 * - 401: {auth: false}
 * - access error: {auth: true, error: string}
 */
router.post("/:groupname/modify", async (req, res) => {
	const params = {
		groupname: req.params.groupname
	};
	// check auth
	const auth = await global.utils.checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// attempt to parse group from groupname
	const groupObj = global.utils.getGroupObjFromGroupname(params.groupname);
	if (groupObj === null) {
		res.status(400).send({ auth: true, error: `Groupname ${params.groupname} does not match format gid-realm or gid.` });
		return;
	}

	// modify group
	const result = await global.access.setGroup(groupObj, {}, req.cookies);
	if (!result.ok) {
		res.status(result.status).send({ auth: true, error: result.message });
		return;
	}

	res.status(200).send({ auth: true });
});

/**
 * DELETE - delete a group
 * request:
 * - groupname: name of group to delete, gid-realm
 * responses:
 * - 200: {auth: true}
 * - 400: {auth: true, error: string} malformed groupname
 * - 401: {auth: false}
 * - access error: {auth: true, error: string}
 */
router.delete("/:groupname", async (req, res) => {
	const params = {
		groupname: req.params.groupname
	};
	// check auth
	const auth = await global.utils.checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// attempt to parse group from groupname
	const groupObj = global.utils.getGroupObjFromGroupname(params.groupname);
	if (groupObj === null) {
		res.status(400).send({ auth: true, error: `Groupname ${params.groupname} does not match format gid-realm or gid.` });
		return;
	}

	// delete group
	const result = await global.access.delGroup(groupObj, {}, req.cookies);
	if (!result.ok) {
		res.status(result.status).send({ auth: true, error: result.message });
		return;
	}

	res.status(200).send({ auth: true });
});

/**
 * POST - add a user to a group
 * request:
 * - groupname: name of group, gid-realm
 * - username: username (id@realm) of user
 * responses:
 * - 200: {auth: true}
 * - 400: {auth: true, error: string} malformed groupname or username
 * - 401: {auth: false}
 * - access error: {auth: true, error: string}
 */
router.post("/:groupname/users/:username", async (req, res) => {
	const params = {
		groupname: req.params.groupname,
		username: req.params.username
	};
	// check auth
	const auth = await global.utils.checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// attempt to parse group from groupname
	const groupObj = global.utils.getGroupObjFromGroupname(params.groupname);
	if (groupObj === null) {
		res.status(400).send({ auth: true, error: `Groupname ${params.groupname} does not match format gid-realm or gid.` });
		return;
	}

	// attempt to parse user from username
	const userObj = global.utils.getUserObjFromUsername(params.username);
	if (userObj === null) {
		res.status(400).send({ auth: true, error: `username ${params.username} does not match format uid@realm.` });
		return;
	}

	// add a user to a group
	const result = await global.access.addUserToGroup(userObj, groupObj, req.cookies);
	if (!result.ok) {
		res.status(result.status).send({ auth: true, error: result.message });
		return;
	}

	res.status(200).send({ auth: true });
});

/**
 * DELETE - remove a user from a group
 * request:
 * - groupname: name of group, gid-realm
 * - username: username (id@realm) of user
 * responses:
 * - 200: {auth: true}
 * - 400: {auth: true, error: string} malformed groupname or username
 * - 401: {auth: false}
 * - access error: {auth: true, error: string}
 */
router.delete("/:groupname/users/:username", async (req, res) => {
	const params = {
		groupname: req.params.groupname,
		username: req.params.username
	};
	// check auth
	const auth = await global.utils.checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// attempt to parse group from groupname
	const groupObj = global.utils.getGroupObjFromGroupname(params.groupname);
	if (groupObj === null) {
		res.status(400).send({ auth: true, error: `Groupname ${params.groupname} does not match format gid-realm or gid.` });
		return;
	}

	// attempt to parse user from username
	const userObj = global.utils.getUserObjFromUsername(params.username);
	if (userObj === null) {
		res.status(400).send({ auth: true, error: `username ${params.username} does not match format uid@realm.` });
		return;
	}

	// remove a user from a group
	const result = await global.access.delUserFromGroup(userObj, groupObj, req.cookies);
	if (!result.ok) {
		res.status(result.status).send({ auth: true, error: result.message });
		return;
	}

	res.status(200).send({ auth: true });
});
