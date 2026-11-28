import { Temporal } from "@js-temporal/polyfill";

import { DateUnitSchema } from "@/schemas/core.schema.js";
import type { DateOrder, DateUnit, Locale, TemporalInput } from "@/types/index.js";

import { onLogger } from "./logger.service.js";

/**
 * Units finer than a calendar day.
 *
 * Temporal's `PlainDate` has no sub-day arithmetic at all — asking it for
 * hours throws rather than assuming midnight. Promoting to `PlainDateTime` is
 * what makes `dateBetween(a, b, "hours")` answerable.
 */
const SUB_DAY_UNITS: ReadonlySet<DateUnit> = new Set<DateUnit>(["hours", "minutes"]);

/**
 * A string that is nothing but a calendar date: `YYYY-MM-DD`.
 *
 * This exists because `Temporal.PlainDate.from` happily **accepts**
 * `"2026-03-01T09:00:00"` and silently discards the time, so a bare
 * try/catch around `PlainDate` cannot tell the two apart. Shape is the
 * only reliable signal.
 */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A datetime that names its own offset: `...Z`, `...+02:00`, `...-05:30`, `...+02`.
 *
 * This check cannot be delegated to a `try/catch` around `PlainDateTime.from`. That
 * parser rejects only the `Z` designator and **silently accepts and discards** numeric
 * offsets — `PlainDateTime.from("12:00+02:00")` yields `12:00`, quietly shifting the
 * answer by two hours instead of failing. Deciding the parser by trial and error
 * therefore routes `Z` to the correct `Instant` branch while quietly sending `+02:00`
 * down the lossy one. Shape is the only reliable signal, so the offset is detected up
 * front.
 *
 * The leading `T` keeps a bare date from matching on its own `-DD` day component.
 */
const HAS_OFFSET = /T.*(?:[Zz]|[+-]\d{2}(?::?\d{2})?)$/;

/** A calendar date or date-time, the two shapes the arithmetic helpers accept. */
type Comparable = Temporal.PlainDate | Temporal.PlainDateTime;

/** Narrows a validated unit, falling back to `days` for anything unexpected. */
function normalizeUnit(unit: unknown): DateUnit {
	const parsed = DateUnitSchema.safeParse(unit);
	return parsed.success ? parsed.data : "days";
}

/**
 * Three-way comparison across both comparable shapes.
 *
 * Going through `PlainDateTime` rather than calling each type's own
 * `compare` means one code path decides the ordering, instead of a branch per
 * shape that could disagree about what a bare date means.
 */
function order(a: Comparable, b: Comparable): DateOrder {
	const left = a instanceof Temporal.PlainDateTime ? a : a.toPlainDateTime();
	const right = b instanceof Temporal.PlainDateTime ? b : b.toPlainDateTime();
	const compared = Temporal.PlainDateTime.compare(left, right);
	return compared < 0 ? "before" : compared > 0 ? "after" : "same";
}

/**
 * DatesService - Singleton para operaciones de fechas.
 *
 * Aplica el patrón Singleton: una única instancia reutilizable que centraliza
 * toda la lógica de fechas (diferencias, formateo, aritmética y comparaciones).
 * Puro, sin I/O, seguro para SSR.
 */
export class DatesService {
	private static instance: DatesService;

	/** Constructor privado - enforce singleton. */
	private constructor() {}

	/**
	 * Obtiene la instancia única del DatesService (Singleton).
	 *
	 * @returns La instancia única de {@link DatesService}.
	 *
	 * @example
	 * ```ts
	 * const dates = DatesService.getInstance();
	 * dates.now();
	 * ```
	 */
	static getInstance(): DatesService {
		if (!DatesService.instance) {
			DatesService.instance = new DatesService();
		}
		return DatesService.instance;
	}

