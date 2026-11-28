import "dotenv/config";

import { onInitAssistant } from "@/core/services/assistant.service.js";

import { onStartAssistant } from "./assistant.service.js";

if (process.env.DATABASE_URL) {
	const { onCreatePrismaStore } = await import("../../prisma/assistant.store.js");
	onInitAssistant({ store: onCreatePrismaStore() });
} else {
	onInitAssistant();
}

onStartAssistant(Number(process.env.PORT ?? 3000), process.env.HOST ?? "localhost");
