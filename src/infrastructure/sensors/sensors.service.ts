import { onLogger } from "@/core/services/logger.service.js";
import type { BatteryManager, GeoPosition } from "@/types/index.js";

// ============================================================
// Internal helpers
// ============================================================

/**
 * Checks whether the code is running in a browser environment with `navigator`.
 *
 * @returns `true` if both `window` and `navigator` are defined.
 */
function isBrowser(): boolean {
	return typeof window !== "undefined" && typeof navigator !== "undefined";
}

// ============================================================
// Media (camera / microphone)
// ============================================================

/**
 * Requests a media stream (camera, microphone, or both).
 *
 * @param constraints - MediaStream constraints (default: video + audio).
 * @returns A `MediaStream` or `null` if the API is unavailable or permission is denied.
 *
 * @example
 * ```ts
 * const stream = await onGetMediaStream({ video: true, audio: false });
 * if (stream) {
 *   videoElement.srcObject = stream;
 * }
 * ```
 */
export async function onGetMediaStream(
	constraints: MediaStreamConstraints = { video: true, audio: true },
): Promise<MediaStream | null> {
	if (!isBrowser() || !navigator.mediaDevices?.getUserMedia) {
		onLogger("[getMediaStream] API not supported in this environment.", undefined, "warn");
		return null;
	}

	try {
		return await navigator.mediaDevices.getUserMedia(constraints);
	} catch (error) {
		onLogger("[getMediaStream] Permission denied or error:", error, "error");
		return null;
	}
}

/**
 * Stops all tracks in a media stream (releases camera/microphone).
 *
 * @param stream - The MediaStream to stop, or `null`.
 *
 * @example
 * ```ts
 * const stream = await onGetMediaStream();
 * // ... use stream ...
 * onStopMediaStream(stream);
 * ```
 */
export function onStopMediaStream(stream: MediaStream | null): void {
	if (stream) {
		for (const track of stream.getTracks()) {
			track.stop();
		}
	}
}

/**
 * Opens the front-facing (user) camera.
 *
 * @returns A video-only `MediaStream` or `null`.
 *
 * @example
 * ```ts
 * const selfieStream = await onGetFrontCamera();
 * ```
 */
export async function onGetFrontCamera(): Promise<MediaStream | null> {
	return onGetMediaStream({ video: { facingMode: "user" }, audio: false });
}

/**
 * Opens the back-facing (environment) camera.
 *
 * @returns A video-only `MediaStream` or `null`.
 *
 * @example
 * ```ts
 * const rearStream = await onGetBackCamera();
 * ```
 */
export async function onGetBackCamera(): Promise<MediaStream | null> {
	return onGetMediaStream({ video: { facingMode: "environment" }, audio: false });
}

// ============================================================
// Geolocation
// ============================================================

/**
 * Gets the device's current geographic position once.
 *
 * @param options - Optional PositionOptions to override defaults.
 * @returns A {@link GeoPosition} object or `null` on error / unavailability.
 *
 * @example
 * ```ts
 * const pos = await onGetGeolocation({ enableHighAccuracy: true });
 * if (pos) console.log(`${pos.lat}, ${pos.lng}`);
 * ```
 */
export async function onGetGeolocation(options?: PositionOptions): Promise<GeoPosition | null> {
	if (!isBrowser() || !navigator.geolocation) return null;

	return new Promise((resolve) => {
		navigator.geolocation.getCurrentPosition(
			(position) => {
				resolve({
					lat: position.coords.latitude,
					lng: position.coords.longitude,
					accuracy: position.coords.accuracy,
				});
			},
			(error) => {
				onLogger("[getGeolocation] Error:", error.message, "error");
				resolve(null);
			},
			{ enableHighAccuracy: true, timeout: 10000, ...options },
		);
	});
}

/**
 * Continuously watches the device's geographic position.
 *
 * @param callback - Called with a {@link GeoPosition} on each position update.
 * @param options - Optional PositionOptions to override defaults.
 * @returns A cleanup function that stops watching, or `null` if unavailable.
 *
 * @example
 * ```ts
 * const stop = onWatchGeolocation((pos) => {
 *   console.log("Moved to", pos.lat, pos.lng);
 * });
 * // later:
 * stop?.();
 * ```
 */
