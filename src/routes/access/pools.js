import { Router } from "express";
export const router = Router({ mergeParams: true });

/**
 * GET - get all available cluster pools
 * returns only pool IDs
 * responses:
 * - 200: List of pools
 * - PVE error
 */
router.get("/", async (req, res) => {
	const params = {
		role: req.query.role
	};
	if (params.role === undefined) {
		params.role = "client";
	}
	// check auth
	const auth = await global.utils.checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	const userpools = {};

	// get username object
	const usernameObj = global.utils.getUserObjFromUsername(req.cookies.username);

	// get all pools
	const pools = await global.access.getAllPools(req.cookies);
	if (!pools.ok) {
		res.status(pools.status).send({error: pools.message});
		res.end();
		return;
	}

	// for each poolname
	for (const [poolname, pool] of Object.entries(pools.pools)) {
		// if user is in the pool, add it to pools (return value)
		if (params.role === "client" && global.utils.checkUserInPool(pool, usernameObj)) {
			const resources = await global.utils.getPoolResources(req, poolname);
			pool.resources = resources;
			userpools[poolname] = pool;
		}
		else if (params.role === "admin" && global.utils.checkAdminInPool(pool, usernameObj)) {
			const resources = await global.utils.getPoolResources(req, poolname);
			pool.resources = resources;
			userpools[poolname] = pool;
		}
	}

	res.status(200).send({ auth: true, pools: userpools });
	res.end();
});

/**
 * GET - get specific pool
 * request:
 * - poolname: name of pool to get
 * responses:
 * - 200: {auth: true, pool: Object}
 * - 401: {auth: false}
 */
router.get("/:poolname", async (req, res) => {
	const params = {
		poolname: req.params.poolname
	};
	// check auth
	const auth = await global.utils.checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// get pool
	const p = await global.access.getPool(params.poolname, req.cookies);
	if (p.ok !== true) {
		res.status(p.status).send({ auth:true, error: p });
		return;
	}
	const pool = p.pool;
	// get resources
	const resources = await global.utils.getPoolResources(req, params.poolname);
	// append resources to pool
	pool.resources = resources;

	res.status(200).send({ auth: true, pool });
});

/**
 * POST - create a new pool
 * request:
 * - poolname: name of pool to create
 * responses:
 * - 200: {auth: true}
 * - 401: {auth: false}
 * - access error: {auth: true, error: string}
 */
router.post("/:poolname", async (req, res) => {
	const params = {
		poolname: req.params.poolname
	};
	// check auth
	const auth = await global.utils.checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// create pool
	const result = await global.access.addPool(params.poolname, {}, req.cookies);
	if (!result.ok) {
		res.status(result.status).send({ auth: true, error: result.message });
		return;
	}

	res.status(200).send({ auth: true });
});

/**
 * POST - modify an existing pool
 * request:
 * - poolname: name of pool to modify
 * - resources: json encoded resources config, optional
 * - nodes-allowed: json encoded allowed nodes config, optional
 * - vmid-allowed: json encoded allowed vmid range config, optional
 * - backups-allowed: json encoded allowed backups config, optional
 * - templates: json encoded templates config, optional
 * responses:
 * - 200: {auth: true}
 * - 400: {auth: true, error: string} invalid json or no attributes to change
 * - 401: {auth: false}
 * - access error: {auth: true, error: string}
 */
router.post("/:poolname/modify", async (req, res) => {
	const params = {
		poolname: req.params.poolname,
		resources: req.body.resources,
		"nodes-allowed": req.body["nodes-allowed"],
		"vmid-allowed": req.body["vmid-allowed"],
		"backups-allowed": req.body["backups-allowed"],
		templates: req.body.templates
	};
	// check auth
	const auth = await global.utils.checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// parse the json encoded attributes, which cannot be sent as form fields
	const attributes = {};
	for (const key of ["resources", "nodes-allowed", "vmid-allowed", "backups-allowed", "templates"]) {
		if (params[key] !== undefined) {
			try {
				attributes[key] = JSON.parse(params[key]);
			}
			catch {
				res.status(400).send({ auth: true, error: `${key} is not valid json.` });
				return;
			}
		}
	}

	// require at least one attribute to change
	if (Object.keys(attributes).length === 0) {
		res.status(400).send({ auth: true, error: "requires at least one of resources, nodes-allowed, vmid-allowed, backups-allowed, templates." });
		return;
	}

	// modify pool
	const result = await global.access.setPool(params.poolname, attributes, req.cookies);
	if (!result.ok) {
		res.status(result.status).send({ auth: true, error: result.message });
		return;
	}

	res.status(200).send({ auth: true });
});

/**
 * DELETE - delete a pool
 * request:
 * - poolname: name of pool to delete
 * responses:
 * - 200: {auth: true}
 * - 401: {auth: false}
 * - access error: {auth: true, error: string}
 */
router.delete("/:poolname", async (req, res) => {
	const params = {
		poolname: req.params.poolname
	};
	// check auth
	const auth = await global.utils.checkAuth(req.cookies, res);
	if (!auth) {
		return;
	}

	// delete pool
	const result = await global.access.delPool(params.poolname, req.cookies);
	if (!result.ok) {
		res.status(result.status).send({ auth: true, error: result.message });
		return;
	}

	res.status(200).send({ auth: true });
});

/**
 * POST - add a group to a pool
 * request:
 * - poolname: name of pool
 * - groupname: name of group, gid-realm
 * responses:
 * - 200: {auth: true}
 * - 400: {auth: true, error: string} malformed groupname
 * - 401: {auth: false}
 * - access error: {auth: true, error: string}
 */
router.post("/:poolname/groups/:groupname", async (req, res) => {
	const params = {
		poolname: req.params.poolname,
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

	// add a group to a pool
	const result = await global.access.addGroupToPool(groupObj, params.poolname, req.cookies);
	if (!result.ok) {
		res.status(result.status).send({ auth: true, error: result.message });
		return;
	}

	res.status(200).send({ auth: true });
});

/**
 * DELETE - remove a group from a pool
 * request:
 * - poolname: name of pool
 * - groupname: name of group, gid-realm
 * responses:
 * - 200: {auth: true}
 * - 400: {auth: true, error: string} malformed groupname
 * - 401: {auth: false}
 * - access error: {auth: true, error: string}
 */
router.delete("/:poolname/groups/:groupname", async (req, res) => {
	const params = {
		poolname: req.params.poolname,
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

	// remove a group from a pool
	const result = await global.access.delGroupFromPool(groupObj, params.poolname, req.cookies);
	if (!result.ok) {
		res.status(result.status).send({ auth: true, error: result.message });
		return;
	}

	res.status(200).send({ auth: true });
});
