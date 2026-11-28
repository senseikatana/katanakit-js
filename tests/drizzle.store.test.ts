import { afterEach, describe, expect, it } from "vitest";

import {
	DrizzleConversationStore,
	onCreateDrizzleStore,
	onDrizzleClient,
} from "@/adapters/drizzle/index.js";

describe("drizzle adapter", () => {
	const originalDatabaseUrl = process.env.DATABASE_URL;

	afterEach(() => {
		if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
		else process.env.DATABASE_URL = originalDatabaseUrl;
	});

	it("exposes the ConversationStore contract from the factory", () => {
		const store = onCreateDrizzleStore();

		expect(Object.keys(store).sort()).toEqual([
			"append",
			"create",
			"exists",
			"getHistory",
			"reset",
		]);
		for (const method of Object.values(store)) expect(typeof method).toBe("function");
	});

	it("fails with a clear error when DATABASE_URL is missing (lazy client)", async () => {
		delete process.env.DATABASE_URL;

		await expect(DrizzleConversationStore.exists("missing")).rejects.toThrow(/DATABASE_URL/);
	});

	it("memoizes the client once a URL is provided", () => {
		delete process.env.DATABASE_URL;

		const first = onDrizzleClient("postgresql://user:pass@localhost:5432/test");
		const second = onDrizzleClient();

		expect(second).toBe(first);
	});
});
