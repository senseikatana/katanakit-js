// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import {
	onGetBackCamera,
	onGetBattery,
	onGetFrontCamera,
	onGetGeolocation,
	onGetMediaStream,
	onOnDeviceMotion,
	onOnDeviceOrientation,
	onRequestMotionPermission,
	onStopMediaStream,
	onStopVibration,
	onVibrate,
	onWatchGeolocation,
} from "@/infrastructure/sensors/sensors.service";

function patchNavigator(key: string, value: unknown): void {
	Object.defineProperty(navigator, key, { configurable: true, writable: true, value });
}

afterEach(() => {
	vi.unstubAllGlobals();
	for (const key of [
		"mediaDevices",
		"geolocation",
		"vibrate",
		"getBattery",
	]) {
		delete (navigator as unknown as Record<string, unknown>)[key];
	}
});

describe("media", () => {
	it("requests a media stream with default constraints", async () => {
		const stream = {};
		patchNavigator("mediaDevices", {
			getUserMedia: vi.fn().mockResolvedValue(stream),
		});

		await expect(onGetMediaStream()).resolves.toBe(stream);
		expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({
			video: true,
			audio: true,
		});
	});

	it("resolves front and back cameras with the right facing mode", async () => {
		const stream = {};
		patchNavigator("mediaDevices", {
			getUserMedia: vi.fn().mockResolvedValue(stream),
		});

		await onGetFrontCamera();
		await onGetBackCamera();

		expect(navigator.mediaDevices.getUserMedia).toHaveBeenNthCalledWith(1, {
			video: { facingMode: "user" },
			audio: false,
		});
		expect(navigator.mediaDevices.getUserMedia).toHaveBeenNthCalledWith(2, {
			video: { facingMode: "environment" },
			audio: false,
		});
	});

	it("returns null when the stream request fails", async () => {
		patchNavigator("mediaDevices", {
			getUserMedia: vi.fn().mockRejectedValue(new Error("denied")),
		});

		await expect(onGetMediaStream()).resolves.toBeNull();
	});

	it("returns null when the API is unavailable", async () => {
		const errorSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

		await expect(onGetMediaStream()).resolves.toBeNull();
		expect(errorSpy).toHaveBeenCalled();
	});

	it("stops every track of a stream", () => {
		const stop = vi.fn();
		const trackA = { stop };
		onStopMediaStream({
			getTracks: () => [trackA, trackA],
		} as unknown as MediaStream);

		expect(stop).toHaveBeenCalledTimes(2);
		expect(() => onStopMediaStream(null)).not.toThrow();
	});
});

describe("geolocation", () => {
	it("resolves the current position", async () => {
		patchNavigator("geolocation", {
			getCurrentPosition: (
				success: (position: { coords: { latitude: number; longitude: number; accuracy: number } }) => void,
			) =>
				success({
					coords: { latitude: 48.85, longitude: 2.35, accuracy: 12 },
				}),
			watchPosition: vi.fn(),
			clearWatch: vi.fn(),
		});

		await expect(onGetGeolocation()).resolves.toEqual({
			lat: 48.85,
			lng: 2.35,
			accuracy: 12,
		});
	});

	it("resolves null when geolocation fails", async () => {
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
		patchNavigator("geolocation", {
			getCurrentPosition: (
				_success: unknown,
				failure: (error: { message: string }) => void,
			) => failure({ message: "denied" }),
			watchPosition: vi.fn(),
			clearWatch: vi.fn(),
		});

		await expect(onGetGeolocation()).resolves.toBeNull();
		expect(errorSpy).toHaveBeenCalled();
	});

	it("returns null when geolocation is unavailable", async () => {
		await expect(onGetGeolocation()).resolves.toBeNull();
	});

	it("watches the position and cleans up", () => {
		const clearWatch = vi.fn();
		patchNavigator("geolocation", {
			getCurrentPosition: vi.fn(),
			watchPosition: (success: (position: unknown) => void) => {
				success({ coords: { latitude: 1, longitude: 2, accuracy: 5 } });
				return 7;
			},
			clearWatch,
		});

		const callback = vi.fn();
		const stop = onWatchGeolocation(callback);
		stop?.();

		expect(callback).toHaveBeenCalledWith({ lat: 1, lng: 2, accuracy: 5 });
		expect(clearWatch).toHaveBeenCalledWith(7);
	});

	it("returns null when watching is unsupported", () => {
		expect(onWatchGeolocation(vi.fn())).toBeNull();
	});
});

