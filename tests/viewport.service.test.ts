// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
	onBlurActiveElement,
	onExitFullscreen,
	onFocusElement,
	onGetActiveElement,
	onGetScrollPosition,
	onGetScrollProgress,
	onGetScrollX,
	onGetScrollY,
	onGetTitle,
	onGetViewportSize,
	onIsAtBottom,
	onIsAtTop,
	onIsDocumentVisible,
	onIsFullscreen,
	onMatchesMedia,
	onOnVisibilityChange,
	onPrefersDarkMode,
	onPrefersReducedMotion,
	onPrintPage,
	onRequestFullscreen,
	onScrollTo,
	onScrollToBottom,
	onScrollToElement,
	onScrollToTop,
	onSetTempTitle,
	onSetTitle,
} from "@/infrastructure/viewport/viewport.service";

/** Overrides a window property with a plain value (configurable so tests can clean up). */
function stubWindowProp(key: string, value: unknown): void {
	Object.defineProperty(window, key, { configurable: true, writable: true, value });
}

/** Overrides a document property with a plain value. */
function stubDocumentProp(key: string, value: unknown): void {
	Object.defineProperty(document, key, { configurable: true, writable: true, value });
}

afterEach(() => {
	vi.unstubAllGlobals();
	for (const key of [
		"scrollY",
		"scrollX",
		"innerWidth",
		"innerHeight",
		"matchMedia",
		"scrollTo",
		"print",
		"exitFullscreen",
	]) {
		delete (window as unknown as Record<string, unknown>)[key];
	}
	for (const key of [
		"visibilityState",
		"fullscreenElement",
		"fullscreenEnabled",
		"exitFullscreen",
	]) {
		delete (document as unknown as Record<string, unknown>)[key];
	}
	Object.defineProperty(document.documentElement, "scrollHeight", {
		configurable: true,
		get: () => 0,
	});
});

describe("viewport — dimensions and media queries", () => {
	it("reads the viewport size from the window", () => {
		stubWindowProp("innerWidth", 1280);
		stubWindowProp("innerHeight", 800);

		expect(onGetViewportSize()).toEqual({ width: 1280, height: 800 });
	});

	it("returns zeros for the viewport size on the server", () => {
		vi.stubGlobal("window", undefined);

		expect(onGetViewportSize()).toEqual({ width: 0, height: 0 });
		expect(onMatchesMedia("(min-width: 1px)")).toBe(false);
		expect(onPrefersReducedMotion()).toBe(false);
		expect(onPrefersDarkMode()).toBe(false);
		expect(onGetTitle()).toBe("");
		expect(onGetActiveElement()).toBeNull();
		expect(onIsDocumentVisible()).toBe(true);
	});

	it("evaluates media queries through matchMedia", () => {
		const addEventListener = vi.fn();
		const removeEventListener = vi.fn();
		stubWindowProp(
			"matchMedia",
			vi.fn(() => ({ matches: true, addEventListener, removeEventListener })),
		);

		expect(onMatchesMedia("(prefers-color-scheme: dark)")).toBe(true);
		expect(onPrefersDarkMode()).toBe(true);
		expect(onPrefersReducedMotion()).toBe(true);
	});
});

describe("viewport — scroll", () => {
	beforeEach(() => {
		stubWindowProp("scrollTo", vi.fn());
	});

	it("reports the scroll position", () => {
		stubWindowProp("scrollY", 300);
		stubWindowProp("scrollX", 12);

		expect(onGetScrollY()).toBe(300);
		expect(onGetScrollX()).toBe(12);
		expect(onGetScrollPosition()).toEqual({ x: 12, y: 300 });
	});

	it("gives default positions on the server", () => {
		vi.stubGlobal("window", undefined);

		expect(onGetScrollX()).toBe(0);
		expect(onGetScrollY()).toBe(0);
		expect(onGetScrollPosition()).toEqual({ x: 0, y: 0 });
	});

	it("computes scroll progress bounded to [0, 1]", () => {
		stubWindowProp("scrollY", 500);
		stubWindowProp("innerHeight", 800);
		Object.defineProperty(document.documentElement, "scrollHeight", {
			configurable: true,
			get: () => 1800,
		});

		const total = 1800 - 800;
		expect(onGetScrollProgress()).toBeCloseTo(500 / total);

		stubWindowProp("scrollY", 0);
		expect(onGetScrollProgress()).toBe(0);
	});

	it("returns zero progress when the page does not scroll", () => {
		stubWindowProp("scrollY", 42);
		stubWindowProp("innerHeight", 800);
		Object.defineProperty(document.documentElement, "scrollHeight", {
			configurable: true,
			get: () => 500,
		});

		expect(onGetScrollProgress()).toBe(0);
	});

	it("detects top and bottom with thresholds", () => {
		stubWindowProp("scrollY", 5);
		expect(onIsAtTop()).toBe(false);
		expect(onIsAtTop(10)).toBe(true);

		stubWindowProp("scrollY", 940);
		stubWindowProp("innerHeight", 800);
		Object.defineProperty(document.documentElement, "scrollHeight", {
			configurable: true,
			get: () => 1800,
		});
		expect(onIsAtBottom()).toBe(false);
		expect(onIsAtBottom(100)).toBe(true);
	});

	it("scrolls the window to a position", () => {
		onScrollTo(0, 500, "auto");

		expect(window.scrollTo).toHaveBeenCalledWith({ top: 500, left: 0, behavior: "auto" });
	});

	it("scrolls to the top and bottom", () => {
		stubWindowProp("innerHeight", 800);
		Object.defineProperty(document.documentElement, "scrollHeight", {
			configurable: true,
			get: () => 1800,
		});

		onScrollToTop(false);
		expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: "auto" });

		onScrollToBottom(false);
		expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 1800, behavior: "auto" });
	});

	it("scrolls a target element into view", () => {
		const element = document.createElement("section");
		stubWindowProp("scrollIntoView", undefined);
		Object.defineProperty(element, "scrollIntoView", { value: vi.fn(), writable: true });

		expect(onScrollToElement(element, { block: "center" })).toBe(true);
		expect(element.scrollIntoView).toHaveBeenCalledWith({
			behavior: "smooth",
			block: "center",
			inline: "nearest",
		});
	});

	it("does not scroll when the target is missing", () => {
		expect(onScrollToElement("#does-not-exist")).toBe(false);
	});

	it("does not scroll outside the browser", () => {
		vi.stubGlobal("window", undefined);

		expect(onScrollToElement("#anything")).toBe(false);
		expect(onIsAtBottom()).toBe(false);
		expect(() => {
			onScrollTo(1, 2);
			onScrollToTop();
			onScrollToBottom();
		}).not.toThrow();
	});
});

