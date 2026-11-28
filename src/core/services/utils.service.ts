import type { ConfigData, ConfigMethodEntries } from "@/types/index.js";

/**
 * UtilsService - Singleton para utilidades genéricas.
 *
 * Aplica el patrón Singleton: una única instancia que centraliza utilidades
 * de arrays, objetos, tiempo y configuración. Puro, sin I/O, seguro para SSR.
 */
export class UtilsService {
	private static instance: UtilsService;

	// Constructor privado - enforce singleton.
	private constructor() {}

	// Obtiene la instancia única del UtilsService (Singleton).
	static getInstance(): UtilsService {
		if (!UtilsService.instance) {
			UtilsService.instance = new UtilsService();
		}
		return UtilsService.instance;
	}

	/**
	 * Returns a new array with duplicate values removed, preserving first-seen order.
	 *
	 * @typeParam T - Element type.
	 * @param array - The input array.
	 * @returns A new array with unique values.
	 *
	 * @example
	 * ```ts
	 * unique([1, 2, 2, 3, 1]); // [1, 2, 3]
	 * unique(["a", "b", "a"]); // ["a", "b"]
	 * ```
	 */
	onUnique<T>(array: T[]): T[] {
		return [...new Set(array)];
	}

	/**
	 * Splits an array into chunks of the given size.
	 *
	 * @typeParam T - Element type.
	 * @param array - The input array.
	 * @param size - Number of elements per chunk (must be > 0).
	 * @returns An array of chunks.
	 * @throws {Error} If `size` is less than or equal to 0.
	 *
	 * @example
	 * ```ts
	 * chunk([1, 2, 3, 4, 5], 2); // [[1, 2], [3, 4], [5]]
	 * chunk(["a", "b", "c"], 1);  // [["a"], ["b"], ["c"]]
	 * ```
	 */
	onChunk<T>(array: T[], size: number): T[][] {
		if (size <= 0) throw new Error("Chunk size must be greater than 0");
		return Array.from({ length: Math.ceil(array.length / size) }, (_, i) =>
			array.slice(i * size, i * size + size),
		);
	}

	/**
	 * Groups array items by a key property or key selector function.
	 *
	 * @typeParam T - Element type.
	 * @param array - The input array.
	 * @param key - A property name or a function that returns the group key.
	 * @returns An object mapping group keys to arrays of items.
	 *
	 * @example
	 * ```ts
	 * const items = [
	 *   { type: "fruit", name: "apple" },
	 *   { type: "veggie", name: "carrot" },
	 *   { type: "fruit", name: "banana" },
	 * ];
	 * groupBy(items, "type");
	 * // { fruit: [{ type: "fruit", name: "apple" }, { type: "fruit", name: "banana" }], veggie: [...] }
	 * ```
	 */
	onGroupBy<T>(array: T[], key: keyof T | ((item: T) => string)): Record<string, T[]> {
		return array.reduce(
			(acc, item) => {
				const groupKey: string = typeof key === "function" ? key(item) : String(item[key]);
				if (!acc[groupKey]) {
					acc[groupKey] = [];
				}
				acc[groupKey].push(item);
				return acc;
			},
			{} as Record<string, T[]>,
		);
	}

	/**
	 * Type guard that checks whether a value is a plain object (not null, not
	 * an array).
	 *
	 * @param item - The value to test.
	 * @returns `true` if the value is a plain `Record<string, unknown>`.
	 *
	 * @example
	 * ```ts
	 * isObject({ a: 1 });       // true
	 * isObject([1, 2]);          // false
	 * isObject(null);            // false
	 * ```
	 */
	onIsObject(item: unknown): item is Record<string, unknown> {
		return typeof item === "object" && item !== null && !Array.isArray(item);
	}

	/**
	 * Deep clones a value using `structuredClone` with a JSON fallback for
	 * environments that do not support it.
	 *
	 * @typeParam T - Value type.
	 * @param value - The value to clone.
	 * @returns A deep copy of the value.
	 *
	 * @example
	 * ```ts
	 * const original = { a: { b: 1 } };
	 * const copy = deepClone(original);
	 * copy.a.b = 2;
	 * original.a.b; // 1 (unchanged)
	 * ```
	 */
	onDeepClone<T>(value: T): T {
		if (typeof structuredClone === "function") {
			return structuredClone(value);
		}
		return JSON.parse(JSON.stringify(value)) as T;
	}

