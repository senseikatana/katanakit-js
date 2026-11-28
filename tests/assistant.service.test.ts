import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
	onCreateMemoryStore,
	onCreateSession,
	onGetHistory,
	onInitAssistant,
	onReply,
	onResetSession,
	onSessionExists,
} from "@/core/services/assistant.service";

function jsonResponse(payload: unknown, status = 200): Response {
	return new Response(JSON.stringify(payload), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

describe("Assistant", () => {
	beforeEach(() => {
		onInitAssistant({ apiKey: "test-key", store: onCreateMemoryStore() });
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("creates a session and returns a reply", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(
				jsonResponse({
					choices: [{ message: { content: "Hello from Kitt" }, finish_reason: "stop" }],
				}),
			),
		);

		const result = await onReply(undefined, "Hi");

		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.data.reply).toBe("Hello from Kitt");
			expect(result.data.sessionId).toBeTruthy();
			const history = await onGetHistory(result.data.sessionId);
			expect(history).toHaveLength(2);
			expect(history[0]).toEqual({ role: "user", content: "Hi" });
			expect(history[1]).toEqual({ role: "assistant", content: "Hello from Kitt" });
		}
	});

	it("reuses an existing session id", async () => {
		const sessionId = await onCreateSession("rest");
		vi.stubGlobal(
			"fetch",
			vi
				.fn()
				.mockResolvedValue(
					jsonResponse({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] }),
				),
		);

		const result = await onReply(sessionId, "again");

		expect(result.ok).toBe(true);
		if (result.ok) expect(result.data.sessionId).toBe(sessionId);
	});

	it("does not persist messages when the provider fails", async () => {
		const sessionId = await onCreateSession();
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(jsonResponse({ error: { message: "nope" } }, 500)),
		);

		const result = await onReply(sessionId, "fail please");

		expect(result.ok).toBe(false);
		expect(await onGetHistory(sessionId)).toEqual([]);
	});

	it("resets a session", async () => {
		vi.stubGlobal(
			"fetch",
			vi
				.fn()
				.mockResolvedValue(
					jsonResponse({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] }),
				),
		);
		const result = await onReply(undefined, "hello");
		expect(result.ok).toBe(true);
		if (!result.ok) return;

		await onResetSession(result.data.sessionId);
		expect(await onGetHistory(result.data.sessionId)).toEqual([]);
	});

	it("reports session existence", async () => {
		const sessionId = await onCreateSession();
		expect(await onSessionExists(sessionId)).toBe(true);
		expect(await onSessionExists("does-not-exist")).toBe(false);
	});

	it("rejects a reply for an unknown session", async () => {
		const result = await onReply("ghost-session", "hello");
		expect(result.ok).toBe(false);
		expect(result.error?.status).toBe(404);
	});
});
