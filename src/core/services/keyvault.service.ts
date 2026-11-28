import { KeyRecordSchema, VaultDataSchema } from "@/schemas/keyvault.schema.js";
import type { KeyRecord, KeyRecordInput, SafeResult, VaultData } from "@/types/index.js";

/**
 * Provider slugs whose conventional environment variable name is known.
 * Unknown providers fall back to `KATANAKIT_KEY_<PROVIDER>`, so the mapping is
 * open-ended — a new provider never needs a code change here to work.
 */
export const PROVIDER_ENV_NAMES: Readonly<Record<string, string>> = {
	anthropic: "ANTHROPIC_API_KEY",
	cohere: "COHERE_API_KEY",
	google: "GEMINI_API_KEY",
	groq: "GROQ_API_KEY",
	mistral: "MISTRAL_API_KEY",
	openai: "OPENAI_API_KEY",
	openrouter: "OPENROUTER_API_KEY",
	perplexity: "PERPLEXITY_API_KEY",
};

/** Number of bullet characters that stand in for a masked secret. */
const MASK_BULLETS = "•".repeat(10);

/**
 * KeyVaultService — Singleton facade for API key record lifecycle.
 *
 * Applies the **Singleton** pattern (one shared instance via
 * {@link KeyVaultService.getInstance}) and the **Facade** pattern: every public
 * method returns the `{ data, error, ok }` union from {@link SafeResult} (or a
 * plain value when it cannot fail) and never throws.
 *
 * The methods are pure: they take records and vault payloads as values and
 * return new ones. Persistence and encryption live in
 * `src/infrastructure/vault/vault.store.ts`, so this service stays free of
 * runtime I/O per `CONTRIBUTING.md` and is trivially testable.
 *
 * Security posture: a secret is only ever returned in full by an explicit
 * reveal call site (the CLI's `keys reveal`). Everything else — lists, logs,
 * config previews — goes through {@link KeyVaultService.maskSecret}.
 *
 * @example
 * ```ts
 * import { createKeyRecord, maskSecret } from "katanakit-js";
 *
 * const result = createKeyRecord({ provider: "openai", label: "ci", secret: "sk-…" });
 * if (result.ok) console.log(maskSecret(result.data.secret)); // sk-••••••••••••1234
 * ```
 */
export class KeyVaultService {
	private static instance: KeyVaultService;

	/** Private constructor — enforce Singleton. */
	private constructor() {}

	/** Returns the shared instance (Singleton). */
	static getInstance(): KeyVaultService {
		if (!KeyVaultService.instance) {
			KeyVaultService.instance = new KeyVaultService();
		}
		return KeyVaultService.instance;
	}

	/**
	 * Creates a validated key record with a fresh id and timestamps.
	 *
	 * @param input - Provider, label and secret (plus an optional note).
	 * @returns `{ data, error, ok }` — `error.status = 400` on validation failure.
	 */
	createKeyRecord(input: KeyRecordInput): SafeResult<KeyRecord> {
		const now = new Date().toISOString();
		const parsed = KeyRecordSchema.safeParse({
			id: globalThis.crypto.randomUUID(),
			provider: input.provider,
			label: input.label,
			secret: input.secret,
			note: input.note,
			status: "active",
			createdAt: now,
			updatedAt: now,
		});
		if (!parsed.success) {
			return {
				data: null,
				error: {
					message: `[KeyVaultService] invalid key record: ${parsed.error.issues
						.map((issue) => `${issue.path.join(".")}: ${issue.message}`)
						.join("; ")}`,
					status: 400,
					details: parsed.error.issues,
				},
				ok: false,
			};
		}
		return { data: parsed.data, error: null, ok: true };
	}

	/**
	 * Rotates a key's secret, keeping the record (and its id) stable so every
	 * config that references it stays valid. Revoked keys cannot rotate: the
	 * caller must create a new record instead.
	 *
	 * @param record - The record to rotate.
	 * @param secret - The replacement secret.
	 * @returns `{ data, error, ok }` — `error.status = 409` when revoked.
	 */
	rotateKeySecret(record: KeyRecord, secret: string): SafeResult<KeyRecord> {
		if (record.status === "revoked") {
			return {
				data: null,
				error: {
					message: `[KeyVaultService] key "${record.id}" is revoked — create a new key instead of rotating`,
					status: 409,
				},
				ok: false,
			};
		}
		const parsed = KeyRecordSchema.safeParse({
			...record,
			secret,
			updatedAt: new Date().toISOString(),
		});
		if (!parsed.success) {
			return {
				data: null,
				error: {
					message: `[KeyVaultService] invalid secret: ${parsed.error.issues
						.map((issue) => issue.message)
						.join("; ")}`,
					status: 400,
					details: parsed.error.issues,
				},
				ok: false,
			};
		}
		return { data: parsed.data, error: null, ok: true };
	}

