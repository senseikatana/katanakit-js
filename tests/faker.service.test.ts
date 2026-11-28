import { describe, expect, it } from "vitest";

import {
	onFakeBoolean,
	onFakeCompanyName,
	onFakeDate,
	onFakeEmail,
	onFakeFirstName,
	onFakeFullName,
	onFakeLastName,
	onFakeList,
	onFakeNumber,
	onFakePhone,
	onFakeSeed,
	onFakeSetDefaultRefDate,
	onFakeText,
	onFakeUrl,
	onFakeUuid,
	onFakeVehicle,
} from "@/core/services/faker.service";
import { FakeVehicleSchema } from "@/schemas/faker.schema";

describe("faker.service", () => {
	it("generates deterministic values for a fixed seed", async () => {
		await onFakeSeed(42);
		const first = await onFakeUuid();
		await onFakeSeed(42);
		const second = await onFakeUuid();

		expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
		expect(second).toBe(first);
	});

	it("returns the seed it set and supports random-but-reproducible seeds", async () => {
		const fixed = await onFakeSeed(7);

		expect(fixed).toBe(7);

		const randomSeed = await onFakeSeed();
		expect(Number.isInteger(randomSeed)).toBe(true);

		const first = await onFakeUuid();
		await onFakeSeed(randomSeed);
		const replay = await onFakeUuid();

		expect(replay).toBe(first);
	});

	it("pins relative dates with a default reference date", async () => {
		const ref = await onFakeSetDefaultRefDate("2020-06-15");

		expect(ref.toISOString().slice(0, 10)).toBe("2020-06-15");

		await onFakeSeed(42);
		const date = await onFakeDate();

		expect(date.getTime()).toBeGreaterThanOrEqual(new Date("1970-01-01").getTime());
		expect(date.getTime()).toBeLessThanOrEqual(ref.getTime());

		await onFakeSetDefaultRefDate();
	});

	it("generates primitives with the expected shape", async () => {
		const [email, fullName, firstName, lastName, phone, company, url, text, flag] = await Promise.all(
			[
				onFakeEmail(),
				onFakeFullName(),
				onFakeFirstName(),
				onFakeLastName(),
				onFakePhone(),
				onFakeCompanyName(),
				onFakeUrl(),
				onFakeText(5),
				onFakeBoolean(),
			],
		);

		expect(email).toContain("@");
		expect(fullName.length).toBeGreaterThan(0);
		expect(firstName.length).toBeGreaterThan(0);
		expect(lastName.length).toBeGreaterThan(0);
		expect(phone.length).toBeGreaterThan(0);
		expect(company.length).toBeGreaterThan(0);
		expect(url).toMatch(/^https?:\/\//);
		expect(text.split(" ")).toHaveLength(5);
		expect(typeof flag).toBe("boolean");
	});

	it("keeps numbers inside the requested range", async () => {
		const values = await onFakeList(() => onFakeNumber(10, 20), 25);

		expect(values).toHaveLength(25);
		for (const value of values) {
			expect(value).toBeGreaterThanOrEqual(10);
			expect(value).toBeLessThanOrEqual(20);
		}
	});

	it("generates dates within bounds", async () => {
		const from = new Date("2020-01-01");
		const to = new Date("2020-12-31");

		const date = await onFakeDate(from, to);

		expect(date).toBeInstanceOf(Date);
		expect(date.getTime()).toBeGreaterThanOrEqual(from.getTime());
		expect(date.getTime()).toBeLessThanOrEqual(to.getTime());
	});

	it("generates schema-valid vehicles", async () => {
		const vehicle = await onFakeVehicle();

		expect(FakeVehicleSchema.safeParse(vehicle).success).toBe(true);
	});

	it("rejects invalid list counts", async () => {
		await expect(onFakeList(() => 1, -1)).rejects.toThrow(/non-negative integer/);
	});
});
