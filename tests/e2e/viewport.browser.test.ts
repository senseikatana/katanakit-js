import { expect, test } from "@playwright/test";

declare global {
	interface Window {
		onKatanaViewport: {
			onGetTitle: () => string;
			onGetViewportSize: () => { width: number; height: number };
			onGetScrollPosition: () => { x: number; y: number };
			onGetScrollProgress: () => number;
			onPrefersReducedMotion: () => boolean;
			onScrollToTop: (smooth?: boolean) => void;
			onSetTempTitle: (title: string, durationMs?: number) => void;
		};
	}
}

test.beforeEach(async ({ page }) => {
	await page.goto("/viewport.html");
});

test("reports the real viewport size", async ({ page }) => {
	const size = await page.evaluate(() => window.onKatanaViewport.onGetViewportSize());
	const expected = page.viewportSize();

	expect(expected).not.toBeNull();
	// The library must report the actual CSS viewport, never the SSR zero value.
	expect(size.width).toBe(expected!.width);
	expect(size.height).toBe(expected!.height);
	expect(size.width).toBeGreaterThan(0);
});

test("tracks real scrolling", async ({ page }) => {
	await page.evaluate(() => window.scrollTo(0, 1200));

	await expect
		.poll(() => page.evaluate(() => window.onKatanaViewport.onGetScrollPosition().y))
		.toBe(1200);

	await page.evaluate(() => window.onKatanaViewport.onScrollToTop(false));

	await expect
		.poll(() => page.evaluate(() => window.onKatanaViewport.onGetScrollPosition().y))
		.toBe(0);
});

test("computes scroll progress against the real document", async ({ page }) => {
	await page.evaluate(() => window.scrollTo(0, 600));

	const progress = await page.evaluate(() => window.onKatanaViewport.onGetScrollProgress());

	expect(progress).toBeGreaterThan(0);
	expect(progress).toBeLessThanOrEqual(1);
});

test("restores the title after the temporary window", async ({ page }) => {
	await page.evaluate(() => {
		document.title = "Original";
		window.onKatanaViewport.onSetTempTitle("Temp title", 400);
	});

	await expect.poll(() => page.evaluate(() => window.onKatanaViewport.onGetTitle())).toBe(
		"Temp title",
	);

	await expect.poll(() => page.evaluate(() => window.onKatanaViewport.onGetTitle())).toBe(
		"Original",
	);
});

test("reports the reduced-motion preference as a boolean", async ({ page }) => {
	const reduced = await page.evaluate(() => window.onKatanaViewport.onPrefersReducedMotion());

	expect(typeof reduced).toBe("boolean");
});