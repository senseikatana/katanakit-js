/**
 * Null-safe, type-safe array and object collection helpers.
 *
 * Every helper accepts `null` / `undefined` and returns a sensible empty
 * value instead of throwing, because collection data usually arrives from an
 * external REST API where a missing field is normal rather than exceptional.
 * The synchronous helpers never mutate their input — `Array.prototype.sort`
 * and `reverse` do, which makes them unsafe to hand a result from a shared
 * cache or a store selector.
 *
 * Asynchronous helpers differ deliberately: `mapAsync` and `filterAsync`
 * run every callback in parallel and preserve input order, while
 * `findAsync`, `someAsync` and `everyAsync` short-circuit as soon as
 * the answer is known, because issuing the remaining calls would only waste
 * network round-trips.
 */

type NullableArray<T> = readonly T[] | null | undefined;

/**
 * `ArrayService` — singleton facade for collection helpers.
 *
 * @example
 * ```ts
 * const arrays = ArrayService.getInstance();
 * arrays.filter(products, (product) => product.inStock);
 * ```
 */
export class ArrayService {
	private static instance: ArrayService;

	private constructor() {}

	static getInstance(): ArrayService {
		if (!ArrayService.instance) {
			ArrayService.instance = new ArrayService();
		}
		return ArrayService.instance;
	}

	/* ---------------------------------------------------------------------- */
	/* Filtering                                                              */
	/* ---------------------------------------------------------------------- */

	/**
	 * Keeps the items that satisfy `predicate`. Returns `[]` for nullish input.
	 *
	 * @param array - Source collection, possibly nullish.
	 * @param predicate - Receives the item, its index and the source array.
	 * @returns A new array of matching items.
	 *
	 * @example
	 * ```ts
	 * filter(products, (product) => product.inStock);
	 * filter(undefined, () => true); // []
	 * ```
	 */
	filter<T>(
		array: NullableArray<T>,
		predicate: (item: T, index: number, array: readonly T[]) => boolean,
	): T[] {
		return array ? [...array].filter(predicate) : [];
	}

	/**
	 * Returns the first item satisfying `predicate`, or `undefined`.
	 *
	 * @param array - Source collection, possibly nullish.
	 * @param predicate - Receives the item, its index and the source array.
	 * @returns The first match, or `undefined`.
	 */
	find<T>(
		array: NullableArray<T>,
		predicate: (item: T, index: number, array: readonly T[]) => boolean,
	): T | undefined {
		return array ? array.find(predicate) : undefined;
	}

	/**
	 * Returns the last item satisfying `predicate`, or `undefined`.
	 *
	 * Implemented with an explicit reverse scan rather than
	 * `Array.prototype.findLast`, so it typechecks under the project's ES2022
	 * `lib` and keeps working on any runtime.
	 *
	 * @param array - Source collection, possibly nullish.
	 * @param predicate - Receives the item, its index and the source array.
	 * @returns The last match, or `undefined`.
	 */
	findLast<T>(
		array: NullableArray<T>,
		predicate: (item: T, index: number, array: readonly T[]) => boolean,
	): T | undefined {
		if (!array) return undefined;
		for (let index = array.length - 1; index >= 0; index -= 1) {
			if (predicate(array[index], index, array)) return array[index];
		}
		return undefined;
	}

	/**
	 * Returns the index of the first match, or `-1`.
	 *
	 * @param array - Source collection, possibly nullish.
	 * @param predicate - Receives the item, its index and the source array.
	 * @returns The index of the first match, or `-1`.
	 */
	findIndex<T>(
		array: NullableArray<T>,
		predicate: (item: T, index: number, array: readonly T[]) => boolean,
	): number {
		return array ? array.findIndex(predicate) : -1;
	}

	/**
	 * Returns `true` when at least one item satisfies `predicate`. Nullish input
	 * is `false`, never `true`.
	 *
	 * @param array - Source collection, possibly nullish.
	 * @param predicate - Receives the item, its index and the source array.
	 * @returns Whether any item matches.
	 */
	some<T>(
		array: NullableArray<T>,
		predicate: (item: T, index: number, array: readonly T[]) => boolean,
	): boolean {
		return array ? array.some(predicate) : false;
	}

	/**
	 * Returns `true` when every item satisfies `predicate`. Nullish input is
	 * `false`, because "every item passed" must not be vacuously true for a
	 * collection that does not exist.
	 *
	 * @param array - Source collection, possibly nullish.
	 * @param predicate - Receives the item, its index and the source array.
	 * @returns Whether all items match.
	 */
	every<T>(
		array: NullableArray<T>,
		predicate: (item: T, index: number, array: readonly T[]) => boolean,
	): boolean {
		return array ? array.every(predicate) : false;
	}

