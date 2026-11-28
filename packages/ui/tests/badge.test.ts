// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { badgeClass, onBadge } from "../src/index.js";

describe("badgeClass", () => {
	it("defaults to neutral", () => {
		expect(badgeClass()).toBe("badge badge--neutral");
	});

	it("accepts semantic variants", () => {
		expect(badgeClass({ variant: "success" })).toBe("badge badge--success");
	});
});

describe("onBadge", () => {
	it("creates a label pill", () => {
		const badge = onBadge({ label: "Paid", variant: "success" });

		expect(badge.tagName).toBe("SPAN");
		expect(badge.textContent).toBe("Paid");
		expect(badge.classList.contains("badge--success")).toBe(true);
	});
});
