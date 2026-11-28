import type { z } from "zod";

import { StorageTargetSchema } from "@/schemas/common.schema.js";

export type StorageTarget = z.infer<typeof StorageTargetSchema>;

/** Strategy contract: homogeneous storage without `any`. */
export interface StorageStrategy {
	onGetItem<T = unknown>(key: string): T | null;
	onSetItem(key: string, value: unknown): void;
	onRemoveItem(key: string): void;
	onClear(): void;
}
