import type { CurrencyFormatOptions, Locale, SalePrice, SalePriceOptions } from "./currency.js";

/** Contract of the formatter facade. */
export interface IFormatterService {
	capitalize(text: string, locale?: Locale): string;
	formatCurrency(options: CurrencyFormatOptions): string;
	formatNumber(value: number, locale?: Locale, digits?: number): string;
	salePrice(options: SalePriceOptions): SalePrice;
	jsonParse<T = unknown>(json: string): T;
	jsonStringify(data: unknown): string;
	lowerCase(text: string, locale?: Locale): string;
	upperCase(text: string, locale?: Locale): string;
}

/** Contract of the unit converter facade. */
export interface IConverterService {
	toCelsius(fahrenheit: number, locale?: Locale, digits?: number): string;
	toFahrenheit(celsius: number, locale?: Locale, digits?: number): string;
	toKilometers(miles: number, locale?: Locale, digits?: number): string;
	toMiles(km: number, locale?: Locale, digits?: number): string;
	toInches(cm: number, locale?: Locale, digits?: number): string;
	toCm(inches: number, locale?: Locale, digits?: number): string;
	toKilos(pounds: number, locale?: Locale, digits?: number): string;
	toPounds(kilos: number, locale?: Locale, digits?: number): string;
}
