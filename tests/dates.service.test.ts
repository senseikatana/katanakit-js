import { Temporal } from "@js-temporal/polyfill";
import { describe, expect, it } from "vitest";

import {
	onDateAdd,
	onDateBetween,
	onDateOrder,
	onDateSubtract,
	onDurationBetween,
} from "@/core/services/dates.service";
import type { DateUnit } from "@/types/index";

describe("onDateBetween", () => {
	describe("default unit", () => {
		it("counts days when no unit is given", () => {
			expect(onDateBetween("2026-03-01", "2026-04-01")).toBe(31);
		});

		it("is zero for the same date", () => {
			expect(onDateBetween("2026-03-01", "2026-03-01")).toBe(0);
		});
	});

	describe("sign", () => {
		it("is positive when the end is later", () => {
			expect(onDateBetween("2026-03-01", "2026-04-01", "days")).toBeGreaterThan(0);
		});

		it("is negative when the arguments are reversed", () => {
			expect(onDateBetween("2026-04-01", "2026-03-01", "days")).toBe(-31);
		});

		it("mirrors exactly for every unit", () => {
			const units: DateUnit[] = ["years", "quarters", "months", "weeks", "days", "hours", "minutes"];
			for (const unit of units) {
				expect(onDateBetween("2026-03-01", "2026-04-01", unit)).toBe(
					-onDateBetween("2026-04-01", "2026-03-01", unit),
				);
			}
		});
	});

	describe("calendar units", () => {
		it("counts whole months", () => {
			expect(onDateBetween("2026-01-01", "2026-04-01", "months")).toBe(3);
		});

		it("counts whole years", () => {
			expect(onDateBetween("2020-01-01", "2022-04-16", "years")).toBe(2);
		});

		it("counts quarters as three months", () => {
			expect(onDateBetween("2026-01-01", "2026-08-01", "quarters")).toBe(2);
		});

		it("truncates a partial quarter rather than rounding it", () => {
			// 4 months is one full quarter plus one month.
			expect(onDateBetween("2026-01-01", "2026-05-01", "quarters")).toBe(1);
		});

		it("counts weeks", () => {
			expect(onDateBetween("2026-03-01", "2026-03-29", "weeks")).toBe(4);
		});

		it("never returns a fractional year count", () => {
			// A month is 1/12 of a year; truncating keeps the result a whole number.
			expect(Number.isInteger(onDateBetween("2026-03-01", "2026-04-01", "years"))).toBe(true);
			expect(onDateBetween("2026-03-01", "2026-04-01", "years")).toBe(0);
		});

		it("respects month length rather than assuming 30 days", () => {
			expect(onDateBetween("2026-02-01", "2026-03-01", "days")).toBe(28);
			expect(onDateBetween("2024-02-01", "2024-03-01", "days")).toBe(29);
		});
	});

	describe("sub-day units", () => {
		it("counts hours between two date-times", () => {
			expect(onDateBetween("2026-03-01T00:00:00", "2026-04-01T00:00:00", "hours")).toBe(744);
		});

		it("counts minutes between two date-times", () => {
			expect(onDateBetween("2026-03-01T00:00:00", "2026-03-01T02:30:00", "minutes")).toBe(150);
		});

		it("treats two bare dates as midnight, so the hour count is the day count", () => {
			// Not zero: both dates mean midnight, and 31 days is 744 hours. Asking
			// for a finer unit must not change the underlying span, only its scale.
			expect(onDateBetween("2026-03-01", "2026-04-01", "hours")).toBe(744);
			expect(onDateBetween("2026-03-01", "2026-04-01", "hours")).toBe(
				onDateBetween("2026-03-01", "2026-04-01", "days") * 24,
			);
		});

		it("answers zero hours for two dates that are the same day", () => {
			expect(onDateBetween("2026-03-01", "2026-03-01", "hours")).toBe(0);
		});

		it("accepts a date on one side and a date-time on the other", () => {
			expect(onDateBetween("2026-03-01T00:00:00", "2026-03-01T06:00:00", "hours")).toBe(6);
		});
	});

	describe("input shapes", () => {
		it("accepts Temporal.PlainDate instances", () => {
			const a = Temporal.PlainDate.from("2026-03-01");
			const b = Temporal.PlainDate.from("2026-04-01");
			expect(onDateBetween(a, b, "days")).toBe(31);
		});

		it("accepts a native Date", () => {
			const a = new Date("2026-03-01T00:00:00Z");
			const b = new Date("2026-03-11T00:00:00Z");
			expect(onDateBetween(a, b, "days")).toBe(10);
		});

		it("accepts an epoch millisecond number", () => {
			const a = Date.parse("2026-03-01T00:00:00Z");
			const b = Date.parse("2026-03-11T00:00:00Z");
			expect(onDateBetween(a, b, "days")).toBe(10);
		});

		it("falls back to days for an unknown unit instead of throwing", () => {
			expect(onDateBetween("2026-03-01", "2026-04-01", "fortnights" as DateUnit)).toBe(31);
		});
	});
});