export function onWatchGeolocation(
	callback: (position: GeoPosition) => void,
	options?: PositionOptions,
): (() => void) | null {
	if (!isBrowser() || !navigator.geolocation) return null;

	const watchId = navigator.geolocation.watchPosition(
		(position) => {
			callback({
				lat: position.coords.latitude,
				lng: position.coords.longitude,
				accuracy: position.coords.accuracy,
			});
		},
		(error) => {
			onLogger("[watchGeolocation] Error:", error.message, "error");
		},
		{ enableHighAccuracy: true, ...options },
	);

	return () => navigator.geolocation.clearWatch(watchId);
}

// ============================================================
// Device motion / orientation
// ============================================================

/**
 * Requests permission to access device orientation/motion sensors (required on iOS 13+).
 *
 * @returns `true` if permission is granted or already available, `false` otherwise.
 *
 * @example
 * ```ts
 * const granted = await onRequestMotionPermission();
 * if (granted) {
 *   onOnDeviceOrientation((e) => console.log(e.alpha, e.beta));
 * }
 * ```
 */
export async function onRequestMotionPermission(): Promise<boolean> {
	if (!isBrowser()) return false;

	if (typeof DeviceOrientationEvent === "undefined") {
		return false;
	}

	const DeviceOrientationEventExtended = DeviceOrientationEvent as typeof DeviceOrientationEvent & {
		requestPermission?: () => Promise<string>;
	};

	if (typeof DeviceOrientationEventExtended.requestPermission === "function") {
		try {
			const response = await DeviceOrientationEventExtended.requestPermission();
			return response === "granted";
		} catch (error) {
			onLogger("[requestMotionPermission] Error:", error, "error");
			return false;
		}
	}

	return true;
}

/**
 * Listens for device orientation events (compass heading, tilt).
 *
 * @param callback - Called with each `DeviceOrientationEvent`.
 * @returns A cleanup function that removes the listener, or `null` if unavailable.
 *
 * @example
 * ```ts
 * const off = onOnDeviceOrientation((e) => {
 *   console.log("Alpha:", e.alpha);
 * });
 * ```
 */
export function onOnDeviceOrientation(
	callback: (event: DeviceOrientationEvent) => void,
): (() => void) | null {
	if (!isBrowser() || typeof DeviceOrientationEvent === "undefined") return null;

	window.addEventListener("deviceorientation", callback);

	return () => {
		window.removeEventListener("deviceorientation", callback);
	};
}

/**
 * Listens for device motion events (acceleration, rotation rate).
 *
 * @param callback - Called with each `DeviceMotionEvent`.
 * @returns A cleanup function that removes the listener, or `null` if unavailable.
 *
 * @example
 * ```ts
 * const off = onOnDeviceMotion((e) => {
 *   console.log("Acceleration:", e.acceleration);
 * });
 * ```
 */
export function onOnDeviceMotion(
	callback: (event: DeviceMotionEvent) => void,
): (() => void) | null {
	if (!isBrowser()) return null;

	window.addEventListener("devicemotion", callback);

	return () => {
		window.removeEventListener("devicemotion", callback);
	};
}

// ============================================================
// Vibration
// ============================================================

/**
 * Triggers the device vibration motor with a given pattern.
 *
 * @param pattern - A single duration (ms) or an array of vibrate/pause durations.
 * @returns `true` if vibration was triggered, `false` otherwise.
 *
 * @example
 * ```ts
 * onVibrate(200);           // vibrate 200 ms
 * onVibrate([100, 50, 100]); // vibrate, pause, vibrate
 * ```
 */
export function onVibrate(pattern: number | number[]): boolean {
	if (isBrowser() && "vibrate" in navigator) {
		return navigator.vibrate(pattern);
	}
	return false;
}

/**
 * Stops any ongoing vibration.
 *
 * @returns `true` if the call succeeded.
 */
export function onStopVibration(): boolean {
	return onVibrate(0);
}

// ============================================================
// Battery
// ============================================================

/**
 * Gets the device battery status.
 *
 * @returns A `BatteryManager` object or `null` if the API is unavailable.
 *
 * @example
 * ```ts
 * const battery = await onGetBattery();
 * if (battery) {
 *   console.log(`${Math.round(battery.level * 100)}%`);
 * }
 * ```
 */
export async function onGetBattery(): Promise<BatteryManager | null> {
	if (!isBrowser()) return null;

	const nav = navigator as Navigator & {
		getBattery?: () => Promise<BatteryManager>;
	};

	if (!nav.getBattery) return null;

	try {
		return await nav.getBattery();
	} catch (error) {
		onLogger("[getBattery] Error:", error, "error");
		return null;
	}
}
