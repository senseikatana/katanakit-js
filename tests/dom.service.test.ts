// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import { onModalClose, onRemove } from "@/infrastructure/dom/dom.service";

describe("DOM service", () => {
	beforeEach(() => {
		document.body.innerHTML = "";
	});

	it("onRemove removes an element by selector and by Element", () => {
		document.body.innerHTML = '<div id="by-selector"></div><div id="by-element"></div>';

		onRemove("#by-selector");
		expect(document.querySelector("#by-selector")).toBeNull();

		const byElement = document.querySelector("#by-element");
		expect(byElement).not.toBeNull();
		onRemove(byElement as Element);
		expect(document.querySelector("#by-element")).toBeNull();
	});

	it("onRemove is a no-op when the target does not exist", () => {
		expect(() => onRemove("#missing")).not.toThrow();
	});

	it("onModalClose adds hidden and can remove the modal from the DOM", () => {
		document.body.innerHTML = '<div class="modal"></div>';

		onModalClose(".modal");
		expect(document.querySelector(".modal")?.classList.contains("hidden")).toBe(true);

		onModalClose(".modal", true);
		expect(document.querySelector(".modal")).toBeNull();
	});
});
