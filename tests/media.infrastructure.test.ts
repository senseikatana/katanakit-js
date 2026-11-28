// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

import { onEnhanceVideoFacades } from "@/infrastructure/media/media.service";

describe("onEnhanceVideoFacades", () => {
	it("is a no-op outside the browser", () => {
		vi.stubGlobal("document", undefined);

		const enhancer = onEnhanceVideoFacades();
		expect(typeof enhancer).toBe("function");
		expect(() => enhancer()).not.toThrow();

		vi.unstubAllGlobals();
	});

	it("swaps a clicked facade for an iframe", () => {
		const container = document.createElement("div");
		const button = document.createElement("button");
		button.setAttribute("data-video-facade", "https://www.youtube.com/embed/dQw4w9WgXcQ");
		button.setAttribute("aria-label", "Watch the demo");
		container.append(button);
		document.body.append(container);

		const dispose = onEnhanceVideoFacades(container);
		button.dispatchEvent(new MouseEvent("click", { bubbles: true }));

		const iframe = container.querySelector("iframe");
		expect(iframe).not.toBeNull();
		expect(iframe?.src).toBe("https://www.youtube.com/embed/dQw4w9WgXcQ");
		expect(iframe?.title).toBe("Watch the demo");
		expect(iframe?.loading).toBe("lazy");
		expect(iframe?.allow).toContain("autoplay");
		expect(iframe?.allowFullscreen).toBe(true);
		dispose();
	});

	it("uses a default accessible name when the label is missing", () => {
		const container = document.createElement("div");
		const button = document.createElement("button");
		button.setAttribute("data-video-facade", "https://example.com/v.mp4");
		container.append(button);
		document.body.append(container);

		const dispose = onEnhanceVideoFacades(container);
		button.dispatchEvent(new MouseEvent("click", { bubbles: true }));

		expect(container.querySelector("iframe")?.title).toBe("Embedded video");
		dispose();
	});

	it("resolves clicks on a child element through closest()", () => {
		const container = document.createElement("div");
		const button = document.createElement("button");
		button.setAttribute("data-video-facade", "https://example.com/v.mp4");
		const label = document.createElement("span");
		label.textContent = "Play";
		button.append(label);
		container.append(button);
		document.body.append(container);

		const dispose = onEnhanceVideoFacades(container);
		label.dispatchEvent(new MouseEvent("click", { bubbles: true }));

		expect(container.querySelector("iframe")).not.toBeNull();
		dispose();
	});

	it("ignores targets without a src or outside the scope", () => {
		const container = document.createElement("div");
		const noSrc = document.createElement("button");
		noSrc.setAttribute("data-video-facade", "");
		container.append(noSrc);

		const outside = document.createElement("button");
		outside.setAttribute("data-video-facade", "https://example.com/outside.mp4");
		document.body.append(outside);

		const dispose = onEnhanceVideoFacades(container);
		noSrc.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		outside.dispatchEvent(new MouseEvent("click", { bubbles: true }));

		expect(container.querySelector("iframe")).toBeNull();
		expect(document.querySelector('iframe[src="https://example.com/outside.mp4"]')).toBeNull();
		dispose();
	});

	it("stops enhancing after the disposer runs", () => {
		const container = document.createElement("div");
		const button = document.createElement("button");
		button.setAttribute("data-video-facade", "https://example.com/v.mp4");
		container.append(button);
		document.body.append(container);

		const dispose = onEnhanceVideoFacades(container);
		dispose();

		button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		expect(container.querySelector("iframe")).toBeNull();
	});
});