describe("viewport — focus and fullscreen", () => {
	it("focuses an element by reference or selector", () => {
		const element = document.createElement("button");
		document.body.append(element);

		expect(onFocusElement(element)).toBe(true);
		expect(document.activeElement).toBe(element);

		element.blur();
		expect(onFocusElement("button")).toBe(true);
	});

	it("returns false when the focus target is missing", () => {
		expect(onFocusElement("#missing")).toBe(false);
	});

	it("blurs the active element and reads it back", () => {
		const element = document.createElement("button");
		document.body.append(element);
		element.focus();

		expect(onGetActiveElement()).toBe(element);
		onBlurActiveElement();
		expect(onGetActiveElement()).not.toBe(element);
	});

	it("requests fullscreen on the given element", async () => {
		const element = document.createElement("div");
		Object.defineProperty(element, "requestFullscreen", {
			value: vi.fn().mockResolvedValue(undefined),
			writable: true,
		});
		stubDocumentProp("fullscreenEnabled", true);

		await expect(onRequestFullscreen(element)).resolves.toBeUndefined();
		expect(element.requestFullscreen).toHaveBeenCalledTimes(1);
	});

	it("throws when fullscreen is unsupported", async () => {
		stubDocumentProp("fullscreenEnabled", false);

		await expect(onRequestFullscreen()).rejects.toThrow(/Fullscreen not supported/);
	});

	it("reports fullscreen state and exits", async () => {
		const element = document.createElement("div");
		stubDocumentProp("fullscreenElement", element);
		stubDocumentProp("exitFullscreen", vi.fn().mockResolvedValue(undefined));

		expect(onIsFullscreen()).toBe(true);
		await expect(onExitFullscreen()).resolves.toBeUndefined();
		expect(document.exitFullscreen).toHaveBeenCalledTimes(1);
	});

	it("is not in fullscreen when the document says nothing is", () => {
		expect(onIsFullscreen()).toBe(false);
	});
});

describe("viewport — visibility, title and print", () => {
	it("reports document visibility", () => {
		expect(onIsDocumentVisible()).toBe(true);

		stubDocumentProp("visibilityState", "hidden");
		expect(onIsDocumentVisible()).toBe(false);
	});

	it("notifies visibility changes and cleans up", () => {
		const callback = vi.fn();
		const off = onOnVisibilityChange(callback);

		stubDocumentProp("visibilityState", "hidden");
		document.dispatchEvent(new Event("visibilitychange"));
		expect(callback).toHaveBeenLastCalledWith(false);

		stubDocumentProp("visibilityState", "visible");
		document.dispatchEvent(new Event("visibilitychange"));
		expect(callback).toHaveBeenLastCalledWith(true);

		off();
		document.dispatchEvent(new Event("visibilitychange"));
		expect(callback).toHaveBeenCalledTimes(2);
	});

	it("sets and restores the document title", () => {
		document.title = "Original";

		onSetTitle("Changed");
		expect(onGetTitle()).toBe("Changed");

		document.title = "Original";
		expect(onGetTitle()).toBe("Original");
	});

	it("restores the title after the temporary window", () => {
		vi.useFakeTimers();
		document.title = "Original";

		onSetTempTitle("(2) New messages");
		expect(document.title).toBe("(2) New messages");

		vi.advanceTimersByTime(3000);
		expect(document.title).toBe("Original");

		vi.useRealTimers();
	});

	it("does not restore a title changed by someone else", () => {
		vi.useFakeTimers();
		document.title = "Original";

		onSetTempTitle("Temp");
		onSetTitle("Someone else");
		vi.advanceTimersByTime(3000);

		expect(document.title).toBe("Someone else");
		vi.useRealTimers();
	});

	it("prints the page in the browser only", () => {
		stubWindowProp("print", vi.fn());

		onPrintPage();
		expect(window.print).toHaveBeenCalledTimes(1);

		vi.stubGlobal("window", undefined);
		expect(() => onPrintPage()).not.toThrow();
	});
});