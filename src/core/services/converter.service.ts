import type { IConverterService, IFormatterService, Locale } from "@/types/index.js";

import { FormatterService } from "./formatter.service.js";

/**
 * UnitConverterService — Singleton facade for physical unit conversions.
 *
 * Applies the **Singleton** pattern ({@link UnitConverterService.getInstance}),
 * the **Facade** pattern (one call per conversion) and **Dependency Injection**:
 * it never formats numbers itself, it delegates to an injected
 * {@link IFormatterService}. Swap that dependency through
 * {@link UnitConverterService.create} or {@link UnitConverterService.setFormatter}.
 *
 * Every conversion is pure and returns a formatted string; the underlying
 * factors are instance state, never statics.
 *
 * @example
 * ```ts
 * import { toKilometers } from "katanakit-js";
 *
 * toKilometers(1); // "1.61"
 * ```
 */
export class UnitConverterService implements IConverterService {
	private static instance: UnitConverterService;

	/** Number formatter dependency — injected, never imported at call sites. */
	private formatter: IFormatterService;

	/** International statute mile in kilometers (shared by both directions). */
	private readonly kmPerMile = 1.60934;
	/** International avoirdupois pound in kilograms. */
	private readonly kgPerPound = 0.453592;
	/** International inch in centimeters. */
	private readonly cmPerInch = 2.54;

	/** Private constructor — enforce Singleton. */
	private constructor(formatter?: IFormatterService) {
		this.formatter = formatter ?? FormatterService.getInstance();
	}

	/** Returns the shared instance (Singleton). */
	static getInstance(): UnitConverterService {
		if (!UnitConverterService.instance) {
			UnitConverterService.instance = new UnitConverterService();
		}
		return UnitConverterService.instance;
	}

	/**
	 * Creates a NO-singleton instance with an injected formatter (DI).
	 * Useful for tests or for custom number formatting.
	 *
	 * @param formatter - Formatter to inject. Defaults to `FormatterService`.
	 * @returns A new {@link UnitConverterService}.
	 *
	 * @example
	 * ```ts
	 * const converter = UnitConverterService.create(myFormatter);
	 * ```
	 */
	static create(formatter?: IFormatterService): UnitConverterService {
		return new UnitConverterService(formatter);
	}

	/**
	 * Swaps the number formatter dependency at runtime (DI).
	 *
	 * @param formatter - The new formatter to delegate to.
	 */
	setFormatter(formatter: IFormatterService): void {
		this.formatter = formatter;
	}

	/** Formats a converted value through the injected formatter. */
	private format(value: number, locale: Locale, digits: number): string {
		return this.formatter.formatNumber(value, locale, digits);
	}

	/**
	 * Pure: °F → °C (formatted).
	 *
	 * @param fahrenheit - Temperature in Fahrenheit.
	 * @param locale - BCP 47 locale tag. Defaults to `"en"`.
	 * @param digits - Fraction digits. Defaults to `2`.
	 * @returns The formatted Celsius string.
	 *
	 * @example
	 * ```ts
	 * import { toCelsius } from "katanakit-js";
	 *
	 * toCelsius(212); // "100.00"
	 * toCelsius(32);  // "0.00"
	 * ```
	 */
	toCelsius(fahrenheit: number, locale: Locale = "en", digits = 2): string {
		return this.format((fahrenheit - 32) / 1.8, locale, digits);
	}

	/**
	 * Pure: °C → °F (formatted).
	 *
	 * @param celsius - Temperature in Celsius.
	 * @param locale - BCP 47 locale tag. Defaults to `"en"`.
	 * @param digits - Fraction digits. Defaults to `2`.
	 * @returns The formatted Fahrenheit string.
	 *
	 * @example
	 * ```ts
	 * import { toFahrenheit } from "katanakit-js";
	 *
	 * toFahrenheit(100); // "212.00"
	 * toFahrenheit(0);   // "32.00"
	 * ```
	 */
	toFahrenheit(celsius: number, locale: Locale = "en", digits = 2): string {
		return this.format(celsius * 1.8 + 32, locale, digits);
	}

	/**
	 * Pure: miles → kilometers (formatted). Round-trips with {@link UnitConverterService.toMiles}.
	 *
	 * @param miles - Distance in miles.
	 * @param locale - BCP 47 locale tag. Defaults to `"en"`.
	 * @param digits - Fraction digits. Defaults to `2`.
	 * @returns The formatted kilometer string.
	 *
	 * @example
	 * ```ts
	 * import { toKilometers } from "katanakit-js";
	 *
	 * toKilometers(1); // "1.61"
	 * ```
	 */
	toKilometers(miles: number, locale: Locale = "en", digits = 2): string {
		return this.format(miles * this.kmPerMile, locale, digits);
	}

