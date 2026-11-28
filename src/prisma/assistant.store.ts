import type { AiMessage, AiRole, ConversationStore } from "@/types/index.js";

import { onPrismaClient } from "./use-prisma.js";

/**
 * Prisma-backed conversation store for the assistant.
 *
 * Persists conversations and messages so history survives restarts. Requires
 * `DATABASE_URL` to be set and the contract to be applied (`prisma db init`).
 *
 * The client is resolved lazily on first use so that importing
 * `katanakit-js/prisma` never throws when `DATABASE_URL` is absent.
 */
export function onCreatePrismaStore(): ConversationStore {
	let client: ReturnType<typeof onPrismaClient> | null = null;

	const getDb = (): ReturnType<typeof onPrismaClient> => (client ??= onPrismaClient());

	const onCreate = async (channel?: string): Promise<string> => {
		const row = await getDb().orm.public.Conversation.create(channel ? { channel } : {});
		return row.id;
	};

	const onExists = async (sessionId: string): Promise<boolean> => {
		const row = await getDb().orm.public.Conversation.where({ id: sessionId }).first();
		return row !== null;
	};

	const onAppend = async (sessionId: string, message: AiMessage): Promise<void> => {
		await getDb().orm.public.Message.create({
			conversationId: sessionId,
			role: message.role,
			content: message.content ?? "",
		});
	};

	const onGetHistory = async (sessionId: string): Promise<AiMessage[]> => {
		const rows = await getDb()
			.orm.public.Message.where({ conversationId: sessionId })
			.orderBy((m) => m.createdAt.asc())
			.all();

		return rows.map((row) => ({
			role: row.role as AiRole,
			content: row.content,
		}));
	};

	const onReset = async (sessionId: string): Promise<void> => {
		await getDb().orm.public.Conversation.where({ id: sessionId }).delete();
	};

	return {
		create: onCreate,
		exists: onExists,
		append: onAppend,
		getHistory: onGetHistory,
		reset: onReset,
	};
}

/** Shared default store backed by the Prisma client. */
export const PrismaConversationStore: ConversationStore = onCreatePrismaStore();