	/**
	 * Internal helper that adapts flexible inputs into a `PlainDate`.
	 *
	 * @param date - An ISO date string or a `Temporal.PlainDate`.
	 * @returns A `Temporal.PlainDate`.
	 */
	private toPlainDate(date: string | Temporal.PlainDate): Temporal.PlainDate {
		return typeof date === "string" ? Temporal.PlainDate.from(date) : date;
	}

	/**
	 * Normalises any accepted input into the narrowest shape that can carry the
	 * requested arithmetic.
	 *
	 * Promotes a bare calendar date to midnight, which is what makes a sub-day
	 * unit answerable at all: `dateBetween(a, b, "hours")` across two
	 * date-only inputs returns 744 for a 31-day gap rather than throwing. It
	 * does not change the span, only the scale it is reported in.
	 */
	private toComparable(date: TemporalInput, promote: boolean): Comparable {
		if (typeof date === "string") return this.fromString(date, promote);

		if (date instanceof Temporal.PlainDate) {
			return promote ? date.toPlainDateTime() : date;
		}
		if (date instanceof Temporal.PlainDateTime) return date;
		if (date instanceof Temporal.ZonedDateTime) {
			return promote ? date.toPlainDateTime() : date.toPlainDate();
		}
		if (date instanceof Temporal.Instant) {
			const zoned = date.toZonedDateTimeISO(Temporal.Now.timeZoneId());
			return promote ? zoned.toPlainDateTime() : zoned.toPlainDate();
		}
		if (date instanceof Date) return this.toComparable(date.getTime(), promote);
		if (typeof date === "number") {
			const zoned = Temporal.Instant.fromEpochMilliseconds(date).toZonedDateTimeISO(
				Temporal.Now.timeZoneId(),
			);
			return promote ? zoned.toPlainDateTime() : zoned.toPlainDate();
		}
		return date;
	}

	/**
	 * Parses a string into the shape its own syntax implies.
	 *
	 * A `Z` or numeric offset names an absolute instant, so it goes through `Instant`
	 * and lands in the local zone. Dropping the offset instead would silently shift the
	 * answer by hours, so the offset-bearing branch is chosen by {@link HAS_OFFSET},
	 * never by trial.
	 */
	private fromString(text: string, promote: boolean): Comparable {
		if (DATE_ONLY.test(text)) {
			const date = Temporal.PlainDate.from(text);
			return promote ? date.toPlainDateTime() : date;
		}

		// Bare datetime — a local wall-clock reading, with no offset to apply.
		if (!HAS_OFFSET.test(text)) {
			return Temporal.PlainDateTime.from(text);
		}

		// Offset-bearing — resolve to the real instant, then read it in the local zone.
		const zoned = Temporal.Instant.from(text).toZonedDateTimeISO(Temporal.Now.timeZoneId());
		return promote ? zoned.toPlainDateTime() : zoned.toPlainDate();
	}

	/**
	 * Returns the whole number of `unit`s between two dates.
	 *
	 * Signed, like Notion's `dateBetween`: a later `end` is positive, an
	 * earlier one negative. Never fractional — `total()` reports `0.0849` years
	 * across a month because a year is not a whole number of months, and a
	 * fractional year count is noise for a calendar API.
	 *
	 * @param start - Range start (any `TemporalInput`).
	 * @param end - Range end (any `TemporalInput`).
	 * @param unit - Granularity to report; defaults to `days`.
	 *
	 * @example
	 * ```ts
	 * dateBetween("2020-01-01", "2022-04-16");            // 836
	 * dateBetween("2020-01-01", "2022-04-16", "months");  // 27
	 * dateBetween("2022-04-16", "2020-01-01", "days");   // -836
	 * ```
	 */
	dateBetween(start: TemporalInput, end: TemporalInput, unit: DateUnit = "days"): number {
		const resolved = normalizeUnit(unit);
		const subDay = SUB_DAY_UNITS.has(resolved);
		const from = this.toComparable(start, subDay);
		const to = this.toComparable(end, subDay);

		// Quarters are exactly three months; Temporal has no quarter arithmetic,
		// so derive the month count and divide rather than inventing a calendar.
		if (resolved === "quarters") {
			const months = from
				.until(to, { largestUnit: "year" })
				.total({ unit: "months", relativeTo: from });
			return Math.trunc(months / 3);
		}

		// `relativeTo` is mandatory whenever the duration spans months: without a
		// starting point, `total()` cannot know how long "one month" was.
		return Math.trunc(
			from.until(to, { largestUnit: "year" }).total({ unit: resolved, relativeTo: from }),
		);
	}