	/**
	 * Pure: kilometers → miles (formatted). Round-trips with {@link UnitConverterService.toKilometers}.
	 *
	 * @param km - Distance in kilometers.
	 * @param locale - BCP 47 locale tag. Defaults to `"en"`.
	 * @param digits - Fraction digits. Defaults to `2`.
	 * @returns The formatted mile string.
	 *
	 * @example
	 * ```ts
	 * import { toMiles } from "katanakit-js";
	 *
	 * toMiles(1.60934); // "1.00"
	 * ```
	 */
	toMiles(km: number, locale: Locale = "en", digits = 2): string {
		return this.format(km / this.kmPerMile, locale, digits);
	}

	/**
	 * Pure: centimeters → inches (formatted).
	 *
	 * @param cm - Length in centimeters.
	 * @param locale - BCP 47 locale tag. Defaults to `"en"`.
	 * @param digits - Fraction digits. Defaults to `2`.
	 * @returns The formatted inch string.
	 *
	 * @example
	 * ```ts
	 * import { toInches } from "katanakit-js";
	 *
	 * toInches(2.54); // "1.00"
	 * ```
	 */
	toInches(cm: number, locale: Locale = "en", digits = 2): string {
		return this.format(cm / this.cmPerInch, locale, digits);
	}

	/**
	 * Pure: inches → centimeters (formatted).
	 *
	 * @param inches - Length in inches.
	 * @param locale - BCP 47 locale tag. Defaults to `"en"`.
	 * @param digits - Fraction digits. Defaults to `2`.
	 * @returns The formatted centimeter string.
	 *
	 * @example
	 * ```ts
	 * import { toCm } from "katanakit-js";
	 *
	 * toCm(1); // "2.54"
	 * ```
	 */
	toCm(inches: number, locale: Locale = "en", digits = 2): string {
		return this.format(inches * this.cmPerInch, locale, digits);
	}

	/**
	 * Pure: pounds → kilograms (formatted).
	 *
	 * @param pounds - Weight in pounds.
	 * @param locale - BCP 47 locale tag. Defaults to `"en"`.
	 * @param digits - Fraction digits. Defaults to `2`.
	 * @returns The formatted kilogram string.
	 *
	 * @example
	 * ```ts
	 * import { toKilos } from "katanakit-js";
	 *
	 * toKilos(1); // "0.45"
	 * ```
	 */
	toKilos(pounds: number, locale: Locale = "en", digits = 2): string {
		return this.format(pounds * this.kgPerPound, locale, digits);
	}

	/**
	 * Pure: kilograms → pounds (formatted).
	 *
	 * @param kilos - Weight in kilograms.
	 * @param locale - BCP 47 locale tag. Defaults to `"en"`.
	 * @param digits - Fraction digits. Defaults to `2`.
	 * @returns The formatted pound string.
	 *
	 * @example
	 * ```ts
	 * import { toPounds } from "katanakit-js";
	 *
	 * toPounds(1); // "2.20"
	 * ```
	 */
	toPounds(kilos: number, locale: Locale = "en", digits = 2): string {
		return this.format(kilos / this.kgPerPound, locale, digits);
	}
}

export function onToCelsius(fahrenheit: number, locale: Locale = "en", digits = 2): string {
	return UnitConverterService.getInstance().toCelsius(fahrenheit, locale, digits);
}

export function onToFahrenheit(celsius: number, locale: Locale = "en", digits = 2): string {
	return UnitConverterService.getInstance().toFahrenheit(celsius, locale, digits);
}

export function onToKilometers(miles: number, locale: Locale = "en", digits = 2): string {
	return UnitConverterService.getInstance().toKilometers(miles, locale, digits);
}

export function onToMiles(km: number, locale: Locale = "en", digits = 2): string {
	return UnitConverterService.getInstance().toMiles(km, locale, digits);
}

export function onToInches(cm: number, locale: Locale = "en", digits = 2): string {
	return UnitConverterService.getInstance().toInches(cm, locale, digits);
}

export function onToCm(inches: number, locale: Locale = "en", digits = 2): string {
	return UnitConverterService.getInstance().toCm(inches, locale, digits);
}

export function onToKilos(pounds: number, locale: Locale = "en", digits = 2): string {
	return UnitConverterService.getInstance().toKilos(pounds, locale, digits);
}

export function onToPounds(kilos: number, locale: Locale = "en", digits = 2): string {
	return UnitConverterService.getInstance().toPounds(kilos, locale, digits);
}
