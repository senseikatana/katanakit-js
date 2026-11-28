import { afterEach, describe, expect, it, vi } from "vitest";

import {
	CacheDecorator,
	LoggerDecorator,
	RetryDecorator,
} from "@/infrastructure/decorators/index.js";

describe("RetryDecorator", () => {
	it("retries until the call succeeds", async () => {
		vi.useFakeTimers();
		const fn = vi
			.fn<() => Promise<string>>()
			.mockRejectedValueOnce(new Error("first"))
			.mockRejectedValueOnce(new Error("second"))
			.mockResolvedValueOnce("ok");
		const wrapped = RetryDecorator(fn, 2, 100);

		const pending = wrapped();
		await vi.advanceTimersByTimeAsync(100);
		await vi.advanceTimersByTimeAsync(100);

		await expect(pending).resolves.toBe("ok");
		expect(fn).toHaveBeenCalledTimes(3);
	});

	it("propagates the last error after exhausting retries", async () => {
		vi.useFakeTimers();
		const fn = vi.fn<() => Promise<number>>().mockRejectedValue(new Error("always"));
		const wrapped = RetryDecorator(fn, 2, 50);

		const pending = wrapped();
		const assertion = expect(pending).rejects.toThrow("always");
		await vi.advanceTimersByTimeAsync(50);
		await vi.advanceTimersByTimeAsync(50);

		await assertion;
		expect(fn).toHaveBeenCalledTimes(3);
	});

	it("does not delay when the delay is zero", async () => {
		const fn = vi
			.fn<() => Promise<string>>()
			.mockRejectedValueOnce(new Error("once"))
			.mockResolvedValueOnce("ok");
		const wrapped = RetryDecorator(fn, 1, 0);

		await expect(wrapped()).resolves.toBe("ok");
		expect(fn).toHaveBeenCalledTimes(2);
	});

	afterEach(() => {
		vi.useRealTimers();
	});
});

describe("CacheDecorator", () => {
	const namedFn = async (value: number): Promise<number> => value * 2;

	it("memoizes by serialized arguments", async () => {
		const fn = vi.fn(namedFn);
		const getCached = CacheDecorator(fn);

		await getCached(2);
		await getCached(2);
		await getCached(3);

		expect(fn).toHaveBeenCalledTimes(2);
		expect(await getCached(2)).toBe(4);
	});

	it("uses the custom key function when provided", async () => {
		const fn = vi.fn(namedFn);
		const getCached = CacheDecorator(fn, { keyFn: (value) => `bucket:${value}` });

		await getCached(5);
		await getCached(5);

		expect(fn).toHaveBeenCalledTimes(1);
	});

	it("expires entries after the ttl", async () => {
		vi.useFakeTimers();
		const fn = vi.fn(namedFn);
		const getCached = CacheDecorator(fn, { ttlMs: 1000 });

		await getCached(2);
		await vi.advanceTimersByTimeAsync(1001);
		await getCached(2);

		expect(fn).toHaveBeenCalledTimes(2);
	});

	it("exposes onClearCache and onCacheSize", async () => {
		const getCached = CacheDecorator(namedFn);

		await getCached(1);
		await getCached(2);
		expect(getCached.onCacheSize()).toBe(2);

		getCached.onClearCache();
		expect(getCached.onCacheSize()).toBe(0);
	});

	it("keeps entries of distinct decorated functions separate", async () => {
		const getA = CacheDecorator(async (value: number) => value + 1);
		const getB = CacheDecorator(async (value: number) => value + 1);

		await getA(1);
		await getB(1);

		expect(getA.onCacheSize()).toBe(1);
		expect(getB.onCacheSize()).toBe(1);
	});

	afterEach(() => {
		vi.useRealTimers();
	});
});

describe("LoggerDecorator", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("logs start and success for a resolved call", async () => {
		const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
		const traced = LoggerDecorator(async (value: number) => value * 2, "double");

		await traced(21);

		expect(log.mock.calls[0]?.[0]).toMatch(/double start/);
		expect(log.mock.calls[1]?.[0]).toMatch(/double ok \(.*ms\)/);
		expect(log.mock.calls[1]?.[1]).toEqual({ result: 42 });
	});

	it("logs the failure and rethrows", async () => {
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
		const traced = LoggerDecorator(async () => {
			throw new Error("nope");
		}, "flaky");

		await expect(traced()).rejects.toThrow("nope");

		expect(errorSpy.mock.calls[0]?.[0]).toMatch(/flaky error/);
	});

	it("traces synchronous success and failures", () => {
		const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

		const value = LoggerDecorator((x: number) => x + 1, "sync")(1);
		expect(value).toBe(2);
		expect(log.mock.calls[0]?.[0]).toMatch(/sync start/);
		expect(log.mock.calls[1]?.[0]).toMatch(/sync ok/);

		expect(() => LoggerDecorator(() => {
			throw new Error("sync-boom");
		}, "sync-boom")()).toThrow("sync-boom");
		expect(errorSpy.mock.calls[0]?.[0]).toMatch(/sync-boom error/);
	});
});

describe("composition", () => {
	it("composes retry around a traced function", async () => {
		vi.useFakeTimers();
		const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
		const fn = vi
			.fn<() => Promise<string>>()
			.mockRejectedValueOnce(new Error("first"))
			.mockResolvedValueOnce("done");
		const robust = RetryDecorator(LoggerDecorator(fn, "flaky"), 1, 50);

		const pending = robust();
		await vi.advanceTimersByTimeAsync(50);

		await expect(pending).resolves.toBe("done");
		expect(fn).toHaveBeenCalledTimes(2);
		expect(log).toHaveBeenCalled();
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});
});