	/**
	 * Returns the balanced breakdown of the span between two dates, without
	 * collapsing it to prose or to a single number.
	 *
	 * The shape is Temporal's own, so `.years`, `.months` and `.days` are
	 * available separately — which a single formatted string cannot give you
	 * without parsing English out of it.
	 *
	 * @example
	 * ```ts
	 * const span = durationBetween("2020-01-01", "2022-04-16");
	 * span.years;  // 2
	 * span.months; // 3
	 * span.days;   // 15
	 * ```
	 */
	durationBetween(start: TemporalInput, end: TemporalInput): Temporal.Duration {
		const from = this.toComparable(start, false);
		const to = this.toComparable(end, false);
		return from.until(to, { largestUnit: "year" });
	}

	/**
	 * Returns the date a given number of units away, preserving calendar
	 * semantics — adding one month to the 31st lands on the 31st of a shorter
	 * month, not on an overflow.
	 *
	 * @param date - Starting date.
	 * @param amount - Signed amount; negative moves backwards.
	 * @param unit - Granularity to move by.
	 *
	 * @example
	 * ```ts
	 * dateAdd("2026-01-31", 1, "months");  // "2026-02-28"
	 * dateAdd(now(), 14, "days");       // two weeks out
	 * dateAdd("2026-01-01", 2, "quarters");// "2026-07-01"
	 * ```
	 */
	dateAdd(date: TemporalInput, amount: number, unit: DateUnit): string {
		return this.shift(date, amount, unit, "add");
	}

	/** Subtracts units from a date. The mirror of {@link dateAdd}. */
	dateSubtract(date: TemporalInput, amount: number, unit: DateUnit): string {
		return this.shift(date, amount, unit, "subtract");
	}

	/** Shared implementation for add/subtract, so neither can drift. */
	private shift(
		date: TemporalInput,
		amount: number,
		unit: DateUnit,
		direction: "add" | "subtract",
	): string {
		const resolved = normalizeUnit(unit);
		const value = Number.isFinite(amount) ? amount : 0;
		const subDay = SUB_DAY_UNITS.has(resolved);
		const from = this.toComparable(date, subDay);

		const fields: Record<DateUnit, number> = {
			years: value,
			// A quarter is three months; there is no shorter honest answer.
			quarters: value * 3,
			months: value,
			weeks: value,
			days: value,
			hours: value,
			minutes: value,
		};

		const shifted = from[direction]({
			[resolved === "quarters" ? "months" : resolved]: fields[resolved],
		} as never);
		return shifted.toString();
	}

	/**
	 * Returns which of two dates comes first.
	 *
	 * A three-way comparison is what a date range filter actually needs —
	 * `before` and `after` answer different queries, and collapsing them into
	 * a boolean loses the direction you were asked about.
	 *
	 * @example
	 * ```ts
	 * dateOrder(deadline, now()); // "before" | "after" | "same"
	 * ```
	 */
	dateOrder(date1: TemporalInput, date2: TemporalInput): DateOrder {
		// Promote unconditionally. `order` normalises both sides to `PlainDateTime`
		// anyway, so a date-only input lands on midnight and keeps its usual meaning —
		// whereas leaving an offset-bearing input unpromoted collapses it to a
		// `PlainDate`, reporting two instants an hour apart as "same".
		return order(this.toComparable(date1, true), this.toComparable(date2, true));
	}

