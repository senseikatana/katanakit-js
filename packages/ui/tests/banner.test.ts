// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { bannerClass, onBanner } from "../src/index.js";

describe("bannerClass", () => {
	it("defaults to card layout and info tone", () => {
		expect(bannerClass()).toBe("banner banner--card banner--info");
	});

	it("composes layout, tone and dismissibility", () => {
		expect(bannerClass({ layout: "hero", tone: "danger" })).toBe(
			"banner banner--hero banner--danger",
		);
		expect(bannerClass({ dismissible: true })).toBe(
			"banner banner--card banner--info banner--dismissible",
		);
	});
});

describe("onBanner — structure and semantics", () => {
	it("creates a labelled region article", () => {
		const banner = onBanner({ title: "Black Friday" });

		expect(banner.tagName).toBe("ARTICLE");
		expect(banner.getAttribute("role")).toBe("region");
		expect(banner.getAttribute("aria-label")).toBe("Black Friday");
	});

	it("falls back to a default accessible name", () => {
		expect(onBanner().getAttribute("aria-label")).toBe("Special offer");
	});

	it("uses h2 for the hero title and h3 otherwise", () => {
		expect(onBanner({ layout: "hero", title: "Big claim" }).querySelector("h2")).not.toBeNull();
		expect(onBanner({ title: "Offer" }).querySelector("h3")).not.toBeNull();
	});

	it("adds the subtitle paragraph", () => {
		const banner = onBanner({ subtitle: "This weekend only" });

		expect(banner.querySelector(".banner__subtitle")?.textContent).toBe("This weekend only");
	});
});

describe("onBanner — badge and prices", () => {
	it("uses the explicit badge and never derives one", () => {
		const banner = onBanner({ badge: "-40%", price: 17.99, wasPrice: 29.99 });

		expect(banner.querySelector(".banner__badge")?.textContent).toBe("-40%");
	});

	it("derives the badge from the price drop when not provided", () => {
		expect(onBanner({ price: 17.99, wasPrice: 29.99 }).querySelector(".banner__badge")?.textContent).toBe(
			"-40%",
		);
		expect(onBanner({ price: 20, wasPrice: 10 }).querySelector(".banner__badge")).toBeNull();
		expect(onBanner({ price: 10 }).querySelector(".banner__badge")).toBeNull();
	});

	it("renders the current price and the struck-through was-price", () => {
		const banner = onBanner({ price: 29.99, wasPrice: 39.99, currency: "EUR", locale: "es" });
		const text = (node: Element | null | undefined) => (node?.textContent ?? "").replace(/\u00a0/g, " ");

		expect(text(banner.querySelector("strong.banner__price"))).toBe("29,99 €");
		expect(text(banner.querySelector("s.banner__price--was"))).toBe("39,99 €");
	});

	it("injects a custom price formatter", () => {
		const formatPrice = (amount: number) => `${amount}€`;
		const banner = onBanner({ price: 10, formatPrice });

		expect(banner.querySelector(".banner__price")?.textContent).toBe("10€");
	});
});

describe("onBanner — media and call to action", () => {
	it("renders a lazy image by default", () => {
		const banner = onBanner({ image: "/sale.jpg", imageAlt: "Sale" });
		const image = banner.querySelector("img");

		expect(image?.getAttribute("src")).toBe("/sale.jpg");
		expect(image?.getAttribute("alt")).toBe("Sale");
		expect(image?.loading).toBe("lazy");
		expect(image?.hasAttribute("fetchpriority")).toBe(false);
	});

	it("marks the image eager and high priority when requested", () => {
		const image = onBanner({ image: "/hero.jpg", priority: true }).querySelector("img");

		expect(image?.loading).toBe("eager");
		expect(image?.getAttribute("fetchpriority")).toBe("high");
	});

	it("renders the call to action with the kit button classes", () => {
		const banner = onBanner({ cta: { label: "Shop now", href: "/sale" } });
		const link = banner.querySelector("a");

		expect(link?.textContent).toBe("Shop now");
		expect(link?.getAttribute("href")).toBe("/sale");
		expect(link?.className).toContain("btn btn--primary");
	});
});

describe("onBanner — countdown", () => {
	it("starts a timer-gated countdown with an aria-hidden progress bar", () => {
		const banner = onBanner({ endsAt: Date.now() + 7_200_000 });
		const countdown = banner.querySelector(".banner__countdown");

		expect(countdown?.getAttribute("role")).toBe("timer");
		expect(countdown?.getAttribute("aria-live")).toBe("off");
		expect(countdown?.getAttribute("aria-label")).toBe("Offer ends in");
		expect(banner.querySelector(".banner__progress")?.getAttribute("aria-hidden")).toBe("true");
	});

	it("expires synchronously when the deadline already passed", () => {
		const onExpire = vi.fn();
		const banner = onBanner({ endsAt: Date.now() - 1000, onExpire });

		expect(banner.querySelector(".banner__countdown-value")?.textContent).toBe("00:00:00");
		expect(banner.classList.contains("banner--expired")).toBe(true);
		expect(onExpire).toHaveBeenCalledTimes(1);
	});

	it("ticks to zero and fires onExpire exactly once", () => {
		vi.useFakeTimers();
		const onExpire = vi.fn();
		const banner = onBanner({ endsAt: Date.now() + 2000, onExpire });

		expect(banner.querySelector(".banner__countdown-value")?.textContent).toMatch(/00:00:0[012]/);

		vi.advanceTimersByTime(2000);
		expect(banner.querySelector(".banner__countdown-value")?.textContent).toBe("00:00:00");
		expect(banner.classList.contains("banner--expired")).toBe(true);
		expect(onExpire).toHaveBeenCalledTimes(1);

		vi.advanceTimersByTime(5000);
		expect(onExpire).toHaveBeenCalledTimes(1);
	});

	it("self-disposes its interval when the banner leaves the document", () => {
		vi.useFakeTimers();
		const banner = onBanner({ endsAt: Date.now() + 60_000 });
		document.body.append(banner);

		vi.advanceTimersByTime(2000);
		expect(vi.getTimerCount()).toBe(1);

		banner.remove();
		vi.advanceTimersByTime(2000);
		expect(vi.getTimerCount()).toBe(0);
	});

	afterEach(() => {
		vi.useRealTimers();
	});
});

describe("onBanner — dismissal and SSR guard", () => {
	it("removes the banner and fires onDismiss on close", () => {
		const onDismiss = vi.fn();
		const banner = onBanner({ dismissible: true, onDismiss });
		document.body.append(banner);

		const close = banner.querySelector(".banner__close");
		expect(close?.getAttribute("aria-label")).toBe("Dismiss");
		expect(close?.textContent).toBe("×");

		(close as HTMLButtonElement).click();

		expect(document.body.contains(banner)).toBe(false);
		expect(onDismiss).toHaveBeenCalledTimes(1);
	});

	it("throws outside a DOM environment with a pointer to the SSR helper", () => {
		vi.stubGlobal("document", undefined);

		expect(() => onBanner()).toThrow(/needs a DOM.*bannerClass/s);
		vi.unstubAllGlobals();
	});
});