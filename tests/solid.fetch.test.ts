// @vitest-environment jsdom
import { createRoot, createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { onRequest } from "@/adapters/solid/fetch.js";
import { onWatch } from "@/adapters/solid/watch.js";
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

describe("solid/onRequest", () => {
	it("resolves data into a signal on success", async () => {
		defineApiConfig({ api: { baseUri: "https://example.com", endpoints: { list: "/list" } } });
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ name: "pikachu" })));

		const accessors: (() => { name: string } | null)[] = [];
		createRoot(() => {
			const { data } = onRequest<{ name: string }>("api", "list");
			accessors.push(data);
		});

		await vi.waitFor(() => expect(accessors[0]()).toEqual({ name: "pikachu" }));
	});
	it("forwards URL options to the built request URL", async () => {
		defineApiConfig({ api: { baseUri: "https://example.com", endpoints: { item: "/items/:id" } } });
		const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: 7 }));
		vi.stubGlobal("fetch", fetchMock);

		const items: (() => { id: number } | null)[] = [];
		createRoot(() => {
			const { data } = onRequest<{ id: number }>("api", "item", { params: { id: 7 } });
			items.push(data);
		});

		await vi.waitFor(() => expect(items[0]()).toEqual({ id: 7 }));
		expect(fetchMock.mock.calls[0][0]).toBe("https://example.com/items/7");
	});
});

describe("solid/onWatch", () => {
	it("invokes the callback on change with previous value", async () => {
		const captured: Array<[string, string | undefined]> = [];

		createRoot(() => {
			const [value, setValue] = createSignal("a");
			onWatch(
				() => value(),
				(next, prev) => captured.push([next, prev]),
			);
			// Defer so the effect's initial run observes "a" before the change.
			queueMicrotask(() => setValue("b"));
		});

		await vi.waitFor(() =>
			expect(captured).toEqual([
				["a", undefined],
				["b", "a"],
			]),
		);
	});
});