	/**
	 * Deep merges `source` into a shallow copy of `target`. Nested plain
	 * objects are merged recursively. Skips prototype-pollution keys
	 * (`__proto__`, `constructor`, `prototype`).
	 *
	 * @typeParam T - Target object type.
	 * @param target - The base object (not mutated).
	 * @param source - The object to merge in.
	 * @returns A new merged object.
	 *
	 * @example
	 * ```ts
	 * const base = { a: 1, b: { c: 2, d: 3 } };
	 * const override = { b: { c: 99, e: 4 }, f: 5 };
	 * deepMerge(base, override);
	 * // { a: 1, b: { c: 99, d: 3, e: 4 }, f: 5 }
	 * ```
	 */
	onDeepMerge<T extends Record<string, unknown>>(target: T, source: Record<string, unknown>): T {
		if (!target || !source) return { ...target };
		const output = { ...target } as Record<string, unknown>;
		const dangerousKeys = new Set(["__proto__", "constructor", "prototype"]);

		for (const key of Object.keys(source)) {
			if (dangerousKeys.has(key)) continue;

			const targetVal = target[key];
			const sourceVal = source[key];

			if (UtilsService.getInstance().onIsObject(targetVal) && UtilsService.getInstance().onIsObject(sourceVal)) {
				output[key] = UtilsService.getInstance().onDeepMerge(targetVal, sourceVal);
			} else {
				output[key] = sourceVal;
			}
		}
		return output as T;
	}

