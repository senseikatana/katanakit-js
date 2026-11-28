import { get, writable } from "svelte/store";
import { afterEach, describe, expect, it, vi } from "vitest";

import { onRequest } from "@/adapters/svelte/fetch.js";
import { onWatch } from "@/adapters/svelte/watch.js";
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

describe("svelte/onRequest", () => {
	it("resolves data into a store on success", async () => {
		defineApiConfig({ api: { baseUri: "https://example.com", endpoints: { list: "/list" } } });
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ name: "pikachu" })));

		const { data } = onRequest<{ name: string }>("api", "list");

		await vi.waitFor(() => expect(get(data)).toEqual({ name: "pikachu" }));
	});
	it("forwards URL options to the built request URL", async () => {
		defineApiConfig({ api: { baseUri: "https://example.com", endpoints: { item: "/items/:id" } } });
		const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: 7 }));
		vi.stubGlobal("fetch", fetchMock);

		const { data } = onRequest<{ id: number }>("api", "item", { params: { id: 7 } });

		await vi.waitFor(() => expect(get(data)).toEqual({ id: 7 }));
		expect(fetchMock.mock.calls[0][0]).toBe("https://example.com/items/7");
	});
});

describe("svelte/onWatch", () => {
	it("invokes the callback on change with previous value", () => {
		const captured: Array<[string, string | undefined]> = [];
		const store = writable("a");

		onWatch(store, (next, prev) => captured.push([next, prev]));
		expect(captured).toEqual([["a", undefined]]);

		store.set("b");
		expect(captured).toEqual([
			["a", undefined],
			["b", "a"],
		]);
	});
});
