import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const postgresMock = vi.hoisted(() => vi.fn());
const contractFromJsonMock = vi.hoisted(() => vi.fn((contract: unknown) => contract));

vi.mock("@prisma/orm-postgres/runtime", () => ({ default: postgresMock }));
vi.mock("@prisma/orm-postgres/static", () => ({ contractFromJson: contractFromJsonMock }));

import {
	onCreatePrismaStore,
	onPrismaClient,
	PrismaConversationStore,
} from "@/prisma/index.js";
import type { AiMessage } from "@/types/index.js";

function createDb(): Record<string, any> {
	const db = { orm: { public: {} } } as Record<string, any>;

	db.orm.public.Conversation = {
		create: vi.fn(async (data?: { channel?: string }) => ({ id: "conv-1", ...(data ?? {}) })),
		where: vi.fn(() => ({
			first: vi.fn().mockResolvedValue(null),
			delete: vi.fn().mockResolvedValue(undefined),
		})),
	};

	db.orm.public.Message = {
		create: vi.fn(async (data: unknown) => ({ ...((data ?? {}) as object) })),
		where: vi.fn(() => ({
			orderBy: vi.fn(() => ({ all: vi.fn().mockResolvedValue([]) })),
		})),
	};

	return db;
}

const db = createDb();

describe("prisma client", () => {
	const originalDatabaseUrl = process.env.DATABASE_URL;

	beforeEach(() => {
		postgresMock.mockReturnValue(db);
	});

	afterEach(() => {
		if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
		else process.env.DATABASE_URL = originalDatabaseUrl;
	});

	it("fails with a clear error when DATABASE_URL is missing (lazy client)", () => {
		delete process.env.DATABASE_URL;

		expect(() => onPrismaClient()).toThrow(/DATABASE_URL/);
		expect(postgresMock).not.toHaveBeenCalled();
	});

	it("memoizes the client once a URL is provided", () => {
		delete process.env.DATABASE_URL;

		const first = onPrismaClient("postgresql://user:pass@localhost:5432/test");
		const second = onPrismaClient();

		expect(second).toBe(first);
		expect(postgresMock).toHaveBeenCalledTimes(1);
	});
});

describe("prisma assistant store", () => {
	it("exposes the ConversationStore contract from the factory", () => {
		const store = onCreatePrismaStore();

		expect(Object.keys(store).sort()).toEqual([
			"append",
			"create",
			"exists",
			"getHistory",
			"reset",
		]);
		for (const method of Object.values(store)) expect(typeof method).toBe("function");
	});

	it("shares the same contract through the default store", () => {
		expect(Object.keys(PrismaConversationStore).sort()).toEqual([
			"append",
			"create",
			"exists",
			"getHistory",
			"reset",
		]);
	});

	it("creates a conversation and returns its id", async () => {
		const store = onCreatePrismaStore();

		const withChannel = await store.create("channel-a");
		const withoutChannel = await store.create();

		expect(withChannel).toBe("conv-1");
		expect(withoutChannel).toBe("conv-1");
		expect(db.orm.public.Conversation.create).toHaveBeenNthCalledWith(1, { channel: "channel-a" });
		expect(db.orm.public.Conversation.create).toHaveBeenNthCalledWith(2, {});
	});

	it("reports existence from the conversation row", async () => {
		const store = onCreatePrismaStore();

		db.orm.public.Conversation.where.mockImplementation(() => ({
			first: vi.fn().mockResolvedValue({ id: "conv-1" }),
			delete: vi.fn().mockResolvedValue(undefined),
		}));
		await expect(store.exists("conv-1")).resolves.toBe(true);

		db.orm.public.Conversation.where.mockImplementation(() => ({
			first: vi.fn().mockResolvedValue(null),
			delete: vi.fn().mockResolvedValue(undefined),
		}));
		await expect(store.exists("missing")).resolves.toBe(false);
	});

	it("appends a message row for the session", async () => {
		const store = onCreatePrismaStore();
		const message: AiMessage = { role: "user", content: "hello" };

		await store.append("session-1", message);

		expect(db.orm.public.Message.create).toHaveBeenCalledWith({
			conversationId: "session-1",
			role: "user",
			content: "hello",
		});
	});

	it("maps message rows to the history shape", async () => {
		const store = onCreatePrismaStore();

		db.orm.public.Message.where.mockImplementation(() => ({
			orderBy: vi.fn(() => ({
				all: vi.fn().mockResolvedValue([
					{ role: "assistant", content: "hi" },
					{ role: "user", content: "hey" },
				]),
			})),
		}));

		const history = await store.getHistory("session-1");

		expect(history).toEqual([
			{ role: "assistant", content: "hi" },
			{ role: "user", content: "hey" },
		]);
		expect(db.orm.public.Message.where).toHaveBeenCalledWith({ conversationId: "session-1" });
	});

	it("deletes the conversation on reset", async () => {
		const store = onCreatePrismaStore();

		await store.reset("session-1");

		expect(db.orm.public.Conversation.where).toHaveBeenCalledWith({ id: "session-1" });
	});
});