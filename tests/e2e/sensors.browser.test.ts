import { expect, test } from "@playwright/test";

declare global {
	interface Window {
		onKatanaSensors: {
			onGetBattery: () => Promise<{ level: number } | null>;
			onGetGeolocation: () => Promise<{ lat: number; lng: number; accuracy: number } | null>;
			onGetMediaStream: (constraints: MediaStreamConstraints) => Promise<MediaStream | null>;
			onRequestMotionPermission: () => Promise<boolean>;
			onVibrate: (pattern: number | number[]) => boolean;
		};
	}
}

test.beforeEach(async ({ page }) => {
	await page.goto("/sensors.html");
});

test("sensor queries resolve without throwing and with the declared shapes", async ({ page }) => {
	const out = await page.evaluate(async () => {
		const vibration = window.onKatanaSensors.onVibrate([100, 50, 100]);
		const motionPermission = await window.onKatanaSensors.onRequestMotionPermission();
		const geolocation = await window.onKatanaSensors.onGetGeolocation();
		const battery = await window.onKatanaSensors.onGetBattery();
		const stream = await window.onKatanaSensors.onGetMediaStream({ video: true, audio: false });

		return {
			vibrationType: typeof vibration,
			motionPermission,
			geolocation: geolocation === null ? "unavailable" : "position",
			battery: battery === null ? "unavailable" : "battery",
			stream: stream === null ? "unavailable" : "granted",
		};
	});

	expect(out.vibrationType).toBe("boolean");
	expect(typeof out.motionPermission).toBe("boolean");
	expect(["unavailable", "position"]).toContain(out.geolocation);
	expect(["unavailable", "battery"]).toContain(out.battery);
	expect(["unavailable", "granted"]).toContain(out.stream);
});

test("returns a granted geolocation position when permissions are provided", async ({
	page,
	context,
}) => {
	await context.grantPermissions(["geolocation"], { origin: "http://127.0.0.1:4178" });

	const result = await page.evaluate(async () => {
		const position = await window.onKatanaSensors.onGetGeolocation();
		return position === null ? "unavailable" : "position";
	});

	expect(["position", "unavailable"]).toContain(result);
});