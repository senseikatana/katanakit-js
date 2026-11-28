import { onFetch } from "@/core/services/http.service.js";
import type { FetchResult } from "@/types/index.js";

/** Base URL of the public dummyjson.com REST API. */
export const DUMMYJSON_BASE_URL = "https://dummyjson.com";

/** Endpoints of the dummyjson.com REST API (relative to {@link DUMMYJSON_BASE_URL}). */
const DUMMYJSON_ENDPOINTS = {
	products: "/products",
	productById: "/products/:id",
	productSearch: "/products/search",
	productCategories: "/products/categories",
	productByCategory: "/products/category/:category",
	users: "/users",
	userById: "/users/:id",
	posts: "/posts",
	postById: "/posts/:id",
	quotes: "/quotes",
	quoteRandom: "/quotes/random",
};

/**
 * The dummyjson.com API definition — plain data, so importing this module runs
 * nothing and hits no network.
 *
 * Register it once with `defineApiConfig` before any {@link onDummyJsonProducts}-style
 * handler; there is no separate init call to remember.
 *
 * @example
 * ```ts
 * import { defineApiConfig } from "katanakit-js";
 * import { dummyJsonApiConfig, onDummyJsonProducts } from "katanakit-js/adapters/bun";
 *
 * defineApiConfig(dummyJsonApiConfig);
 *
 * const response = await onDummyJsonProducts();
 * ```
 */
export const dummyJsonApiConfig = {
	dummyjson: {
		baseUri: DUMMYJSON_BASE_URL,
		endpoints: DUMMYJSON_ENDPOINTS,
	},
};

/**
 * Converts a Safe Result into a JSON {@link Response}.
 *
 * @param result - The Safe Result from `onFetch`.
 * @returns A JSON `Response` with the data or error body.
 */
function toResponse<T>(result: FetchResult<T>): Response {
	if (result.ok) {
		return jsonResponse(result.data);
	}
	return jsonResponse(
		{ message: result.error.message, details: result.error.details },
		result.error.status || 500,
	);
}

/** Serializes `data` into a JSON {@link Response}. */
export function jsonResponse(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

/**
 * Lists products from dummyjson.com.
 *
 * @returns A JSON `Response` wrapping the product list.
 */
export async function onDummyJsonProducts(): Promise<Response> {
	return toResponse(await onFetch("dummyjson", "products"));
}

/**
 * Fetches a single product by id.
 *
 * @param id - The product id.
 * @returns A JSON `Response` wrapping the product.
 */
export async function onDummyJsonProductById(id: string): Promise<Response> {
	return toResponse(await onFetch("dummyjson", "productById", { params: { id } }));
}

/**
 * Searches products by a free-text query.
 *
 * @param query - The search term.
 * @returns A JSON `Response` wrapping the search results.
 */
export async function onDummyJsonProductSearch(query: string): Promise<Response> {
	return toResponse(await onFetch("dummyjson", "productSearch", { query: { q: query } }));
}

/**
 * Lists all product categories.
 *
 * @returns A JSON `Response` wrapping the category list.
 */
export async function onDummyJsonProductCategories(): Promise<Response> {
	return toResponse(await onFetch("dummyjson", "productCategories"));
}

/**
 * Lists products within a category.
 *
 * @param category - The category slug (e.g. `smartphones`).
 * @returns A JSON `Response` wrapping the products.
 */
export async function onDummyJsonProductsByCategory(category: string): Promise<Response> {
	return toResponse(await onFetch("dummyjson", "productByCategory", { params: { category } }));
}

/**
 * Lists users from dummyjson.com.
 *
 * @returns A JSON `Response` wrapping the user list.
 */
export async function onDummyJsonUsers(): Promise<Response> {
	return toResponse(await onFetch("dummyjson", "users"));
}

/**
 * Fetches a single user by id.
 *
 * @param id - The user id.
 * @returns A JSON `Response` wrapping the user.
 */
export async function onDummyJsonUserById(id: string): Promise<Response> {
	return toResponse(await onFetch("dummyjson", "userById", { params: { id } }));
}

/**
 * Lists posts from dummyjson.com.
 *
 * @returns A JSON `Response` wrapping the post list.
 */
export async function onDummyJsonPosts(): Promise<Response> {
	return toResponse(await onFetch("dummyjson", "posts"));
}

/**
 * Fetches a single post by id.
 *
 * @param id - The post id.
 * @returns A JSON `Response` wrapping the post.
 */
export async function onDummyJsonPostById(id: string): Promise<Response> {
	return toResponse(await onFetch("dummyjson", "postById", { params: { id } }));
}

/**
 * Lists quotes from dummyjson.com.
 *
 * @returns A JSON `Response` wrapping the quote list.
 */
export async function onDummyJsonQuotes(): Promise<Response> {
	return toResponse(await onFetch("dummyjson", "quotes"));
}

/**
 * Fetches a random quote from dummyjson.com.
 *
 * @returns A JSON `Response` wrapping the quote.
 */
export async function onDummyJsonRandomQuote(): Promise<Response> {
	return toResponse(await onFetch("dummyjson", "quoteRandom"));
}