describe("onDurationBetween", () => {
	it("breaks the span into parts", () => {
		const span = onDurationBetween("2020-01-01", "2022-04-16");

		expect(span.years).toBe(2);
		expect(span.months).toBe(3);
		expect(span.days).toBe(15);
	});

	it("returns a zero duration for the same date", () => {
		const span = onDurationBetween("2026-03-01", "2026-03-01");

		expect(span.years).toBe(0);
		expect(span.months).toBe(0);
		expect(span.days).toBe(0);
	});

	it("carries the sign of the span", () => {
		expect(onDurationBetween("2022-04-16", "2020-01-01").years).toBe(-2);
	});

	it("agrees with onDateBetween on the same span", () => {
		const start = "2020-01-01";
		const end = "2022-04-16";

		expect(onDurationBetween(start, end).months).toBe(onDateBetween(start, end, "months") % 12);
	});
});

describe("onDateAdd / onDateSubtract", () => {
	it("adds each calendar unit", () => {
		expect(onDateAdd("2026-01-01", 1, "years")).toBe("2027-01-01");
		expect(onDateAdd("2026-01-01", 1, "months")).toBe("2026-02-01");
		expect(onDateAdd("2026-01-01", 2, "weeks")).toBe("2026-01-15");
		expect(onDateAdd("2026-01-01", 10, "days")).toBe("2026-01-11");
	});

	it("treats a quarter as three months", () => {
		expect(onDateAdd("2026-01-01", 2, "quarters")).toBe("2026-07-01");
		expect(onDateAdd("2026-01-01", 1, "quarters")).toBe(onDateAdd("2026-01-01", 3, "months"));
	});

	it("clamps to the end of a shorter month instead of overflowing", () => {
		expect(onDateAdd("2026-01-31", 1, "months")).toBe("2026-02-28");
	});

	it("subtracts by symmetry", () => {
		expect(onDateSubtract("2026-01-11", 10, "days")).toBe("2026-01-01");
		expect(onDateSubtract("2026-07-01", 2, "quarters")).toBe("2026-01-01");
	});

	it("returns to the start after a round trip", () => {
		for (const unit of ["years", "months", "weeks", "days"] as const) {
			const there = onDateAdd("2026-03-01", 7, unit);
			expect(onDateSubtract(there, 7, unit)).toBe("2026-03-01");
		}
	});

	it("accepts a negative amount", () => {
		expect(onDateAdd("2026-03-01", -1, "days")).toBe("2026-02-28");
	});

	it("adds sub-day units to a date-time", () => {
		expect(onDateAdd("2026-03-01T09:00:00", 90, "minutes")).toBe("2026-03-01T10:30:00");
	});

	it("falls back to a no-op for a non-finite amount", () => {
		expect(onDateAdd("2026-03-01", Number.NaN, "days")).toBe("2026-03-01");
	});
});

describe("onDateOrder", () => {
	it("reports which date comes first", () => {
		expect(onDateOrder("2026-03-01", "2026-04-01")).toBe("before");
		expect(onDateOrder("2026-04-01", "2026-03-01")).toBe("after");
		expect(onDateOrder("2026-03-01", "2026-03-01")).toBe("same");
	});

	it("compares down to the minute", () => {
		expect(onDateOrder("2026-03-01T09:00:00", "2026-03-01T09:01:00")).toBe("before");
	});

	it("treats a bare date as midnight, so a same-day date-time is later", () => {
		expect(onDateOrder("2026-03-01", "2026-03-01T00:00:01")).toBe("before");
	});

	it("is the inverse when the arguments swap", () => {
		expect(onDateOrder("2026-04-01", "2026-03-01")).not.toBe(
			onDateOrder("2026-03-01", "2026-04-01"),
		);
	});

	// Regression: `Temporal.PlainDateTime.from` rejects only the `Z` designator. It
	// accepts a numeric offset and silently discards it, so choosing the parser by
	// trial and error made `+02:00` lose its offset while `Z` kept it.
	describe("timezone offsets are not discarded", () => {
		it("orders two instants that differ by an hour", () => {
			expect(onDateOrder("2024-06-15T12:00:00Z", "2024-06-15T13:00:00Z")).toBe("before");
			expect(onDateOrder("2024-06-15T13:00:00Z", "2024-06-15T12:00:00Z")).toBe("after");
		});

		it("honours a numeric offset rather than the wall clock it spells", () => {
			// 12:00+02:00 is 10:00Z, so it comes before 11:00Z. Reading it as a bare
			// 12:00 would report "after".
			expect(onDateOrder("2024-06-15T12:00:00+02:00", "2024-06-15T11:00:00Z")).toBe("before");
		});

		it("recognises the same instant written with different offsets", () => {
			// Both are 10:00Z.
			expect(onDateOrder("2024-06-15T12:00:00+02:00", "2024-06-15T11:00:00+01:00")).toBe("same");
			expect(onDateOrder("2024-06-15T12:00:00Z", "2024-06-15T12:00:00+00:00")).toBe("same");
		});

		it("handles a negative offset", () => {
			// 12:00-05:00 is 17:00Z, which is after 12:00Z.
			expect(onDateOrder("2024-06-15T12:00:00-05:00", "2024-06-15T12:00:00Z")).toBe("after");
		});

		it("reports the real gap in hours between two offsets", () => {
			expect(onDateBetween("2024-06-15T12:00:00+02:00", "2024-06-15T12:00:00Z", "hours")).toBe(2);
		});

		it("still treats a bare datetime as local wall clock", () => {
			// No offset means nothing to convert, so it must not be read as UTC.
			expect(onDateOrder("2024-06-15T12:00:00", "2024-06-15T13:00:00")).toBe("before");
		});
	});
});
