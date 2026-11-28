import { expect, test } from "@playwright/test";

declare global {
	interface Window {
		__intersected: boolean;
		onKatanaObserver: {
			onObserverCreate: (
				key: string,
				callback: (entry: IntersectionObserverEntry) => void,
				options?: IntersectionObserverInit,
				autoUnobserve?: boolean,
			) => void;
			onObserverObserve: (key: string, target: Element) => void;
			onLazyLoaderInit: (key?: string, selector?: string, rootMargin?: string) => void;
			onLazyLoaderStop: (key: string) => void;
			onObserverDisconnectAll: () => void;
		};
	}
}

test.beforeEach(async ({ page }) => {
	await page.goto("/observer.html");
});

test("fires the callback when the observed target enters the viewport", async ({ page }) => {
	await page.evaluate(() => {
		window.__intersected = false;
		const observer = window.onKatanaObserver;
		observer.onObserverCreate(
			"e2e-sentinel",
			() => {
				window.__intersected = true;
			},
			{ threshold: 0.5 },
		);
		observer.onObserverObserve("e2e-sentinel", document.getElementById("sentinel")!);
	});

	await page.locator("#sentinel").scrollIntoViewIfNeeded();

	await expect.poll(() => page.evaluate(() => window.__intersected)).toBe(true);

	await page.evaluate(() => window.onKatanaObserver.onObserverDisconnectAll());
});

test("the lazy loader swaps in the real src on intersection", async ({ page }) => {
	await page.evaluate(() => {
		window.onKatanaObserver.onLazyLoaderInit("e2e", "img[data-src]", "300px");
	});

	await page.locator("#lazy-image").scrollIntoViewIfNeeded();

	await expect
		.poll(() => page.evaluate(() => document.getElementById("lazy-image")!.getAttribute("src")))
		.toBe("https://example.com/real.jpg");
	await expect
		.poll(() => page.evaluate(() => document.getElementById("lazy-image")!.hasAttribute("data-src")))
		.toBe(false);

	await page.evaluate(() => window.onKatanaObserver.onLazyLoaderStop("e2e"));
});