	/**
	 * Picks the listed keys from an object into a new object.
	 *
	 * @typeParam T - Source object type.
	 * @typeParam K - Keys to pick.
	 * @param obj - The source object.
	 * @param keys - Array of keys to include.
	 * @returns A new object with only the picked keys.
	 *
	 * @example
	 * ```ts
	 * const user = { id: 1, name: "Alice", email: "a@b.com" };
	 * pick(user, ["id", "name"]); // { id: 1, name: "Alice" }
	 * ```
	 */
	onPick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
		return keys.reduce(
			(acc, key) => {
				if (key in obj) acc[key] = obj[key];
				return acc;
			},
			{} as Pick<T, K>,
		);
	}

	/**
	 * Omits the listed keys from an object, returning a shallow copy without
	 * them. Shallow on purpose to avoid `structuredClone` failures on
	 * non-cloneable values.
	 *
	 * @typeParam T - Source object type.
	 * @typeParam K - Keys to omit.
	 * @param obj - The source object.
	 * @param keys - Array of keys to exclude.
	 * @returns A new object without the omitted keys.
	 *
	 * @example
	 * ```ts
	 * const user = { id: 1, name: "Alice", password: "secret" };
	 * omit(user, ["password"]); // { id: 1, name: "Alice" }
	 * ```
	 */
	onOmit<T extends object, K extends keyof T>(obj: T, keys: K[]): Omit<T, K> {
		const omit = new Set(keys as readonly PropertyKey[]);
		const result: Record<string, unknown> = {};
		for (const key of Object.keys(obj as object)) {
			if (!omit.has(key)) {
				result[key] = (obj as Record<string, unknown>)[key];
			}
		}
		return result as Omit<T, K>;
	}

	/**
	 * Returns a promise that resolves after `ms` milliseconds.
	 *
	 * @param ms - Delay in milliseconds.
	 * @returns A promise that resolves after the delay.
	 *
	 * @example
	 * ```ts
	 * await onSleep(1000); // waits 1 second
	 * ```
	 */
	onSleep(ms: number): Promise<void> {
		return new Promise((resolve) => setTimeout(resolve, ms));
	}

	/**
	 * Retries an async function with a fixed delay between attempts.
	 *
	 * @typeParam T - The resolved value type.
	 * @param fn - The async function to retry.
	 * @param retries - Maximum number of retries (defaults to `3`).
	 * @param delayMs - Delay between retries in milliseconds (defaults to `1000`).
	 * @returns The resolved value of `fn`.
	 * @throws The last error if all retries are exhausted.
	 *
	 * @example
	 * ```ts
	 * const data = await retry(() => fetch("/api").then(r => r.json()), 3, 500);
	 * ```
	 */
	async onRetry<T>(fn: () => Promise<T>, retries = 3, delayMs = 1000): Promise<T> {
		try {
			return await fn();
		} catch (error) {
			if (retries <= 0) throw error;
			await UtilsService.getInstance().onSleep(delayMs);
			return UtilsService.getInstance().onRetry(fn, retries - 1, delayMs);
		}
	}

	/**
	 * Copies text to the clipboard (browser only). Returns `false` on failure
	 * or in non-browser environments (SSR).
	 *
	 * @param text - The text to copy.
	 * @returns `true` if the text was copied, `false` otherwise.
	 *
	 * @example
	 * ```ts
	 * const ok = await copyToClipboard("Hello, world!");
	 * console.log(ok); // true (in a browser with clipboard API)
	 * ```
	 */
	async onCopyToClipboard(text: string): Promise<boolean> {
		if (typeof navigator === "undefined" || !navigator.clipboard) {
			return false;
		}
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			return false;
		}
	}

	/**
	 * Parses query parameters from a URL string into a plain object.
	 * Returns an empty object for invalid URLs.
	 *
	 * @param urlString - The URL to parse.
	 * @returns An object mapping parameter names to values.
	 *
	 * @example
	 * ```ts
	 * getUrlParams("https://example.com?q=hello&page=1");
	 * // { q: "hello", page: "1" }
	 * ```
	 */
	onGetUrlParams(urlString: string): Record<string, string> {
		try {
			const url = new URL(urlString);
			return Object.fromEntries(url.searchParams.entries());
		} catch {
			return {};
		}
	}

	/**
	 * Rounds a number (or numeric string) to the specified number of decimal
	 * places. Returns `0` for non-numeric input.
	 *
	 * @param value - The number or numeric string to round.
	 * @param decimals - Number of decimal places (defaults to `2`).
	 * @returns The rounded number.
	 *
	 * @example
	 * ```ts
	 * round(3.14159, 2);   // 3.14
	 * round("5.678", 1);   // 5.7
	 * ```
	 */
	onRound(value: string | number, decimals = 2): number {
		const num = typeof value === "string" ? Number.parseFloat(value) : value;
		if (Number.isNaN(num)) return 0;
		const factor = 10 ** decimals;
		return Math.round(num * factor) / factor;
	}

	/**
	 * Computes the arithmetic mean of an array of numbers. Returns `0` for an
	 * empty array.
	 *
	 * @param numbers - The input numbers.
	 * @returns The arithmetic mean.
	 *
	 * @example
	 * ```ts
	 * average([1, 2, 3, 4, 5]); // 3
	 * average([]);               // 0
	 * ```
	 */
	onAverage(numbers: number[]): number {
		if (numbers.length === 0) return 0;
		const sum = numbers.reduce((acc, n) => acc + n, 0);
		return sum / numbers.length;
	}

	/**
	 * Splits a `define*Config` literal into its config half (props and booleans)
	 * and its method half (values declared with `function`).
	 *
	 * Shared by every `define*Config` so they all read the same way: register
	 * `config`, then return `{ config, ...methods }` as a `ConfigFacade`.
	 *
	 * @typeParam T - The literal passed to a `define*Config` call.
	 * @param input - Object literal holding props, booleans and methods.
	 * @returns The config entries and the method entries, split apart.
	 *
	 * @example
	 * ```ts
	 * const { config, methods } = splitConfig({
	 *   token: "abc",
	 *   debug: true,
	 *   send: async function () {},
	 * });
	 * // config  → { token: "abc", debug: true }
	 * // methods → { send }
	 * ```
	 */
	onSplitConfig<T extends object>(
		input: T,
	): {
		config: ConfigData<T>;
		methods: ConfigMethodEntries<T>;
	} {
		const config: Record<string, unknown> = {};
		const methods: Record<string, unknown> = {};

		for (const [key, value] of Object.entries(input)) {
			if (typeof value === "function") methods[key] = value;
			else config[key] = value;
		}

		return {
			// The split is structural, so TS cannot relate either half back to `T`.
			config: config as ConfigData<T>,
			methods: methods as ConfigMethodEntries<T>,
		};
	}
}

export const {
	onAverage,
	onRound,
	onSplitConfig,
	onUnique,
	onChunk,
	onGroupBy,
	onIsObject,
	onDeepClone,
	onDeepMerge,
	onPick,
	onOmit,
	onSleep,
	onRetry,
	onCopyToClipboard,
	onGetUrlParams,
} = UtilsService.getInstance();