	/**
	 * Formats a date input into a localised string using `Intl.DateTimeFormat`.
	 *
	 * Accepts epoch milliseconds, ISO strings, native `Date` objects,
	 * `Temporal.Instant`, or any `Temporal` date/time type.
	 *
	 * @param dateInput - The value to format.
	 * @param locale - BCP 47 locale tag (defaults to `"en"`).
	 * @param options - `Intl.DateTimeFormatOptions` (defaults to `{}`).
	 * @returns The formatted date string.
	 * @throws {Error} If the input cannot be parsed as a date.
	 *
	 * @example
	 * ```ts
	 * format("2024-06-15");                        // "6/15/2024" (en-US)
	 * format(Date.now(), "es", { dateStyle: "full" }); // "sábado, 15 de junio de 2024"
	 * ```
	 */
	format(
		dateInput: TemporalInput,
		locale: Locale = "en",
		options: Intl.DateTimeFormatOptions = {},
	): string {
		let date: Temporal.PlainDate | Temporal.PlainDateTime | Temporal.ZonedDateTime;

		try {
			if (typeof dateInput === "number") {
				date = Temporal.Instant.fromEpochMilliseconds(dateInput).toZonedDateTimeISO(
					Temporal.Now.timeZoneId(),
				);
			} else if (typeof dateInput === "string") {
				try {
					date = Temporal.PlainDate.from(dateInput);
				} catch {
					date = Temporal.PlainDateTime.from(dateInput);
				}
			} else if (dateInput instanceof Date) {
				date = Temporal.Instant.fromEpochMilliseconds(dateInput.getTime()).toZonedDateTimeISO(
					Temporal.Now.timeZoneId(),
				);
			} else if (dateInput instanceof Temporal.Instant) {
				date = dateInput.toZonedDateTimeISO(Temporal.Now.timeZoneId());
			} else {
				date = dateInput;
			}

			return date.toLocaleString(locale, options);
		} catch (error) {
			onLogger("Invalid date input:", error, "error");
			throw new Error(`Invalid date input: ${dateInput}`);
		}
	}

	/**
	 * Returns today's date as an ISO date string.
	 *
	 * @returns The current date in `YYYY-MM-DD` format.
	 *
	 * @example
	 * ```ts
	 * now(); // "2024-06-15"
	 * ```
	 */
	now(): string {
		return Temporal.Now.plainDateISO().toString();
	}

	/**
	 * Returns the current date and time as an ISO string (no timezone offset).
	 *
	 * @returns The current date-time in `YYYY-MM-DDTHH:MM:SS` format.
	 *
	 * @example
	 * ```ts
	 * nowDateTime(); // "2024-06-15T14:30:00"
	 * ```
	 */
	nowDateTime(): string {
		return Temporal.Now.plainDateTimeISO().toString();
	}

	/**
	 * Adds a number of days to a date.
	 *
	 * @param date - Base date (ISO string or `PlainDate`).
	 * @param days - Number of days to add (can be negative).
	 * @returns The resulting date as an ISO string.
	 *
	 * @example
	 * ```ts
	 * addDays("2024-01-01", 10); // "2024-01-11"
	 * ```
	 */
	addDays(date: string | Temporal.PlainDate, days: number): string {
		return this.toPlainDate(date).add({ days }).toString();
	}

	/**
	 * Subtracts a number of days from a date.
	 *
	 * @param date - Base date (ISO string or `PlainDate`).
	 * @param days - Number of days to subtract.
	 * @returns The resulting date as an ISO string.
	 *
	 * @example
	 * ```ts
	 * subtractDays("2024-01-11", 10); // "2024-01-01"
	 * ```
	 */
	subtractDays(date: string | Temporal.PlainDate, days: number): string {
		return this.toPlainDate(date).subtract({ days }).toString();
	}

