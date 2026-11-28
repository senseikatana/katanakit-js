import { describe, expect, it } from "vitest";

import {
	GeneratorService,
	LazyNodeCryptoStrategy,
	NativeUuidStrategy,
} from "@/core/services/generator.service";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("GeneratorService", () => {
	it("is a singleton", () => {
		expect(GeneratorService.getInstance()).toBe(GeneratorService.getInstance());
	});

	it("returns monotonically increasing numeric ids", () => {
		const generator = GeneratorService.getInstance();
		const first = generator.numericId();
		const second = generator.numericId();

		expect(first).toBeGreaterThan(0);
		expect(second).toBe(first + 1);
	});

	it("generates RFC 4122 v4 UUIDs that differ across calls", () => {
		const generator = GeneratorService.getInstance();
		const first = generator.uuid();
		const second = generator.uuid();

		expect(first).toMatch(UUID_V4);
		expect(second).toMatch(UUID_V4);
		expect(first).not.toBe(second);
	});

	it("slugifies text into lower-case hyphenated slugs", () => {
		const generator = GeneratorService.getInstance();

		expect(generator.slugify("Hello World!")).toBe("hello-world");
		expect(generator.slugify("  Café au Lait  ")).toBe("cafe-au-lait");
		expect(generator.slugify("Hello   World")).toBe("hello-world");
		expect(generator.slugify("--Leading and trailing--")).toBe("leading-and-trailing");
	});

	it("throws when slugify receives empty text", () => {
		const generator = GeneratorService.getInstance();

		expect(() => generator.slugify("")).toThrow(/Text is required/);
		expect(() => generator.slugify(undefined as unknown as string)).toThrow(/Text is required/);
	});

	it("collapses whitespace-only text to an empty slug", () => {
		expect(GeneratorService.getInstance().slugify("   ")).toBe("");
	});

	it("returns a 6-digit token in the 100000–999999 range", () => {
		const generator = GeneratorService.getInstance();

		for (let index = 0; index < 20; index++) {
			const token = generator.token();
			expect(Number.isInteger(token)).toBe(true);
			expect(token).toBeGreaterThanOrEqual(100000);
			expect(token).toBeLessThanOrEqual(999999);
		}
	});

	it("hashes with an explicit salt and is deterministic for the same salt", async () => {
		const generator = GeneratorService.getInstance();

		const first = await generator.hash("secret", "fixed-salt");
		const second = await generator.hash("secret", "fixed-salt");

		expect(first).toMatch(/^fixed-salt:[0-9a-f]{128}$/);
		expect(second).toBe(first);
	});

	it("derives a random salt when none is provided", async () => {
		const generator = GeneratorService.getInstance();

		const digest = await generator.hash("secret");

		expect(digest).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);
	});

	it("exposes pbkdf2Hash as an alias", async () => {
		const generator = GeneratorService.getInstance();

		await expect(generator.pbkdf2Hash("secret", "salt")).resolves.toBe(
			await generator.hash("secret", "salt"),
		);
	});
});

describe("strategies", () => {
	it("LazyNodeCryptoStrategy hashes through the singleton", async () => {
		const digest = await LazyNodeCryptoStrategy.hash("secret", "strategy-salt");

		expect(digest).toMatch(/^strategy-salt:[0-9a-f]{128}$/);
	});

	it("NativeUuidStrategy generates valid v4 UUIDs", () => {
		expect(NativeUuidStrategy.generate()).toMatch(UUID_V4);
	});
});