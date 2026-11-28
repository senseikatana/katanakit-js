import {
	onAddClass,
	onGetRoot,
	onOn,
	onRemoveClass,
	onSetAttribute,
} from "@/infrastructure/dom/dom.service.js";
import {
	onGetStorage,
	onRemoveStorage,
	onSetStorage,
} from "@/infrastructure/storage/storage.service.js";
import type { ThemeMode, ThemeOptions } from "@/types/index.js";

// ============================================================
// Constants and helpers
// ============================================================

const VALID_THEME_MODES: readonly ThemeMode[] = ["light", "dark", "system"];

function isThemeMode(value: unknown): value is ThemeMode {
	return typeof value === "string" && (VALID_THEME_MODES as readonly string[]).includes(value);
}

function isBrowser(): boolean {
	return typeof window !== "undefined" && typeof document !== "undefined";
}

// ============================================================
// Module-level state
// ============================================================

let mode: ThemeMode = "system";
let storageKey = "theme";
let attribute = "data-theme";
let target: HTMLElement | null = null;
let onChange: ((mode: ThemeMode, resolved: "light" | "dark") => void) | undefined;
let mediaQuery: MediaQueryList | null = null;
let cleanMediaQueryListener: (() => void) | null = null;

// ============================================================
// Internal helpers
// ============================================================

/**
 * Resolves the current theme to a concrete `"light"` or `"dark"` value.
 *
 * @returns The resolved color scheme.
 */
function getResolved(): "light" | "dark" {
	if (mode !== "system") return mode;
	return onPrefersColorScheme() ? "dark" : "light";
}

/** Applies the current theme to the DOM target (attribute + CSS classes). */
function applyTheme(): void {
	if (!target) return;

	const resolved = getResolved();

	// Set the attribute, e.g. data-theme="dark".
	onSetAttribute(target, attribute, resolved);

	// Toggle CSS classes.
	onRemoveClass(target, ["light", "dark"]);
	onAddClass(target, resolved);

	onChange?.(mode, resolved);
}

/** Registers a `matchMedia` listener that re-applies the theme when the system color scheme changes (only relevant in `"system"` mode). */
function setupMediaQueryListener(): void {
	if (!isBrowser() || !window.matchMedia) return;

	// Clean up any existing listener before registering a new one.
	if (cleanMediaQueryListener) {
		cleanMediaQueryListener();
		cleanMediaQueryListener = null;
	}

	mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

	// Register the listener using DomService.
	cleanMediaQueryListener = onOn(mediaQuery, "change", () => {
		if (mode === "system") {
			applyTheme();
		}
	});
}

// ============================================================
// Public API
// ============================================================

/**
 * Initializes the theme system. Reads the stored preference (or falls back
 * to `defaultMode`), applies the theme, and registers a system color-scheme
 * listener for `"system"` mode.
 *
 * @param options - Configuration for the theme system.
 *
 * @example
 * ```ts
 * onInitTheme({
 *   defaultMode: "dark",
 *   storageKey: "app-theme",
 *   onChange: (mode, resolved) => console.log(mode, resolved),
 * });
 * ```
 */
export const onInitTheme = (options: ThemeOptions = {}): void => {
	if (!isBrowser()) return;

	storageKey = options.storageKey ?? "theme";
	attribute = options.attribute ?? "data-theme";
	target = options.target ?? onGetRoot();
	onChange = options.onChange;

	const stored = onGetStorage(storageKey);
	const defaultMode = isThemeMode(options.defaultMode) ? options.defaultMode : "system";
	mode = isThemeMode(stored) ? stored : defaultMode;

	applyTheme();
	setupMediaQueryListener();
};

/**
 * Sets the theme mode and persists it to storage.
 *
 * @param newMode - The desired theme mode (`"light"`, `"dark"`, or `"system"`).
 *
 * @example
 * ```ts
 * onSetThemeMode("dark");
 * ```
 */
export const onSetThemeMode = (newMode: ThemeMode): void => {
	if (!isBrowser()) return;

	mode = isThemeMode(newMode) ? newMode : "system";
	onSetStorage(storageKey, mode, "localStorage");
	applyTheme();
};

/**
 * Returns the current theme mode (may be `"system"`).
 *
 * @returns The active {@link ThemeMode}.
 *
 * @example
 * ```ts
 * const current = onGetThemeMode(); // "light" | "dark" | "system"
 * ```
 */
export const onGetThemeMode = (): ThemeMode => mode;

/**
 * Returns the resolved theme (`"light"` or `"dark"`), accounting for system
 * preference when mode is `"system"`.
 *
 * @returns The resolved color scheme.
 *
 * @example
 * ```ts
 * const scheme = onGetResolved(); // "light" or "dark"
 * ```
 */
export const onGetResolved = (): "light" | "dark" => {
	if (mode !== "system") return mode;
	return onPrefersColorScheme() ? "dark" : "light";
};

/**
 * Checks whether the user's OS is set to prefer a dark color scheme.
 *
 * @returns `true` if the system prefers dark mode.
 *
 * @example
 * ```ts
 * if (onPrefersColorScheme()) {
 *   // user prefers dark
 * }
 * ```
 */
export const onPrefersColorScheme = (): boolean => {
	if (!isBrowser() || !window.matchMedia) return false;
	return window.matchMedia("(prefers-color-scheme: dark)").matches;
};

/**
 * Toggles between `"light"` and `"dark"` (ignores `"system"`).
 *
 * @example
 * ```ts
 * onToggleTheme(); // light -> dark, dark -> light
 * ```
 */
export const onToggleTheme = (): void => {
	const current = getResolved();
	onSetThemeMode(current === "light" ? "dark" : "light");
};

/**
 * Resets the theme to `"system"` and removes the stored preference.
 *
 * @example
 * ```ts
 * onResetTheme();
 * ```
 */
export const onResetTheme = (): void => {
	if (!isBrowser()) return;
	onRemoveStorage(storageKey);
	mode = "system";
	applyTheme();
};

/**
 * Cleans up the media-query listener. Call this when the theme system is
 * no longer needed (e.g. during teardown in tests).
 *
 * @example
 * ```ts
 * onDestroyTheme();
 * ```
 */
export const onDestroyTheme = (): void => {
	if (cleanMediaQueryListener) {
		cleanMediaQueryListener();
		cleanMediaQueryListener = null;
		mediaQuery = null;
	}
};