	/**
	 * Marks a key as revoked. The record is kept for audit; revoking is
	 * idempotent and cannot fail.
	 *
	 * @param record - The record to revoke.
	 * @returns The revoked record.
	 */
	revokeKey(record: KeyRecord): KeyRecord {
		return { ...record, status: "revoked", updatedAt: new Date().toISOString() };
	}

	/**
	 * Masks a secret for display: the first 8 and last 4 characters survive on
	 * long secrets (matching the `freellma••••••••••a8e9` style), short secrets
	 * become bullets only. A mask must never leak enough to brute-force.
	 *
	 * @param secret - The secret to mask.
	 * @returns The masked form.
	 */
	maskSecret(secret: string): string {
		if (secret.length > 16) {
			return `${secret.slice(0, 8)}${MASK_BULLETS}${secret.slice(-4)}`;
		}
		return MASK_BULLETS;
	}

	/**
	 * Finds a key record by id.
	 *
	 * @param data - The vault payload to search.
	 * @param id - The record id.
	 * @returns The record, or `undefined`.
	 */
	findKey(data: VaultData, id: string): KeyRecord | undefined {
		return data.keys.find((record) => record.id === id);
	}

	/**
	 * Lists key records, newest first.
	 *
	 * @param data - The vault payload.
	 * @param options - `includeRevoked` also returns revoked records.
	 * @returns The matching records.
	 */
	listKeys(data: VaultData, options: { includeRevoked?: boolean } = {}): KeyRecord[] {
		const records = options.includeRevoked
			? data.keys
			: data.keys.filter((r) => r.status === "active");
		return [...records].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
	}

	/**
	 * Appends a record to the vault payload, touching `updatedAt`.
	 *
	 * @param data - The current vault payload.
	 * @param record - The record to append.
	 * @returns The updated payload.
	 */
	addKey(data: VaultData, record: KeyRecord): VaultData {
		return this.touch({ ...data, keys: [...data.keys, record] });
	}

	/**
	 * Replaces the record with the same id (or appends it when absent), touching
	 * `updatedAt`.
	 *
	 * @param data - The current vault payload.
	 * @param record - The replacement record.
	 * @returns The updated payload.
	 */
	replaceKey(data: VaultData, record: KeyRecord): VaultData {
		const keys = data.keys.some((entry) => entry.id === record.id)
			? data.keys.map((entry) => (entry.id === record.id ? record : entry))
			: [...data.keys, record];
		return this.touch({ ...data, keys });
	}

	/**
	 * Returns an empty, schema-valid vault payload.
	 *
	 * @returns A fresh vault payload.
	 */
	emptyVault(): VaultData {
		const now = new Date().toISOString();
		return VaultDataSchema.parse({
			version: 1,
			keys: [],
			mcpServers: [],
			createdAt: now,
			updatedAt: now,
		});
	}

	/**
	 * Resolves the conventional environment variable name for a provider, e.g.
	 * `openai` → `OPENAI_API_KEY`. Unknown providers get a stable
	 * `KATANAKIT_KEY_<PROVIDER>` name so generated configs stay predictable.
	 *
	 * @param provider - The provider slug.
	 * @returns The environment variable name.
	 */
	providerEnvName(provider: string): string {
		return (
			PROVIDER_ENV_NAMES[provider] ??
			`KATANAKIT_KEY_${provider.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`
		);
	}

	/** Touches `updatedAt` on a payload after a mutation. */
	private touch(data: VaultData): VaultData {
		return { ...data, updatedAt: new Date().toISOString() };
	}
}

export function onCreateKeyRecord(input: KeyRecordInput): SafeResult<KeyRecord> {
	return KeyVaultService.getInstance().createKeyRecord(input);
}

export function onRotateKeySecret(record: KeyRecord, secret: string): SafeResult<KeyRecord> {
	return KeyVaultService.getInstance().rotateKeySecret(record, secret);
}

export function onRevokeKey(record: KeyRecord): KeyRecord {
	return KeyVaultService.getInstance().revokeKey(record);
}

export function onMaskSecret(secret: string): string {
	return KeyVaultService.getInstance().maskSecret(secret);
}

export function onFindKey(data: VaultData, id: string): KeyRecord | undefined {
	return KeyVaultService.getInstance().findKey(data, id);
}

export function onListKeys(
	data: VaultData,
	options: { includeRevoked?: boolean } = {},
): KeyRecord[] {
	return KeyVaultService.getInstance().listKeys(data, options);
}

export function onAddKey(data: VaultData, record: KeyRecord): VaultData {
	return KeyVaultService.getInstance().addKey(data, record);
}

export function onReplaceKey(data: VaultData, record: KeyRecord): VaultData {
	return KeyVaultService.getInstance().replaceKey(data, record);
}

export function onEmptyVault(): VaultData {
	return KeyVaultService.getInstance().emptyVault();
}

export function onProviderEnvName(provider: string): string {
	return KeyVaultService.getInstance().providerEnvName(provider);
}