describe("device motion and orientation", () => {
	it("returns false when motion permission is unsupported", async () => {
		delete (globalThis as unknown as Record<string, unknown>).DeviceOrientationEvent;

		await expect(onRequestMotionPermission()).resolves.toBe(false);
	});

	it("asks for permission when DeviceOrientationEvent provides it", async () => {
		vi.stubGlobal("DeviceOrientationEvent", {
			requestPermission: vi.fn().mockResolvedValue("granted"),
		});

		await expect(onRequestMotionPermission()).resolves.toBe(true);

		(globalThis.DeviceOrientationEvent as unknown as { requestPermission: ReturnType<typeof vi.fn> })
			.requestPermission.mockResolvedValueOnce("denied");
		await expect(onRequestMotionPermission()).resolves.toBe(false);
	});

	it("assumes permission when no request API exists", async () => {
		vi.stubGlobal("DeviceOrientationEvent", {});

		await expect(onRequestMotionPermission()).resolves.toBe(true);
	});

	it("listens to device orientation and cleans up", () => {
		vi.stubGlobal("DeviceOrientationEvent", class DeviceOrientationEvent {});
		const callback = vi.fn();
		const off = onOnDeviceOrientation(callback);

		window.dispatchEvent(new Event("deviceorientation"));
		expect(callback).toHaveBeenCalledTimes(1);

		off();
		window.dispatchEvent(new Event("deviceorientation"));
		expect(callback).toHaveBeenCalledTimes(1);
	});

	it("returns null for orientation listeners without support", () => {
		delete (globalThis as unknown as Record<string, unknown>).DeviceOrientationEvent;

		expect(onOnDeviceOrientation(vi.fn())).toBeNull();
	});

	it("listens to device motion and cleans up", () => {
		const callback = vi.fn();
		const off = onOnDeviceMotion(callback);

		window.dispatchEvent(new Event("devicemotion"));
		expect(callback).toHaveBeenCalledTimes(1);

		off();
		window.dispatchEvent(new Event("devicemotion"));
		expect(callback).toHaveBeenCalledTimes(1);
	});
});

describe("vibration and battery", () => {
	it("vibrates with the given pattern", () => {
		const vibrate = vi.fn(() => true);
		patchNavigator("vibrate", vibrate);

		expect(onVibrate([100, 50, 100])).toBe(true);
		expect(vibrate).toHaveBeenCalledWith([100, 50, 100]);
	});

	it("stops vibration with a zero pattern", () => {
		const vibrate = vi.fn(() => true);
		patchNavigator("vibrate", vibrate);

		expect(onStopVibration()).toBe(true);
		expect(vibrate).toHaveBeenCalledWith(0);
	});

	it("returns false when vibration is unsupported", () => {
		expect(onVibrate(200)).toBe(false);
	});

	it("resolves the battery manager", async () => {
		const battery = { level: 0.9, charging: true };
		patchNavigator("getBattery", vi.fn().mockResolvedValue(battery));

		await expect(onGetBattery()).resolves.toBe(battery);
	});

	it("resolves null when battery fails or is missing", async () => {
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
		patchNavigator("getBattery", vi.fn().mockRejectedValue(new Error("nope")));
		await expect(onGetBattery()).resolves.toBeNull();

		errorSpy.mockClear();
		delete (navigator as unknown as Record<string, unknown>).getBattery;
		await expect(onGetBattery()).resolves.toBeNull();
		expect(errorSpy).not.toHaveBeenCalled();
	});
});