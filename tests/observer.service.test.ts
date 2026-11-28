// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
	onIsSupported,
	onLazyLoaderHas,
	onLazyLoaderInit,
	onLazyLoaderStop,
	onLazyLoaderStopAll,
	onObserverCreate,
	onObserverDisconnect,
	onObserverDisconnectAll,
	onObserverHas,
	onObserverKeys,
	onObserverObserve,
	onObserverObserveAll,
	onObserverUnobserve,
} from "@/infrastructure/observer/observer.service";

interface FakeIntersectionObserverInstance {
	targets: Element[];
	options: IntersectionObserverInit;
	callback: IntersectionObserverCallback;
	disconnect: ReturnType<typeof vi.fn>;
	trigger: (entries: Array<{ isIntersecting: boolean; target: Element }>) => void;
}

function installFakeIntersectionObserver(): {
	instances: FakeIntersectionObserverInstance[];
} {
	const instances: FakeIntersectionObserverInstance[] = [];

	class FakeIntersectionObserver {
		readonly targets: Element[] = [];
		readonly options: IntersectionObserverInit;
		readonly callback: IntersectionObserverCallback;
		readonly disconnect = vi.fn(() => {
			this.targets.length = 0;
		});

		constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit) {
			this.callback = callback;
			this.options = options;
			instances.push(this);
		}

		observe(target: Element) {
			this.targets.push(target);
		}

		unobserve(target: Element) {
			const index = this.targets.indexOf(target);
			if (index >= 0) this.targets.splice(index, 1);
		}

		trigger(entries: Array<{ isIntersecting: boolean; target: Element }>) {
			this.callback(entries as IntersectionObserverEntry[], this as unknown as IntersectionObserver);
		}
	}

	vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);

	return { instances };
}

let fake: { instances: FakeIntersectionObserverInstance[] };

beforeEach(() => {
	fake = installFakeIntersectionObserver();
	document.body.innerHTML = "";
	onObserverDisconnectAll();
	onLazyLoaderStopAll();
});

describe("observer service", () => {
	it("reports support when IntersectionObserver exists", () => {
		expect(onIsSupported()).toBe(true);
	});

	it("creates and registers an observer under a key", () => {
		const callback = vi.fn();
		onObserverCreate("hero", callback, { threshold: 0.5 });

		expect(onObserverHas("hero")).toBe(true);
		expect(onObserverKeys()).toContain("hero");
		expect(fake.instances).toHaveLength(1);
		expect(fake.instances[0].options.threshold).toBe(0.5);
	});

	it("observes targets by element and selector", () => {
		onObserverCreate("list", vi.fn());
		const item = document.createElement("li");
		document.body.append(item);

		onObserverObserve("list", item);
		onObserverObserve("list", "li");

		expect(fake.instances[0].targets).toEqual([item, item]);
	});

	it("observes every element matching a selector", () => {
		onObserverCreate("grid", vi.fn());
		const first = document.createElement("img");
		first.className = "lazy";
		const second = document.createElement("img");
		second.className = "lazy";
		document.body.append(first, second);

		onObserverObserveAll("grid", "img.lazy");

		expect(fake.instances[0].targets).toEqual([first, second]);
	});

	it("fires the callback on intersection and auto-unobserves", () => {
		const callback = vi.fn();
		onObserverCreate("hero", callback);
		const target = document.createElement("div");
		document.body.append(target);
		onObserverObserve("hero", target);

		fake.instances[0].trigger([{ isIntersecting: true, target }]);

		expect(callback).toHaveBeenCalledTimes(1);
		expect(fake.instances[0].targets).not.toContain(target);
	});

	it("keeps observing when autoUnobserve is false", () => {
		onObserverCreate("hero", vi.fn(), { threshold: 0.1 }, false);
		const target = document.createElement("div");
		document.body.append(target);
		onObserverObserve("hero", target);

		fake.instances[0].trigger([{ isIntersecting: true, target }]);

		expect(fake.instances[0].targets).toContain(target);
	});

	it("does not fire for non-intersecting entries", () => {
		const callback = vi.fn();
		onObserverCreate("hero", callback);
		const target = document.createElement("div");
		document.body.append(target);
		onObserverObserve("hero", target);

		fake.instances[0].trigger([{ isIntersecting: false, target }]);

		expect(callback).not.toHaveBeenCalled();
	});

	it("unobserves a specific target", () => {
		onObserverCreate("hero", vi.fn());
		const target = document.createElement("div");
		document.body.append(target);
		onObserverObserve("hero", target);
		onObserverUnobserve("hero", target);

		expect(fake.instances[0].targets).not.toContain(target);
	});

	it("disconnects by key and clears the registry", () => {
		onObserverCreate("a", vi.fn());
		onObserverCreate("b", vi.fn());
		onObserverDisconnect("a");

		expect(fake.instances[0].disconnect).toHaveBeenCalledTimes(1);
		expect(onObserverHas("a")).toBe(false);
		expect(onObserverHas("b")).toBe(true);
	});

	it("recreating a key disconnects the previous observer", () => {
		onObserverCreate("hero", vi.fn());
		onObserverCreate("hero", vi.fn());

		expect(fake.instances[0].disconnect).toHaveBeenCalledTimes(1);
		expect(fake.instances).toHaveLength(2);
	});

	it("disconnects every observer at once", () => {
		onObserverCreate("a", vi.fn());
		onObserverCreate("b", vi.fn());
		onObserverDisconnectAll();

		expect(onObserverKeys()).toEqual([]);
	});

	it("is a no-op with a warning when unsupported", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const original = (window as unknown as Record<string, unknown>).IntersectionObserver;
		delete (window as unknown as Record<string, unknown>).IntersectionObserver;

		onObserverCreate("hero", vi.fn());

		expect(onObserverHas("hero")).toBe(false);
		expect(warn).toHaveBeenCalled();

		(window as unknown as Record<string, unknown>).IntersectionObserver = original;
	});

	it("warns when an observed selector matches nothing", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		onObserverCreate("hero", vi.fn());

		onObserverObserve("hero", "#missing");

		expect(warn).toHaveBeenCalled();
	});
});

describe("lazy loader", () => {
	it("loads data-src images on intersection", () => {
		const image = document.createElement("img");
		image.className = "lazy";
		image.dataset.src = "https://example.com/real.jpg";
		document.body.append(image);

		onLazyLoaderInit("gallery", "img.lazy", "0px");

		expect(onLazyLoaderHas("gallery")).toBe(true);
		expect(fake.instances[0].targets).toEqual([image]);

		fake.instances[0].trigger([{ isIntersecting: true, target: image }]);

		expect(image.src).toBe("https://example.com/real.jpg");
		expect(image.hasAttribute("data-src")).toBe(false);
	});

	it("stops a lazy loader and registers it again under the same key", () => {
		onLazyLoaderInit("gallery", "img.lazy");
		onLazyLoaderStop("gallery");
		onLazyLoaderInit("gallery", "img.lazy");

		expect(onLazyLoaderHas("gallery")).toBe(true);
	});

	it("stops every lazy loader", () => {
		onLazyLoaderInit("a", "img.a");
		onLazyLoaderInit("b", "img.b");

		onLazyLoaderStopAll();

		expect(onLazyLoaderHas("a")).toBe(false);
		expect(onLazyLoaderHas("b")).toBe(false);
	});
});