import { describe, expect, it } from "vitest";

import { onAttempt, onTryJsonParse } from "@/core/services/result.service";

describe("onAttempt", () => {
	it("wraps a resolved value", async () => {
		const result = await onAttempt(async () => 21 * 2);

		expect(result).toEqual({ data: 42, error: null, ok: true });
	});

	it("normalizes thrown SDK-style errors", async () => {
		const result = await onAttempt(() => {
			throw Object.assign(new Error("boom"), { statusCode: 503, details: { retry: true } });
		});

		expect(result.ok).toBe(false);
		expect(result).toMatchObject({
			error: { message: "boom", status: 503, details: { retry: true } },
		});
	});

	it("supports custom error mappers", async () => {
		const result = await onAttempt(
			() => {
				throw new Error("nope");
			},
			() => ({ message: "mapped", status: 418 }),
		);

		expect(result).toMatchObject({ error: { message: "mapped", status: 418 }, ok: false });
	});
});

describe("onTryJsonParse", () => {
	it("parses valid JSON", () => {
		expect(onTryJsonParse<{ a: number }>('{"a":1}')).toEqual({
			data: { a: 1 },
			error: null,
			ok: true,
		});
	});

	it("returns a Safe Result for invalid JSON", () => {
		const result = onTryJsonParse("{ broken");

		expect(result.ok).toBe(false);
		expect(result.error.status).toBe(0);
	});
});
