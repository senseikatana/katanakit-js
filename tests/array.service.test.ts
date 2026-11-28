import { describe, expect, it } from "vitest";

import {
	onEvery,
	onEveryAsync,
	onFilter,
	onFilterAsync,
	onFind,
	onFindAsync,
	onFindIndex,
	onFindLast,
	onFlatMap,
	onFromEntries,
	onKeys,
	onMap,
	onMapAsync,
	onPartition,
	onReduce,
	onReduceAsync,
	onReverse,
	onSome,
	onSomeAsync,
	onSortBy,
	onValues,
} from "@/core/services/array.service";

interface Product {
	id: string;
	name: string;
	price: number;
	inStock: boolean;
}

const products: Product[] = [
	{ id: "a", name: "Alpha", price: 30, inStock: true },
	{ id: "b", name: "Beta", price: 10, inStock: false },
	{ id: "c", name: "Gamma", price: 20, inStock: true },
];

describe("nullish handling", () => {
	it("returns empty values instead of throwing for nullish input", () => {
		expect(onFilter(null, () => true)).toEqual([]);
		expect(onFilter(undefined, () => true)).toEqual([]);
		expect(onMap<Product, string>(null, (p) => p.name)).toEqual([]);
		expect(onFind(null, () => true)).toBeUndefined();
		expect(onFindLast(null, () => true)).toBeUndefined();
		expect(onFindIndex(null, () => true)).toBe(-1);
		expect(onSome(null, () => true)).toBe(false);
		expect(onEvery(null, () => true)).toBe(false);
		expect(onFlatMap<Product, string>(null, () => [])).toEqual([]);
		expect(onSortBy<Product>(null, (p) => p.price)).toEqual([]);
		expect(onReverse<Product>(null)).toEqual([]);
		expect(onKeys(null)).toEqual([]);
		expect(onValues(null)).toEqual([]);
		expect(onFromEntries(null)).toEqual({});
	});

	it("never lets 'every' be vacuously true for a missing collection", () => {
		// The trap: [].every(() => false) is true, so an empty array would
		// claim "everything passed". A missing collection must not.
		expect(onEvery([], () => false)).toBe(true);
		expect(onEvery(null, () => false)).toBe(false);
	});

	it("seeds reduce with the initial value for an empty collection", () => {
		expect(onReduce<Product, number>([], (acc) => acc + 1, 0)).toBe(0);
		expect(onReduce<Product, number>(null, (acc) => acc + 1, 0)).toBe(0);
	});
});

describe("filtering", () => {
	it("keeps only matching items and preserves order", () => {
		expect(onFilter(products, (p) => p.inStock).map((p) => p.id)).toEqual(["a", "c"]);
	});

	it("returns the first and last match", () => {
		expect(onFind(products, (p) => p.inStock)?.id).toBe("a");
		expect(onFindLast(products, (p) => p.inStock)?.id).toBe("c");
		expect(onFindIndex(products, (p) => p.id === "b")).toBe(1);
		expect(onFindIndex(products, () => false)).toBe(-1);
	});

	it("scans from the end for onFindLast", () => {
		const seen: number[] = [];
		onFindLast(products, (item, index) => {
			seen.push(index);
			return item.id === "a";
		});
		expect(seen).toEqual([2, 1, 0]);
	});

	it("splits into matching and rest", () => {
		const [inStock, soldOut] = onPartition(products, (p) => p.inStock);
		expect(inStock.map((p) => p.id)).toEqual(["a", "c"]);
		expect(soldOut.map((p) => p.id)).toEqual(["b"]);
	});

	it("passes index and array to the predicate", () => {
		const indexes: number[] = [];
		onFilter(products, (_item, index) => {
			indexes.push(index);
			return false;
		});
		expect(indexes).toEqual([0, 1, 2]);
	});
});

