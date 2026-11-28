import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { onParseSmartVideoOptions } from "@/core/services/media.service";
import { onValidate } from "@/core/services/validation.service";
import { onGetUploadsPlaylistId, onInitYoutube } from "@/core/services/youtube.service";
import {
	AiMessageSchema,
	AiRoleSchema,
	AiToolCallSchema,
	ApiErrorSchema,
	LogLevelSchema,
	RssConfigSchema,
	RssItemSchema,
	SmartVideoOptionsSchema,
	YoutubeListParamsSchema,
	YoutubeVideoNormalizedSchema,
} from "@/schemas/index.js";

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("onValidate", () => {
	it("returns typed data on success", () => {
		const result = onValidate(z.object({ name: z.string() }), { name: "katana" });
		expect(result.ok).toBe(true);
		if (result.ok) expect(result.data).toEqual({ name: "katana" });
	});

	it("returns a Validation Error Safe Result on failure", () => {
		const result = onValidate(z.object({ age: z.number() }), { age: "old" });
		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.error.message).toMatch(/Validation Error/);
			expect(result.error.message).toContain("age");
			expect(result.status).toBe(400);
			expect(result.data).toBeNull();
		}
	});
});

describe("schemas", () => {
	it("accepts valid SmartVideoOptions and rejects missing src/title", () => {
		expect(
			onValidate(SmartVideoOptionsSchema, {
				src: "https://youtu.be/dQw4w9WgXcQ",
				title: "Talk",
			}).ok,
		).toBe(true);
		const bad = onParseSmartVideoOptions({ src: "", title: "" });
		expect(bad.ok).toBe(false);
		if (!bad.ok) expect(bad.error.message).toContain("src");
	});

	it("accepts RSS items with string or Date pubDate", () => {
		const base = { title: "Post", link: "/blog/post/", description: "Excerpt" };
		expect(onValidate(RssItemSchema, { ...base, pubDate: "2024-01-15" }).ok).toBe(true);
		expect(onValidate(RssItemSchema, { ...base, pubDate: new Date() }).ok).toBe(true);
		expect(onValidate(RssItemSchema, { ...base }).ok).toBe(false);
		expect(
			onValidate(RssConfigSchema, {
				title: "Blog",
				description: "Feed",
				site: "https://example.com",
				items: [],
			}).ok,
		).toBe(true);
	});

	it("validates OpenAI-compatible wire shapes", () => {
		expect(AiRoleSchema.safeParse("assistant").success).toBe(true);
		expect(AiRoleSchema.safeParse("robot").success).toBe(false);
		expect(
			onValidate(AiMessageSchema, {
				role: "assistant",
				content: "hi",
				tool_calls: [{ id: "1", type: "function", function: { name: "f", arguments: "{}" } }],
			}).ok,
		).toBe(true);
		expect(onValidate(AiToolCallSchema, { id: "1", type: "other" }).ok).toBe(false);
	});

	it("rejects out-of-range YouTube page sizes and validates normalized videos", () => {
		expect(onValidate(YoutubeListParamsSchema, { maxResults: 51 }).ok).toBe(false);
		expect(onValidate(YoutubeListParamsSchema, { maxResults: 12 }).ok).toBe(true);
		expect(
			onValidate(YoutubeVideoNormalizedSchema, {
				id: "dQw4w9WgXcQ",
				title: "T",
				description: "D",
				publishedAt: "2024-01-15T00:00:00Z",
				thumbnails: {
					default: "a",
					medium: "b",
					high: "c",
				},
				thumbnail: "c",
				url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
				embedUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0",
			}).ok,
		).toBe(true);
	});

	it("validates error and level unions", () => {
		expect(onValidate(ApiErrorSchema, { message: "x", status: 500 }).ok).toBe(true);
		expect(onValidate(LogLevelSchema, "verbose").ok).toBe(false);
	});
});

describe("youtube.service runtime validation", () => {
	it("rejects malformed channels.list payloads with a 502", async () => {
		onInitYoutube({ apiKey: "key-123", channelId: "UCxxxxxxxxxxxxxxxxxxxxxx" });
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(
				new Response(JSON.stringify({ items: "not-an-array" }), {
					status: 200,
					headers: { "Content-Type": "application/json" },
				}),
			),
		);
		const result = await onGetUploadsPlaylistId();
		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.status).toBe(502);
			expect(result.error.message).toMatch(/unexpected channels\.list/);
		}
	});
});