	/**
	 * Splits the collection into `[matching, rest]`. Nullish input yields
	 * `[[], []]`.
	 *
	 * @param array - Source collection, possibly nullish.
	 * @param predicate - Receives the item, its index and the source array.
	 * @returns A tuple of the matching items and the rest.
	 *
	 * @example
	 * ```ts
	 * const [inStock, soldOut] = partition(products, (p) => p.inStock);
	 * ```
	 */
	partition<T>(
		array: NullableArray<T>,
		predicate: (item: T, index: number, array: readonly T[]) => boolean,
	): [T[], T[]] {
		if (!array) return [[], []];

		const matching: T[] = [];
		const rest: T[] = [];

		for (let index = 0; index < array.length; index += 1) {
			const item = array[index];
			const bucket = predicate(item, index, array) ? matching : rest;
			bucket.push(item);
		}

		return [matching, rest];
	}

	/* ---------------------------------------------------------------------- */
	/* Transforming                                                           */
	/* ---------------------------------------------------------------------- */

	/**
	 * Projects every item through `transform`. Returns `[]` for nullish input.
	 *
	 * @typeParam T - Source element type.
	 * @typeParam U - Projected element type.
	 * @param array - Source collection, possibly nullish.
	 * @param transform - Receives the item, its index and the source array.
	 * @returns A new array of projected values.
	 */
	map<T, U>(
		array: NullableArray<T>,
		transform: (item: T, index: number, array: readonly T[]) => U,
	): U[] {
		return array ? array.map(transform) : [];
	}

	/**
	 * Maps each item to a collection and flattens one level. Returns `[]` for
	 * nullish input.
	 *
	 * @typeParam T - Source element type.
	 * @typeParam U - Flattened element type.
	 * @param array - Source collection, possibly nullish.
	 * @param transform - Returns an iterable of `U` per item.
	 * @returns A new flattened array.
	 */
	flatMap<T, U>(
		array: NullableArray<T>,
		transform: (item: T, index: number, array: readonly T[]) => readonly U[],
	): U[] {
		return array ? array.flatMap(transform) : [];
	}

	/**
	 * Folds the collection into a single value. `initial` is required, so the
	 * return type is unambiguous even for an empty or nullish collection.
	 *
	 * @typeParam T - Source element type.
	 * @typeParam U - Accumulator type.
	 * @param array - Source collection, possibly nullish.
	 * @param reducer - Receives the accumulator, the item and its index.
	 * @param initial - Seed value.
	 * @returns The accumulated value.
	 */
	reduce<T, U>(
		array: NullableArray<T>,
		reducer: (accumulator: U, item: T, index: number) => U,
		initial: U,
	): U {
		return array ? array.reduce(reducer, initial) : initial;
	}

	/**
	 * Sorts a **copy** of the collection by a derived key. `Array.prototype.sort`
	 * mutates in place, which would corrupt a shared array coming from a store
	 * or a cache; this never does.
	 *
	 * @typeParam T - Source element type.
	 * @param array - Source collection, possibly nullish.
	 * @param selector - Derives the comparable value from an item.
	 * @param direction - `"asc"` (default) or `"desc"`.
	 * @returns A new sorted array.
	 *
	 * @example
	 * ```ts
	 * sortBy(products, (product) => product.price, "desc");
	 * ```
	 */
	sortBy<T>(
		array: NullableArray<T>,
		selector: (item: T) => number | string | bigint | boolean | Date,
		direction: "asc" | "desc" = "asc",
	): T[] {
		if (!array) return [];
		const sign = direction === "desc" ? -1 : 1;
		return [...array].sort((left, right) => {
			const a = selector(left);
			const b = selector(right);
			if (a instanceof Date && b instanceof Date) return sign * (a.getTime() - b.getTime());
			if (a === b) return 0;
			return sign * (a < b ? -1 : 1);
		});
	}

	/**
	 * Returns a reversed **copy**. The native `reverse` mutates in place.
	 *
	 * @param array - Source collection, possibly nullish.
	 * @returns A new reversed array.
	 */
	reverse<T>(array: NullableArray<T>): T[] {
		return array ? [...array].reverse() : [];
	}

	/* ---------------------------------------------------------------------- */
	/* Objects                                                                */
	/* ---------------------------------------------------------------------- */

	/**
	 * Typed `Object.keys`. The native call returns `string[]`, losing the key
	 * union of the object it was given.
	 *
	 * @typeParam T - Object type.
	 * @param object - Source object, possibly nullish.
	 * @returns The object keys as a `keyof` array.
	 *
	 * @example
	 * ```ts
	 * keys(user); // ("id" | "name" | "email")[]
	 * ```
	 */
	keys<T extends object>(object: T | null | undefined): (keyof T)[] {
		return object ? (Object.keys(object) as (keyof T)[]) : [];
	}

	/**
	 * Typed `Object.values`. The native call returns `unknown[]`.
	 *
	 * @typeParam T - Object type.
	 * @param object - Source object, possibly nullish.
	 * @returns The object values.
	 */
	values<T extends object>(object: T | null | undefined): T[keyof T][] {
		return object ? (Object.values(object) as T[keyof T][]) : [];
	}

