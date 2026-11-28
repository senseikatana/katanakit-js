import type { z } from "zod";

import { ThemeModeSchema } from "@/schemas/common.schema.js";

export type ThemeMode = z.infer<typeof ThemeModeSchema>;

export interface ThemeOptions {
	defaultMode?: ThemeMode;
	storageKey?: string;
	attribute?: string;
	target?: HTMLElement;
	onChange?: (mode: ThemeMode, resolved: "light" | "dark") => void;
}

/** Contract of the theme facade. */
export interface IThemeService {
	onInitTheme(options?: ThemeOptions): void;
	onSetThemeMode(mode: ThemeMode): void;
	onGetThemeMode(): ThemeMode;
	onGetResolved(): "light" | "dark";
	onPrefersColorScheme(): boolean;
	onToggleTheme(): void;
	onResetTheme(): void;
	onDestroyTheme(): void;
}
