/// <reference types="bun-types" />

import {
	jsonResponse,
	onDummyJsonPostById,
	onDummyJsonPosts,
	onDummyJsonProductById,
	onDummyJsonProductCategories,
	onDummyJsonProducts,
	onDummyJsonProductsByCategory,
	onDummyJsonProductSearch,
	onDummyJsonQuotes,
	onDummyJsonRandomQuote,
	onDummyJsonUserById,
	onDummyJsonUsers,
} from "./dummyjson.service.js";
import { onGetDummyJsonSeed } from "./seed.js";

/**
 * Builds the Bun.serve `routes` table for the dummyjson.com demo.
 *
 * Maps KatanaKit's dummyjson handlers onto a Bun router: static routes,
 * `:param` routes (with typed `req.params`), per-method handlers, and a
 * `/api/*` catch-all.
 *
 * @returns A route table ready for `Bun.serve({ routes })`.
 *
 * @example
 * ```ts
 * import { onBuildDummyJsonRoutes } from "katanakit-js/adapters/bun";
 *
 * Bun.serve({
 *   routes: onBuildDummyJsonRoutes(),
 *   fetch: () => new Response("Not Found", { status: 404 }),
 * });
 * ```
 */
export function onBuildDummyJsonRoutes() {
	return {
		"/api/status": jsonResponse({ status: "ok", service: "katanakit-js/adapters/bun" }),

		// Products
		"/api/products": { GET: () => onDummyJsonProducts() },
		"/api/products/:id": {
			GET: (req: Bun.BunRequest<"/api/products/:id">) => onDummyJsonProductById(req.params.id),
		},
		"/api/products/search": {
			GET: (req: Request) => {
				const query = new URL(req.url).searchParams.get("q") ?? "";
				return onDummyJsonProductSearch(query);
			},
		},
		"/api/products/categories": { GET: () => onDummyJsonProductCategories() },
		"/api/products/category/:category": {
			GET: (req: Bun.BunRequest<"/api/products/category/:category">) =>
				onDummyJsonProductsByCategory(req.params.category),
		},

		// Users
		"/api/users": { GET: () => onDummyJsonUsers() },
		"/api/users/:id": {
			GET: (req: Bun.BunRequest<"/api/users/:id">) => onDummyJsonUserById(req.params.id),
		},

		// Posts
		"/api/posts": { GET: () => onDummyJsonPosts() },
		"/api/posts/:id": {
			GET: (req: Bun.BunRequest<"/api/posts/:id">) => onDummyJsonPostById(req.params.id),
		},

		// Quotes
		"/api/quotes": { GET: () => onDummyJsonQuotes() },
		"/api/quotes/random": { GET: () => onDummyJsonRandomQuote() },

		// Offline seed
		"/api/seed": { GET: () => jsonResponse(onGetDummyJsonSeed()) },

		// Catch-all for unmatched /api/* routes
		"/api/*": jsonResponse({ message: "Not found" }, 404),
	};
}

/** Route table type inferred from {@link onBuildDummyJsonRoutes}. */
export type DummyJsonRoutes = ReturnType<typeof onBuildDummyJsonRoutes>;