	/**
	 * Checks whether two dates are equal.
	 *
	 * @param date1 - First date (ISO string or `PlainDate`).
	 * @param date2 - Second date (ISO string or `PlainDate`).
	 * @returns `true` if the dates represent the same day.
	 *
	 * @example
	 * ```ts
	 * isEqual("2024-06-15", "2024-06-15"); // true
	 * isEqual("2024-06-15", "2024-06-16"); // false
	 * ```
	 */
	isEqual(date1: string | Temporal.PlainDate, date2: string | Temporal.PlainDate): boolean {
		return Temporal.PlainDate.compare(this.toPlainDate(date1), this.toPlainDate(date2)) === 0;
	}

	/**
	 * Checks whether `date1` is before `date2`.
	 *
	 * @param date1 - First date (ISO string or `PlainDate`).
	 * @param date2 - Second date (ISO string or `PlainDate`).
	 * @returns `true` if `date1` is strictly before `date2`.
	 *
	 * @example
	 * ```ts
	 * isBefore("2024-01-01", "2024-06-15"); // true
	 * isBefore("2024-06-15", "2024-06-15"); // false
	 * ```
	 */
	isBefore(date1: string | Temporal.PlainDate, date2: string | Temporal.PlainDate): boolean {
		return Temporal.PlainDate.compare(this.toPlainDate(date1), this.toPlainDate(date2)) < 0;
	}

	/**
	 * Checks whether `date1` is after `date2`.
	 *
	 * @param date1 - First date (ISO string or `PlainDate`).
	 * @param date2 - Second date (ISO string or `PlainDate`).
	 * @returns `true` if `date1` is strictly after `date2`.
	 *
	 * @example
	 * ```ts
	 * isAfter("2024-06-15", "2024-01-01"); // true
	 * isAfter("2024-06-15", "2024-06-15"); // false
	 * ```
	 */
	isAfter(date1: string | Temporal.PlainDate, date2: string | Temporal.PlainDate): boolean {
		return Temporal.PlainDate.compare(this.toPlainDate(date1), this.toPlainDate(date2)) > 0;
	}

	/**
	 * Returns the first day of the month for a given date.
	 *
	 * @param date - Base date (defaults to today).
	 * @returns The first day of the month as an ISO string.
	 *
	 * @example
	 * ```ts
	 * firstDayOfMonth("2024-06-15"); // "2024-06-01"
	 * ```
	 */
	firstDayOfMonth(date: string | Temporal.PlainDate = Temporal.Now.plainDateISO()): string {
		return this.toPlainDate(date).with({ day: 1 }).toString();
	}

	/**
	 * Returns the last day of the month for a given date.
	 *
	 * @param date - Base date (defaults to today).
	 * @returns The last day of the month as an ISO string.
	 *
	 * @example
	 * ```ts
	 * lastDayOfMonth("2024-02-10"); // "2024-02-29" (leap year)
	 * lastDayOfMonth("2024-06-15"); // "2024-06-30"
	 * ```
	 */
	lastDayOfMonth(date: string | Temporal.PlainDate = Temporal.Now.plainDateISO()): string {
		return this.toPlainDate(date)
			.add({ months: 1 })
			.with({ day: 1 })
			.subtract({ days: 1 })
			.toString();
	}
}

export function onDateBetween(start: TemporalInput, end: TemporalInput, unit: DateUnit = "days"): number {
	return DatesService.getInstance().dateBetween(start, end, unit);
}

export function onDurationBetween(start: TemporalInput, end: TemporalInput): Temporal.Duration {
	return DatesService.getInstance().durationBetween(start, end);
}

export function onDateAdd(date: TemporalInput, amount: number, unit: DateUnit): string {
	return DatesService.getInstance().dateAdd(date, amount, unit);
}

export function onDateSubtract(date: TemporalInput, amount: number, unit: DateUnit): string {
	return DatesService.getInstance().dateSubtract(date, amount, unit);
}

export function onDateOrder(date1: TemporalInput, date2: TemporalInput): DateOrder {
	return DatesService.getInstance().dateOrder(date1, date2);
}