	/**
	 * Typed `Object.fromEntries`. Returns `{}` for nullish input.
	 *
	 * @typeParam K - Key type.
	 * @typeParam V - Value type.
	 * @param entries - Entry pairs, possibly nullish.
	 * @returns A new record.
	 *
	 * @example
	 * ```ts
	 * fromEntries(products.map((p) => [p.id, p.name] as const));
	 * ```
	 */
	fromEntries<K extends PropertyKey, V>(
		entries: readonly (readonly [K, V])[] | null | undefined,
	): Record<K, V> {
		return entries ? (Object.fromEntries(entries) as Record<K, V>) : ({} as Record<K, V>);
	}

	/* ---------------------------------------------------------------------- */
	/* Asynchronous                                                            */
	/* ---------------------------------------------------------------------- */

	/**
	 * Keeps the items whose async predicate resolves truthy. Every predicate runs
	 * in parallel and the input order is preserved.
	 *
	 * @param array - Source collection, possibly nullish.
	 * @param predicate - Async test per item.
	 * @returns A promise of the matching items.
	 */
	async filterAsync<T>(
		array: NullableArray<T>,
		predicate: (item: T, index: number) => Promise<boolean>,
	): Promise<T[]> {
		if (!array || array.length === 0) return [];
		const verdicts = await Promise.all(array.map(predicate));
		return array.filter((_, index) => verdicts[index]);
	}

	/**
	 * Projects every item through an async transform, in parallel, preserving
	 * input order.
	 *
	 * @typeParam T - Source element type.
	 * @typeParam U - Projected element type.
	 * @param array - Source collection, possibly nullish.
	 * @param transform - Async projection per item.
	 * @returns A promise of the projected values.
	 */
	async mapAsync<T, U>(
		array: NullableArray<T>,
		transform: (item: T, index: number) => Promise<U>,
	): Promise<U[]> {
		if (!array || array.length === 0) return [];
		return Promise.all(array.map(transform));
	}

	/**
	 * Returns the first item whose async predicate resolves truthy. Short
	 * circuits: later predicates are never invoked.
	 *
	 * @param array - Source collection, possibly nullish.
	 * @param predicate - Async test per item.
	 * @returns A promise of the first match, or `undefined`.
	 */
	async findAsync<T>(
		array: NullableArray<T>,
		predicate: (item: T, index: number) => Promise<boolean>,
	): Promise<T | undefined> {
		if (!array) return undefined;
		for (let index = 0; index < array.length; index += 1) {
			if (await predicate(array[index], index)) return array[index];
		}
		return undefined;
	}

	/**
	 * Returns `true` when at least one async predicate resolves truthy. Short
	 * circuits on the first match.
	 *
	 * @param array - Source collection, possibly nullish.
	 * @param predicate - Async test per item.
	 * @returns A promise of whether any item matches.
	 */
	async someAsync<T>(
		array: NullableArray<T>,
		predicate: (item: T, index: number) => Promise<boolean>,
	): Promise<boolean> {
		if (!array) return false;
		for (let index = 0; index < array.length; index += 1) {
			if (await predicate(array[index], index)) return true;
		}
		return false;
	}

	/**
	 * Returns `true` when every async predicate resolves truthy. Short circuits
	 * on the first failure.
	 *
	 * @param array - Source collection, possibly nullish.
	 * @param predicate - Async test per item.
	 * @returns A promise of whether all items match.
	 */
	async everyAsync<T>(
		array: NullableArray<T>,
		predicate: (item: T, index: number) => Promise<boolean>,
	): Promise<boolean> {
		if (!array || array.length === 0) return false;
		for (let index = 0; index < array.length; index += 1) {
			if (!(await predicate(array[index], index))) return false;
		}
		return true;
	}

	/**
	 * Folds the collection with an async reducer, sequentially — a reduce that
	 * ran in parallel could not be ordered.
	 *
	 * @typeParam T - Source element type.
	 * @typeParam U - Accumulator type.
	 * @param array - Source collection, possibly nullish.
	 * @param reducer - Async step receiving the accumulator, the item and its index.
	 * @param initial - Seed value.
	 * @returns A promise of the accumulated value.
	 */
	async reduceAsync<T, U>(
		array: NullableArray<T>,
		reducer: (accumulator: U, item: T, index: number) => Promise<U>,
		initial: U,
	): Promise<U> {
		if (!array) return initial;
		let accumulator = initial;
		for (let index = 0; index < array.length; index += 1) {
			accumulator = await reducer(accumulator, array[index], index);
		}
		return accumulator;
	}
}

export const {
	filter: onFilter,
	find: onFind,
	findLast: onFindLast,
	findIndex: onFindIndex,
	some: onSome,
	every: onEvery,
	partition: onPartition,
	map: onMap,
	flatMap: onFlatMap,
	reduce: onReduce,
	sortBy: onSortBy,
	reverse: onReverse,
	keys: onKeys,
	values: onValues,
	fromEntries: onFromEntries,
	filterAsync: onFilterAsync,
	mapAsync: onMapAsync,
	findAsync: onFindAsync,
	someAsync: onSomeAsync,
	everyAsync: onEveryAsync,
	reduceAsync: onReduceAsync,
} = ArrayService.getInstance();
