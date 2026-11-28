import type { Temporal } from "@js-temporal/polyfill";
import type { z } from "zod";

import {
	AppDateFormatOptionsSchema,
	DateOrderSchema,
	DateUnitSchema,
} from "@/schemas/core.schema.js";

import type { Locale } from "./currency.js";

export type TemporalInput =
	| string
	| number
	| Date
	| Temporal.PlainDate
	| Temporal.PlainDateTime
	| Temporal.ZonedDateTime
	| Temporal.Instant;

/** Granularity accepted by the calendar arithmetic helpers. */
export type DateUnit = z.infer<typeof DateUnitSchema>;

/** Relative ordering of two dates. */
export type DateOrder = z.infer<typeof DateOrderSchema>;

export type AppDateFormatOptions = z.infer<typeof AppDateFormatOptionsSchema>;

/** Backwards-compatible alias for {@link AppDateFormatOptions}. */
export type DateFormatOptions = AppDateFormatOptions;

/**
 * Contract of the dates facade.
 *
 * `onDateBetween`, `onDateAdd`, `onDateSubtract` and `onDateOrder` are the
 * arithmetic primitives; `onDurationBetween` is the structured breakdown.
 */
export interface DatesServiceTypes {
	onDateBetween(start: TemporalInput, end: TemporalInput, unit?: DateUnit): number;
	onDurationBetween(start: TemporalInput, end: TemporalInput): Temporal.Duration;
	onDateAdd(date: TemporalInput, amount: number, unit: DateUnit): string;
	onDateSubtract(date: TemporalInput, amount: number, unit: DateUnit): string;
	onDateOrder(date1: TemporalInput, date2: TemporalInput): DateOrder;
	onFormat(dateInput: TemporalInput, locale?: Locale, options?: Intl.DateTimeFormatOptions): string;
	onNow(): string;
	onNowDateTime(): string;
	onAddDays(date: string | Temporal.PlainDate, days: number): string;
	onSubtractDays(date: string | Temporal.PlainDate, days: number): string;
	onIsEqual(date1: string | Temporal.PlainDate, date2: string | Temporal.PlainDate): boolean;
	onIsBefore(date1: string | Temporal.PlainDate, date2: string | Temporal.PlainDate): boolean;
	onIsAfter(date1: string | Temporal.PlainDate, date2: string | Temporal.PlainDate): boolean;
	onFirstDayOfMonth(date?: string | Temporal.PlainDate): string;
	onLastDayOfMonth(date?: string | Temporal.PlainDate): string;
}
