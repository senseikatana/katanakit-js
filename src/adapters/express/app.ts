import type { Application } from "express";

import { onExpressCreate, onExpressGetApp, onExpressStart } from "./server.js";

/** Lazily-resolved Express app instance (created on first access). */
let appInstance: Application | null = null;

function getApp(): Application {
	return (appInstance ??= onExpressCreate());
}

/**
 * Re-exported Express application instance (lazy — built on first access so
 * importing this module has no side effects).
 *
 * @example
 * ```ts
 * import { app } from "katanakit-js/adapters/express";
 * app.get("/custom", (req, res) => res.json({ ok: true }));
 * ```
 */
export const app: Application = new Proxy({} as Application, {
	get(_target, prop: string | symbol) {
		const real = getApp();
		const value = Reflect.get(real, prop, real);
		return typeof value === "function" ? value.bind(real) : value;
	},
});

/**
 * Get the Express application instance.
 *
 * @example
 * ```ts
 * import { onGetApp } from "katanakit-js/adapters/express";
 * const expressApp = onGetApp();
 * ```
 */
export const onGetApp = onExpressGetApp;

/**
 * Start the Express HTTP server.
 *
 * @example
 * ```ts
 * import { onStart } from "katanakit-js/adapters/express";
 * onStart(3000, "localhost");
 * ```
 */
export const onStart = onExpressStart;