describe("transforming", () => {
	it("projects and flattens", () => {
		expect(onMap(products, (p) => p.name)).toEqual(["Alpha", "Beta", "Gamma"]);
		// "Alpha"(5) + "Beta"(4) + "Gamma"(5)
		expect(onFlatMap(products, (p) => p.name.split(""))).toHaveLength(14);
	});

	it("folds with the accumulator", () => {
		expect(onReduce(products, (total, p) => total + p.price, 0)).toBe(60);
	});

	it("sorts by a key without mutating the source", () => {
		const sorted = onSortBy(products, (p) => p.price);

		expect(sorted.map((p) => p.id)).toEqual(["b", "c", "a"]);
		expect(products.map((p) => p.id)).toEqual(["a", "b", "c"]);
	});

	it("sorts descending", () => {
		expect(onSortBy(products, (p) => p.price, "desc").map((p) => p.id)).toEqual(["a", "c", "b"]);
	});

	it("sorts Date keys numerically, not lexicographically", () => {
		const events = [{ at: new Date("2026-10-18") }, { at: new Date("2026-01-05") }];
		expect(onSortBy(events, (e) => e.at).map((e) => e.at.getFullYear())).toEqual([2026, 2026]);
		expect(onSortBy(events, (e) => e.at)[0].at.getMonth()).toBe(0);
	});

	it("reverses a copy without mutating the source", () => {
		expect(onReverse(products).map((p) => p.id)).toEqual(["c", "b", "a"]);
		expect(products.map((p) => p.id)).toEqual(["a", "b", "c"]);
	});
});

describe("objects", () => {
	it("narrows keys and values", () => {
		const user = { id: "1", name: "Ana", age: 33 };
		expect(onKeys(user).sort()).toEqual(["age", "id", "name"]);
		expect(onValues(user).sort()).toEqual(["1", 33, "Ana"].sort());
	});

	it("builds a record from entries", () => {
		const byId = onFromEntries(products.map((p) => [p.id, p.name] as const));
		expect(byId).toEqual({ a: "Alpha", b: "Beta", c: "Gamma" });
	});
});

describe("async", () => {
	it("maps in parallel and preserves order", async () => {
		const delays = [30, 1, 15];
		let inFlight = 0;
		let maxInFlight = 0;
		const result = await onMapAsync(products, async (p, index) => {
			inFlight += 1;
			maxInFlight = Math.max(maxInFlight, inFlight);
			// Differing delays make later items finish first, so order proves map, not timing.
			await new Promise((resolve) => setTimeout(resolve, delays[index]));
			inFlight -= 1;
			return p.id;
		});

		expect(result).toEqual(["a", "b", "c"]);
		expect(maxInFlight).toBe(products.length);
	});

	it("filters asynchronously", async () => {
		const kept = await onFilterAsync(products, async (p) => p.inStock);
		expect(kept.map((p) => p.id)).toEqual(["a", "c"]);
	});

	it("short-circuits onFindAsync once the answer is known", async () => {
		const visited: string[] = [];
		const found = await onFindAsync(products, async (p) => {
			visited.push(p.id);
			return p.id === "a";
		});

		expect(found?.id).toBe("a");
		expect(visited).toEqual(["a"]);
	});

	it("short-circuits onSomeAsync on the first match", async () => {
		const visited: string[] = [];
		const result = await onSomeAsync(products, async (p) => {
			visited.push(p.id);
			return p.inStock;
		});

		expect(result).toBe(true);
		expect(visited).toEqual(["a"]);
	});

	it("short-circuits onEveryAsync on the first failure", async () => {
		const visited: string[] = [];
		const result = await onEveryAsync(products, async (p) => {
			visited.push(p.id);
			return p.inStock;
		});

		// "a" passes (inStock), "b" fails, so "c" is never visited.
		expect(result).toBe(false);
		expect(visited).toEqual(["a", "b"]);
	});

	it("reduces sequentially", async () => {
		const order: string[] = [];
		const total = await onReduceAsync(
			products,
			async (acc, p) => {
				order.push(p.id);
				await new Promise((resolve) => setTimeout(resolve, 1));
				return acc + p.price;
			},
			0,
		);

		expect(total).toBe(60);
		expect(order).toEqual(["a", "b", "c"]);
	});

	it("returns empty values for nullish async input", async () => {
		await expect(onFilterAsync(null, async () => true)).resolves.toEqual([]);
		await expect(onMapAsync(null, async () => 1)).resolves.toEqual([]);
		await expect(onFindAsync(null, async () => true)).resolves.toBeUndefined();
		await expect(onSomeAsync(null, async () => true)).resolves.toBe(false);
		await expect(onEveryAsync(null, async () => true)).resolves.toBe(false);
		await expect(onReduceAsync(null, async (acc) => acc, 7)).resolves.toBe(7);
	});
});
