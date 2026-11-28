import { afterEach, describe, expect, it, vi } from "vitest";

import {
	dummyJsonApiConfig,
	onDummyJsonPostById,
	onDummyJsonProductById,
	onDummyJsonProducts,
	onDummyJsonProductsByCategory,
	onDummyJsonProductSearch,
	onDummyJsonUserById,
} from "@/adapters/bun/dummyjson.service.js";
import { onBuildDummyJsonRoutes } from "@/adapters/bun/routes.js";
import { dummyJsonSeed, onGetDummyJsonSeed } from "@/adapters/bun/seed.js";
import { defineApiConfig } from "@/core/services/http.service.js";

afterEach(() => {
	vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

describe("bun/dummyjson.service", () => {
	it("lists products from the dummyjson API", async () => {
		defineApiConfig(dummyJsonApiConfig);
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(jsonResponse({ products: [{ id: 1, title: "iPhone X" }] })),
		);

		const response = await onDummyJsonProducts();

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ products: [{ id: 1, title: "iPhone X" }] });
	});

	it("fetches a product by id using the right URL", async () => {
		defineApiConfig(dummyJsonApiConfig);
		const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: 42, title: "Widget" }));
		vi.stubGlobal("fetch", fetchMock);

		const response = await onDummyJsonProductById("42");

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ id: 42, title: "Widget" });
		expect(String(fetchMock.mock.calls[0][0])).toBe("https://dummyjson.com/products/42");
	});

	it("returns a safe error response on failure", async () => {
		defineApiConfig(dummyJsonApiConfig);
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ message: "nope" }, 404)));

		const response = await onDummyJsonProductById("999");

		expect(response.status).toBe(404);
		expect(((await response.json()) as { message: string }).message).toContain("HTTP Error");
	});
});

describe("bun/seed", () => {
	it("returns the seed data", () => {
		expect(onGetDummyJsonSeed()).toEqual(dummyJsonSeed);
		expect(dummyJsonSeed.products.length).toBeGreaterThan(0);
		expect(dummyJsonSeed.products[0]).toHaveProperty("title");
		expect(dummyJsonSeed.users[0]).toHaveProperty("username");
	});
});

describe("bun/routes", () => {
	it("builds the dummyjson route table", () => {
		const routes = onBuildDummyJsonRoutes();

		expect(routes).toHaveProperty("/api/status");
		expect(routes).toHaveProperty("/api/products");
		expect(routes).toHaveProperty("/api/products/:id");
		expect(routes).toHaveProperty("/api/products/search");
		expect(routes).toHaveProperty("/api/products/category/:category");
		expect(routes).toHaveProperty("/api/users/:id");
		expect(routes).toHaveProperty("/api/posts");
		expect(routes).toHaveProperty("/api/quotes/random");
		expect(routes).toHaveProperty("/api/seed");
		expect(routes).toHaveProperty("/api/*");
	});
});

describe("bun/dummyjson URL building", () => {
	/** Every endpoint whose path or query is filled in at call time. */
	const cases: Array<
		[name: string, call: (arg: string) => Promise<Response>, arg: string, expected: string]
	> = [
		["productById", onDummyJsonProductById, "42", "https://dummyjson.com/products/42"],
		[
			"productSearch",
			onDummyJsonProductSearch,
			"iphone",
			"https://dummyjson.com/products/search?q=iphone",
		],
		[
			"productByCategory",
			onDummyJsonProductsByCategory,
			"smartphones",
			"https://dummyjson.com/products/category/smartphones",
		],
		["userById", onDummyJsonUserById, "7", "https://dummyjson.com/users/7"],
		["postById", onDummyJsonPostById, "3", "https://dummyjson.com/posts/3"],
	];

	for (const [name, call, arg, expected] of cases) {
		it(`builds the ${name} URL`, async () => {
			defineApiConfig(dummyJsonApiConfig);
			const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }));
			vi.stubGlobal("fetch", fetchMock);

			await call(arg);

			expect(String(fetchMock.mock.calls[0][0])).toBe(expected);
		});
	}
});
