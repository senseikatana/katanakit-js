// @vitest-environment jsdom
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import {
	BrowserDynamicTestingModule,
	platformBrowserDynamicTesting,
} from "@angular/platform-browser-dynamic/testing";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { onWatch } from "@/adapters/angular/watch.js";

function runInTestBed(run: () => void): void {
	TestBed.runInInjectionContext(run);
}

describe("Angular adapter — onWatch", () => {
	beforeAll(() => {
		TestBed.initTestEnvironment(BrowserDynamicTestingModule, platformBrowserDynamicTesting());
	});

	beforeEach(() => {
		TestBed.configureTestingModule({});
	});

	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it("fires the callback on creation with an undefined previous value", () => {
		const count = signal(1);
		const callback = vi.fn();

		runInTestBed(() => {
			onWatch(() => count(), callback);
		});

		TestBed.flushEffects();

		expect(callback).toHaveBeenCalledTimes(1);
		expect(callback.mock.calls[0]).toEqual([1, undefined]);
	});

	it("passes the previous value on the next change", () => {
		const count = signal(1);
		const callback = vi.fn();

		runInTestBed(() => {
			onWatch(() => count(), callback);
		});
		TestBed.flushEffects();

		count.set(2);
		TestBed.flushEffects();

		expect(callback).toHaveBeenCalledTimes(2);
		expect(callback.mock.calls[1]).toEqual([2, 1]);
	});

	it("tracks nested object reads like a deep watch", () => {
		const product = signal({ name: "a", price: 1 });
		const callback = vi.fn();

		runInTestBed(() => {
			onWatch(() => product(), callback);
		});
		TestBed.flushEffects();

		product.set({ name: "a", price: 2 });
		TestBed.flushEffects();

		expect(callback).toHaveBeenCalledTimes(2);
		expect(callback.mock.calls[1][0]).toEqual({ name: "a", price: 2 });
		expect(callback.mock.calls[1][1]).toEqual({ name: "a", price: 1 });
	});

	it("accepts the options object for API parity", () => {
		const count = signal(0);
		const callback = vi.fn();

		runInTestBed(() => {
			onWatch(() => count(), callback, { deep: true });
		});
		TestBed.flushEffects();

		count.set(7);
		TestBed.flushEffects();

		expect(callback.mock.calls[1][0]).toBe(7);
	});

	it("tracks a getter reading multiple signals", () => {
		const first = signal("a");
		const second = signal("b");
		const callback = vi.fn();

		runInTestBed(() => {
			onWatch(() => `${first()}-${second()}`, callback);
		});
		TestBed.flushEffects();

		first.set("c");
		TestBed.flushEffects();

		expect(callback.mock.calls[1][0]).toBe("c-b");
	});

	it("stops notifying after the owning scope is destroyed", () => {
		const count = signal(0);
		const callback = vi.fn();

		runInTestBed(() => {
			onWatch(() => count(), callback);
		});
		TestBed.flushEffects();

		TestBed.resetTestingModule();
		count.set(1);
		TestBed.flushEffects();

		expect(callback).toHaveBeenCalledTimes(1);
	});
});