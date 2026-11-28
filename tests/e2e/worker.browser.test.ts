import { expect, test } from "@playwright/test";

declare global {
	interface Window {
		onKatanaWorker: {
			onCreatePool: (key: string, fn: unknown) => void;
			onHasWorker: (key: string) => boolean;
			onRun: (fn: unknown, data: unknown) => Promise<unknown>;
			onRunPool: (key: string, data: unknown) => Promise<unknown>;
			onTerminate: (key: string) => void;
			onWorkerKeys: () => string[];
		};
	}
}

test.beforeEach(async ({ page }) => {
	await page.goto("/worker.html");
});

test("runs a pure function in a real worker", async ({ page }) => {
	const doubled = await page.evaluate(() =>
		window.onKatanaWorker.onRun((value: number) => value * 2, 21),
	);

	expect(doubled).toBe(42);
});

test("processes pool tasks with task correlation", async ({ page }) => {
	await page.evaluate(() => {
		window.onKatanaWorker.onCreatePool("e2e", (value: number) => value + 1);
	});
	expect(await page.evaluate(() => window.onKatanaWorker.onHasWorker("e2e"))).toBe(true);

	const first = await page.evaluate(() => window.onKatanaWorker.onRunPool("e2e", 41));
	const second = await page.evaluate(() => window.onKatanaWorker.onRunPool("e2e", 1));

	expect(first).toBe(42);
	expect(second).toBe(2);

	await page.evaluate(() => window.onKatanaWorker.onTerminate("e2e"));
	expect(await page.evaluate(() => window.onKatanaWorker.onHasWorker("e2e"))).toBe(false);
});

test("rejects tasks for an unknown pool", async ({ page }) => {
	const message = await page.evaluate(() =>
		window.onKatanaWorker.onRunPool("missing", 1).then(
			() => "resolved",
			(error: Error) => error.message,
		),
	);

	expect(message).toContain('pool "missing" not found');
});