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
