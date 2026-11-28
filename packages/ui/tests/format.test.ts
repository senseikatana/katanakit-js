import { describe, expect, it } from "vitest";

import { amount, dateLabel, formatCurrency } from "../src/index.js";

describe("formatCurrency", () => {
	it("formats with the default currency and locale", () => {
		expect(formatCurrency({ amount: 100 })).toBe("$100.00");
	});

	it("honours the locale and currency", () => {
		expect(formatCurrency({ amount: 100, currency: "EUR", locale: "es" }).replace(/\u00a0/g, " ")).toBe(
			"100,00 €",
		);
	});

	it("pins the fraction digits when requested", () => {
		expect(formatCurrency({ amount: 100, currency: "JPY", digits: 2 })).toBe("¥100.00");
	});

	it("applies a tax rate given as a percentage or a fraction", () => {
		const asPercent = formatCurrency({ amount: 100, rate: 21 });
		const asFraction = formatCurrency({ amount: 100, rate: 0.21 });

		expect(asPercent).toBe(asFraction);
		expect(asPercent).toBe("$121.00");
	});

	it("treats rates under one as fractions", () => {
		expect(formatCurrency({ amount: 100, rate: 0.5 })).toBe("$150.00");
	});
});

describe("dateLabel", () => {
	it("formats an ISO date string for the default locale", () => {
		expect(dateLabel({ date: "2026-10-24" })).toBe("Oct 24, 2026");
	});

	it("accepts a Date instance", () => {
		expect(dateLabel({ date: new Date("2026-10-24T12:00:00Z") })).toBe("Oct 24, 2026");
	});

	it("honours the locale", () => {
		expect(dateLabel({ date: "2026-10-24", locale: "es" })).toBe("24 oct 2026");
	});

	it("overrides the default format options", () => {
		expect(
			dateLabel({ date: "2026-10-24", formatOptions: { year: "numeric", month: "long" } }),
		).toBe("October 24, 2026");
	});
});

describe("amount", () => {
	it("groups digits with the default locale and two decimals", () => {
		expect(amount({ value: 1234.5 })).toBe("1,234.50");
	});

	it("swaps separators with the locale", () => {
		expect(amount({ value: 1234.5, locale: "de" })).toBe("1.234,50");
	});

	it("supports zero decimals", () => {
		expect(amount({ value: 100, digits: 0 })).toBe("100");
	});
});