import { describe, expect, it } from "vitest";

import {
	onClearStorage,
	onGetStorage,
	onRemoveStorage,
	onRunStorageScope,
	onSetStorage,
} from "@/infrastructure/storage/storage.service";

describe("StorageService (SSR in-memory fallback)", () => {
	it("stores and retrieves primitive values inside a storage scope", async () => {
		await onRunStorageScope(() => {
			onSetStorage("theme", "dark");
			expect(onGetStorage("theme")).toBe("dark");
		});
	});

	it("serializes and deserializes objects", async () => {
		await onRunStorageScope(() => {
			onSetStorage("user", { id: 1, name: "John" });
			expect(onGetStorage<{ id: number; name: string }>("user")).toEqual({
				id: 1,
				name: "John",
			});
		});
	});

	it("removes a stored value", async () => {
		await onRunStorageScope(() => {
			onSetStorage("session-token", "abc123");
			onRemoveStorage("session-token");
			expect(onGetStorage("session-token")).toBeNull();
		});
	});

	it("clears the storage", async () => {
		await onRunStorageScope(() => {
			onSetStorage("cache-key", "value");
			onClearStorage();
			expect(onGetStorage("cache-key")).toBeNull();
		});
	});

	it("isolates storage across separate SSR scopes (no cross-request leak)", async () => {
		await onRunStorageScope(() => {
			onSetStorage("secret", "request-a");
		});

		await onRunStorageScope(() => {
			expect(onGetStorage("secret")).toBeNull();
			onSetStorage("secret", "request-b");
			expect(onGetStorage("secret")).toBe("request-b");
		});
	});

	it("does not persist across calls without a scope", () => {
		onSetStorage("ephemeral", "value");
		expect(onGetStorage("ephemeral")).toBeNull();
	});

	it("falls back to the raw string for malformed JSON", async () => {
		await onRunStorageScope(() => {
			onSetStorage("raw", "{ broken");
			expect(onGetStorage("raw")).toBe("{ broken");
		});
	});

	it("returns null for empty values", async () => {
		await onRunStorageScope(() => {
			onSetStorage("empty", "");
			expect(onGetStorage("empty")).toBeNull();
		});
	});
});
