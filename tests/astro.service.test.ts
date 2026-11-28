import { describe, expect, it } from "vitest";

import {
	AstroCollections,
	findEntry,
	paginate,
	pathsFrom,
	pathsFromValues,
	staticPaths,
	uniqueValues,
} from "@/adapters/astro/astro.service.js";

describe("AstroCollections", () => {
	it("exposes one singleton and the module-level helpers", () => {
		const service = AstroCollections.getInstance();
		expect(AstroCollections.getInstance()).toBe(service);

		const entries = [
			{ slug: "hello", title: "Hello" },
			{ id: "world", title: "World" },
		];

		expect(
			pathsFrom(entries, {
				propsFrom: (entry) => ({ title: entry.title }),
			}),
		).toEqual([
			{ params: { slug: "hello" }, props: { title: "Hello" } },
			{ params: { slug: "world" }, props: { title: "World" } },
		]);
		expect(service.pathsFrom(entries)).toEqual(pathsFrom(entries));
		expect(findEntry(entries, "world")).toBe(entries[1]);
		expect(paginate(entries, 1)).toHaveLength(2);
		expect(pathsFromValues(["news"], "category")[0]?.params.category).toBe("news");
		expect(
			uniqueValues([{ tags: ["astro"] }, { tags: ["astro", "ts"] }], (item) => item.tags),
		).toEqual(["astro", "ts"]);
	});

	it("fetches a collection through the singleton and returns safe errors", async () => {
		const result = await staticPaths(async (name) => [{ id: name }], "posts");
		expect(result).toEqual({
			data: [{ params: { slug: "posts" }, props: { id: "posts" } }],
			error: null,
			ok: true,
		});

		const failed = await staticPaths(async () => {
			throw new Error("unavailable");
		}, "posts");
		expect(failed.ok).toBe(false);
		if (!failed.ok) expect(failed.error.details).toBe("unavailable");
	});
});
