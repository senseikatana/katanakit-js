import type { z } from "zod";

import { AccessService } from "@/core/services/access.service.js";
import { onAttempt } from "@/core/services/result.service.js";
import { onSplitConfig } from "@/core/services/utils.service.js";
import { onValidate } from "@/core/services/validation.service.js";
import {
	WordPressConfigSchema,
	WpBatchOperationSchema,
	WpBatchResultSchema,
	WpCapabilitySchema,
	WpCategoryCreateSchema,
	WpCategoryListSchema,
	WpCategoryResponseSchema,
	WpCategoryUpdateSchema,
	WpCommentCreateSchema,
	WpCommentListSchema,
	WpCommentResponseSchema,
	WpCommentUpdateSchema,
	WpMediaListSchema,
	WpMediaMetaSchema,
	WpMediaResponseSchema,
	WpMediaUpdateSchema,
	WpPageCreateSchema,
	WpPageListSchema,
	WpPageResponseSchema,
	WpPageUpdateSchema,
	WpPostCreateSchema,
	WpPostListSchema,
	WpPostResponseSchema,
	WpPostUpdateSchema,
	WpRoleDefinitionSchema,
	WpRoleRegistrySchema,
	WpTagCreateSchema,
	WpTagListSchema,
	WpTagResponseSchema,
	WpTagUpdateSchema,
	WpUserCreateSchema,
	WpUserListSchema,
	WpUserResponseSchema,
	WpUserUpdateSchema,
} from "@/schemas/wordpress.schema.js";
import type {
	AccessRole,
	AccessSubject,
	ConfigFacade,
	FetchResult,
	WordPressConfig,
	WpBatchOperation,
	WpBatchResult,
	WpCategory,
	WpCategoryCreate,
	WpCategoryUpdate,
	WpComment,
	WpCommentCreate,
	WpCommentUpdate,
	WpMedia,
	WpMediaMeta,
	WpMediaUpdate,
	WpPage,
	WpPageCreate,
	WpPageUpdate,
	WpPost,
	WpPostCreate,
	WpPostUpdate,
	WpQueryParams,
	WpRoleAudit,
	WpRoleDefinition,
	WpTag,
	WpTagCreate,
	WpTagUpdate,
	WpUser,
	WpUserCreate,
	WpUserUpdate,
} from "@/types/index.js";

/** Default WordPress REST API namespace. */
const WP_API_NAMESPACE = "wp/v2";

/**
 * Context that unlocks `roles`, `capabilities` and `extra_capabilities` on the
 * users endpoint. Anything below reads those fields, so they all ask for it
 * explicitly instead of relying on the endpoint's default.
 */
const WP_USER_EDIT_FIELDS = "id,slug,name,roles,capabilities,extra_capabilities";

/**
 * HTTP status for a request WordPress accepted but did not honour — today only
 * one case: assigning a role the site does not know, which WordPress drops
 * without an error instead of rejecting.
 */
const WP_ROLE_NOT_APPLIED = 422;

/**
 * Converts query params to URL search params.
 * Handles _fields (string), _embed (boolean or string), and arrays.
 * @internal
 */
function buildQueryParams(options?: WpQueryParams): string {
	if (!options) return "";

	const params = new URLSearchParams();

	for (const [key, value] of Object.entries(options)) {
		if (value === undefined || value === null) continue;

		if (key === "_embed") {
			// _embed can be: true (embed all), false (skip), or "author,wp:featuredmedia" (specific)
			if (value === true) {
				params.set("_embed", "");
			} else if (value === false) {
				continue;
			} else if (typeof value === "string" && value) {
				params.set("_embed", value);
			}
			continue;
		}

		if (key === "_fields") {
			// _fields is always a string: "id,title,link"
			if (typeof value === "string" && value) {
				params.set("_fields", value);
			}
			continue;
		}

		if (Array.isArray(value)) {
			params.set(key, value.join(","));
		} else {
			params.set(key, String(value));
		}
	}

	const qs = params.toString();
	return qs ? `?${qs}` : "";
}

/**
 * Maps a failed input validation into a 400 Safe Result without fetching.
 * @internal
 */
function invalidInput(parsed: FetchResult<unknown>): FetchResult<never> {
	if (parsed.ok) {
		return {
			data: null as never,
			error: { message: "Validation Error: invalid input", status: 400 },
			url: "",
			status: 400,
			ok: false,
		};
	}
	return {
		data: null as never,
		error: {
			message: parsed.error.message,
			status: 400,
			details: parsed.error.details,
		},
		url: "",
		status: 400,
		ok: false,
	};
}

/** Builds a throwable error carrying `status`/`details` for `onAttempt`. */
function apiError(message: string, status: number, details?: unknown): Error {
	return Object.assign(new Error(message), { status, details });
}

/**
 * WordPressService - Singleton para el cliente del WordPress REST API.
 *
 * Aplica el patrón Singleton: una única instancia mantiene la configuración
 * (URL base, auth, namespace) y centraliza todas las operaciones CRUD contra
 * la REST API de WordPress, devolviendo siempre Safe Results.
 *
 * @example
 * ```ts
 * const wp = WordPressService.getInstance();
 * wp.onInit({ baseUrl: "https://mysite.com", auth: { type: "jwt", token: "..." } });
 * const result = await wp.onGetPosts({ per_page: 5 });
 * ```
 */
export class WordPressService {
	private static instance: WordPressService;

	/** Registered WordPress configuration. */
	private config: WordPressConfig | null = null;

	/**
	 * Declared roles, keyed by slug.
	 *
	 * This is the PHP-free substitute for `add_role()`: the REST API cannot
	 * create a role, so the model is declared here and audited against the
	 * live site with {@link WordPressService.onAuditRole}.
	 */
	private roles: Map<string, WpRoleDefinition> = new Map();

	/** Constructor privado - enforce singleton. */
	private constructor() {}

	/**
	 * Obtiene la instancia única del WordPressService (Singleton).
	 *
	 * @returns La instancia única de {@link WordPressService}.
	 */
	static getInstance(): WordPressService {
		if (!WordPressService.instance) {
			WordPressService.instance = new WordPressService();
		}
		return WordPressService.instance;
	}

	/**
	 * Retrieves the registered WordPress config or throws.
	 * @internal
	 */
	private onGetConfig(): WordPressConfig {
		if (!this.config) {
			throw new Error("[WordPress] Not configured. Call defineWordPressConfig() first.");
		}
		return this.config;
	}

	/**
	 * Builds the base API URL from config.
	 * @internal
	 */
	private onGetApiBase(): string {
		const { baseUrl, apiNamespace } = this.onGetConfig();
		const ns = apiNamespace ?? WP_API_NAMESPACE;
		const cleanBase = baseUrl.replace(/\/+$/, "");
		return `${cleanBase}/wp-json/${ns}`;
	}

	/**
	 * Builds authentication headers from config.
	 * @internal
	 */
	private onGetAuthHeaders(): Record<string, string> {
		const { auth } = this.onGetConfig();
		if (!auth) return {};

		switch (auth.type) {
			case "application-passwords":
			case "basic": {
				const credentials = btoa(`${auth.username}:${auth.password}`);
				return { Authorization: `Basic ${credentials}` };
			}
			case "jwt":
				return { Authorization: `Bearer ${auth.token}` };
			case "nonce":
				return { "X-WP-Nonce": auth.nonce, Cookie: auth.cookie };
			default:
				return {};
		}
	}

	/**
	 * Internal helper to make requests to the WordPress REST API.
	 * @internal
	 */
	private async onRequest<T>(
		endpoint: string,
		options: RequestInit = {},
		schema?: z.ZodType<unknown>,
	): Promise<FetchResult<T>> {
		let url = "";

		const attempt = await onAttempt(async () => {
			url = `${this.onGetApiBase()}${endpoint}`;
			const response = await fetch(url, {
				...options,
				headers: {
					"Content-Type": "application/json",
					...this.onGetAuthHeaders(),
					...options.headers,
				},
			});

			if (!response.ok) {
				const errorBody = await response.text().catch(() => null);
				throw apiError(`WordPress API Error: ${response.statusText}`, response.status, errorBody);
			}

			if (response.status === 204) {
				return { data: null as T, status: 204 };
			}

			const raw = (await response.json()) as unknown;
			if (schema) {
				const parsed = onValidate(schema, raw);
				if (!parsed.ok) {
					throw apiError(
						"WordPress Validation Error: " + parsed.error.message,
						502,
						parsed.error.details,
					);
				}
				// WP may return partials via `_fields`, so the schema guarantees present fields are well-typed.
				return { data: parsed.data as T, status: response.status };
			}
			return { data: raw as T, status: response.status };
		});

		if (!attempt.ok) {
			const { message, status, details } = attempt.error;
			return {
				data: null,
				error: {
					message: status === 0 ? `Network Error: ${message}` : message,
					status,
					details,
				},
				url,
				status,
				ok: false,
			};
		}
		return { data: attempt.data.data, error: null, url, status: attempt.data.status, ok: true };
	}

	/**
	 * Internal helper for multipart file uploads.
	 * @internal
	 */
	private async onUpload<T>(
		endpoint: string,
		file: File | Blob | Buffer,
		meta?: Record<string, unknown>,
		schema?: z.ZodType<unknown>,
	): Promise<FetchResult<T>> {
		let url = "";

		const attempt = await onAttempt(async () => {
			url = `${this.onGetApiBase()}${endpoint}`;
			const formData = new FormData();

			// Add the file
			if (typeof Buffer !== "undefined" && file instanceof Buffer) {
				const blob = new Blob([new Uint8Array(file)]);
				formData.append("file", blob, "upload");
			} else {
				formData.append("file", file as Blob, (file as File).name ?? "upload");
			}

			// Add metadata
			if (meta) {
				for (const [key, value] of Object.entries(meta)) {
					if (value !== undefined && value !== null) {
						formData.append(key, String(value));
					}
				}
			}

			const response = await fetch(url, {
				method: "POST",
				headers: {
					...this.onGetAuthHeaders(),
					// Don't set Content-Type — browser sets multipart boundary
				},
				body: formData,
			});

			if (!response.ok) {
				const errorBody = await response.text().catch(() => null);
				throw apiError(`WordPress Upload Error: ${response.statusText}`, response.status, errorBody);
			}

			const raw = (await response.json()) as unknown;
			if (schema) {
				const parsed = onValidate(schema, raw);
				if (!parsed.ok) {
					throw apiError(
						"WordPress Validation Error: " + parsed.error.message,
						502,
						parsed.error.details,
					);
				}
				return { data: parsed.data as T, status: response.status };
			}
			return { data: raw as T, status: response.status };
		});

		if (!attempt.ok) {
			const { message, status, details } = attempt.error;
			return {
				data: null,
				error: { message: status === 0 ? `Upload Error: ${message}` : message, status, details },
				url,
				status,
				ok: false,
			};
		}
		return { data: attempt.data.data, error: null, url, status: attempt.data.status, ok: true };
	}

	/**
	 * Registers the WordPress REST API configuration.
	 *
	 * Supports multiple auth methods: Application Passwords, JWT tokens,
	 * Basic Auth, and nonce-based auth for themes.
	 *
	 * @param cfg - Site URL, authentication method, and optional API namespace.
	 * @throws {Error} If the config fails Zod validation.
	 *
	 * @example
	 * ```ts
	 * WordPressService.getInstance().onInit({
	 *   baseUrl: "https://mysite.com",
	 *   auth: { type: "application-passwords", username: "admin", password: "xxxx xxxx xxxx" },
	 * });
	 * ```
	 */
	onInit(cfg: WordPressConfig): void {
		const parsed = onValidate(WordPressConfigSchema, cfg);
		if (!parsed.ok) {
			throw new Error("[WordPress] Invalid config: " + parsed.error.message);
		}
		this.config = { ...parsed.data };
	}

	/* ---------------------------------------------------------------------- */
	/* Posts                                                                    */
	/* ---------------------------------------------------------------------- */

	/** Retrieves a list of WordPress posts with optional filtering and pagination. */
	async onGetPosts(options?: WpQueryParams): Promise<FetchResult<WpPost[]>> {
		return this.onRequest<WpPost[]>(`/posts${buildQueryParams(options)}`, {}, WpPostListSchema);
	}

	/** Retrieves a single WordPress post by ID. */
	async onGetPost(id: number, options?: WpQueryParams): Promise<FetchResult<WpPost>> {
		return this.onRequest<WpPost>(
			`/posts/${id}${buildQueryParams(options)}`,
			{},
			WpPostResponseSchema,
		);
	}

	/** Creates a new WordPress post. */
	async onCreatePost(data: WpPostCreate): Promise<FetchResult<WpPost>> {
		const parsed = onValidate(WpPostCreateSchema, data);
		if (!parsed.ok) return invalidInput(parsed);
		return this.onRequest<WpPost>(
			"/posts",
			{ method: "POST", body: JSON.stringify(data) },
			WpPostResponseSchema,
		);
	}

	/** Updates an existing WordPress post. */
	async onUpdatePost(id: number, data: WpPostUpdate): Promise<FetchResult<WpPost>> {
		const parsed = onValidate(WpPostUpdateSchema, data);
		if (!parsed.ok) return invalidInput(parsed);
		return this.onRequest<WpPost>(
			`/posts/${id}`,
			{ method: "POST", body: JSON.stringify(data) },
			WpPostResponseSchema,
		);
	}

	/** Deletes a WordPress post (trash by default, permanent with `force`). */
	async onDeletePost(id: number, force = false): Promise<FetchResult<WpPost>> {
		return this.onRequest<WpPost>(
			`/posts/${id}?force=${force}`,
			{ method: "DELETE" },
			WpPostResponseSchema,
		);
	}

	/* ---------------------------------------------------------------------- */
	/* Pages                                                                    */
	/* ---------------------------------------------------------------------- */

	/** Retrieves a list of WordPress pages. */
	async onGetPages(options?: WpQueryParams): Promise<FetchResult<WpPage[]>> {
		return this.onRequest<WpPage[]>(`/pages${buildQueryParams(options)}`, {}, WpPageListSchema);
	}

	/** Retrieves a single WordPress page by ID. */
	async onGetPage(id: number, options?: WpQueryParams): Promise<FetchResult<WpPage>> {
		return this.onRequest<WpPage>(
			`/pages/${id}${buildQueryParams(options)}`,
			{},
			WpPageResponseSchema,
		);
	}

	/** Creates a new WordPress page. */
	async onCreatePage(data: WpPageCreate): Promise<FetchResult<WpPage>> {
		const parsed = onValidate(WpPageCreateSchema, data);
		if (!parsed.ok) return invalidInput(parsed);
		return this.onRequest<WpPage>(
			"/pages",
			{ method: "POST", body: JSON.stringify(data) },
			WpPageResponseSchema,
		);
	}

	/** Updates an existing WordPress page. */
	async onUpdatePage(id: number, data: WpPageUpdate): Promise<FetchResult<WpPage>> {
		const parsed = onValidate(WpPageUpdateSchema, data);
		if (!parsed.ok) return invalidInput(parsed);
		return this.onRequest<WpPage>(
			`/pages/${id}`,
			{ method: "POST", body: JSON.stringify(data) },
			WpPageResponseSchema,
		);
	}

	/** Deletes a WordPress page (trash by default, permanent with `force`). */
	async onDeletePage(id: number, force = false): Promise<FetchResult<WpPage>> {
		return this.onRequest<WpPage>(
			`/pages/${id}?force=${force}`,
			{ method: "DELETE" },
			WpPageResponseSchema,
		);
	}

	/* ---------------------------------------------------------------------- */
	/* Media                                                                    */
	/* ---------------------------------------------------------------------- */

	/** Retrieves a list of WordPress media items. */
	async onGetMedia(options?: WpQueryParams): Promise<FetchResult<WpMedia[]>> {
		return this.onRequest<WpMedia[]>(`/media${buildQueryParams(options)}`, {}, WpMediaListSchema);
	}

	/** Retrieves a single WordPress media item by ID. */
	async onGetMediaItem(id: number): Promise<FetchResult<WpMedia>> {
		return this.onRequest<WpMedia>(`/media/${id}`, {}, WpMediaResponseSchema);
	}

	/** Uploads a file to the WordPress media library. */
	async onUploadMedia(
		file: File | Blob | Buffer,
		meta?: WpMediaMeta,
	): Promise<FetchResult<WpMedia>> {
		if (meta !== undefined) {
			const parsed = onValidate(WpMediaMetaSchema, meta);
			if (!parsed.ok) return invalidInput(parsed);
		}
		return this.onUpload<WpMedia>(
			"/media",
			file,
			meta as Record<string, unknown>,
			WpMediaResponseSchema,
		);
	}

	/** Updates metadata of a WordPress media item. */
	async onUpdateMedia(id: number, data: WpMediaUpdate): Promise<FetchResult<WpMedia>> {
		const parsed = onValidate(WpMediaUpdateSchema, data);
		if (!parsed.ok) return invalidInput(parsed);
		return this.onRequest<WpMedia>(
			`/media/${id}`,
			{ method: "POST", body: JSON.stringify(data) },
			WpMediaResponseSchema,
		);
	}

	/** Deletes a WordPress media item. */
	async onDeleteMedia(id: number, force = false): Promise<FetchResult<WpMedia>> {
		return this.onRequest<WpMedia>(
			`/media/${id}?force=${force}`,
			{ method: "DELETE" },
			WpMediaResponseSchema,
		);
	}

	/* ---------------------------------------------------------------------- */
	/* Categories                                                               */
	/* ---------------------------------------------------------------------- */

	/** Retrieves a list of WordPress categories. */
	async onGetCategories(options?: WpQueryParams): Promise<FetchResult<WpCategory[]>> {
		return this.onRequest<WpCategory[]>(
			`/categories${buildQueryParams(options)}`,
			{},
			WpCategoryListSchema,
		);
	}

	/** Retrieves a single WordPress category by ID. */
	async onGetCategory(id: number): Promise<FetchResult<WpCategory>> {
		return this.onRequest<WpCategory>(`/categories/${id}`, {}, WpCategoryResponseSchema);
	}

	/** Creates a new WordPress category. */
	async onCreateCategory(data: WpCategoryCreate): Promise<FetchResult<WpCategory>> {
		const parsed = onValidate(WpCategoryCreateSchema, data);
		if (!parsed.ok) return invalidInput(parsed);
		return this.onRequest<WpCategory>(
			"/categories",
			{ method: "POST", body: JSON.stringify(data) },
			WpCategoryResponseSchema,
		);
	}

	/** Updates an existing WordPress category. */
	async onUpdateCategory(id: number, data: WpCategoryUpdate): Promise<FetchResult<WpCategory>> {
		const parsed = onValidate(WpCategoryUpdateSchema, data);
		if (!parsed.ok) return invalidInput(parsed);
		return this.onRequest<WpCategory>(
			`/categories/${id}`,
			{ method: "POST", body: JSON.stringify(data) },
			WpCategoryResponseSchema,
		);
	}

	/** Deletes a WordPress category. */
	async onDeleteCategory(id: number, force = false): Promise<FetchResult<WpCategory>> {
		return this.onRequest<WpCategory>(
			`/categories/${id}?force=${force}`,
			{ method: "DELETE" },
			WpCategoryResponseSchema,
		);
	}

	/* ---------------------------------------------------------------------- */
	/* Tags                                                                     */
	/* ---------------------------------------------------------------------- */

	/** Retrieves a list of WordPress tags. */
	async onGetTags(options?: WpQueryParams): Promise<FetchResult<WpTag[]>> {
		return this.onRequest<WpTag[]>(`/tags${buildQueryParams(options)}`, {}, WpTagListSchema);
	}

	/** Retrieves a single WordPress tag by ID. */
	async onGetTag(id: number): Promise<FetchResult<WpTag>> {
		return this.onRequest<WpTag>(`/tags/${id}`, {}, WpTagResponseSchema);
	}

	/** Creates a new WordPress tag. */
	async onCreateTag(data: WpTagCreate): Promise<FetchResult<WpTag>> {
		const parsed = onValidate(WpTagCreateSchema, data);
		if (!parsed.ok) return invalidInput(parsed);
		return this.onRequest<WpTag>(
			"/tags",
			{ method: "POST", body: JSON.stringify(data) },
			WpTagResponseSchema,
		);
	}

	/** Updates an existing WordPress tag. */
	async onUpdateTag(id: number, data: WpTagUpdate): Promise<FetchResult<WpTag>> {
		const parsed = onValidate(WpTagUpdateSchema, data);
		if (!parsed.ok) return invalidInput(parsed);
		return this.onRequest<WpTag>(
			`/tags/${id}`,
			{ method: "POST", body: JSON.stringify(data) },
			WpTagResponseSchema,
		);
	}

	/** Deletes a WordPress tag. */
	async onDeleteTag(id: number, force = false): Promise<FetchResult<WpTag>> {
		return this.onRequest<WpTag>(
			`/tags/${id}?force=${force}`,
			{ method: "DELETE" },
			WpTagResponseSchema,
		);
	}

	/* ---------------------------------------------------------------------- */
	/* Comments                                                                 */
	/* ---------------------------------------------------------------------- */

	/** Retrieves a list of WordPress comments. */
	async onGetComments(options?: WpQueryParams): Promise<FetchResult<WpComment[]>> {
		return this.onRequest<WpComment[]>(
			`/comments${buildQueryParams(options)}`,
			{},
			WpCommentListSchema,
		);
	}

	/** Retrieves a single WordPress comment by ID. */
	async onGetComment(id: number): Promise<FetchResult<WpComment>> {
		return this.onRequest<WpComment>(`/comments/${id}`, {}, WpCommentResponseSchema);
	}

	/** Creates a new WordPress comment. */
	async onCreateComment(data: WpCommentCreate): Promise<FetchResult<WpComment>> {
		const parsed = onValidate(WpCommentCreateSchema, data);
		if (!parsed.ok) return invalidInput(parsed);
		return this.onRequest<WpComment>(
			"/comments",
			{ method: "POST", body: JSON.stringify(data) },
			WpCommentResponseSchema,
		);
	}

	/** Updates an existing WordPress comment. */
	async onUpdateComment(id: number, data: WpCommentUpdate): Promise<FetchResult<WpComment>> {
		const parsed = onValidate(WpCommentUpdateSchema, data);
		if (!parsed.ok) return invalidInput(parsed);
		return this.onRequest<WpComment>(
			`/comments/${id}`,
			{ method: "POST", body: JSON.stringify(data) },
			WpCommentResponseSchema,
		);
	}

	/** Deletes a WordPress comment. */
	async onDeleteComment(id: number, force = false): Promise<FetchResult<WpComment>> {
		return this.onRequest<WpComment>(
			`/comments/${id}?force=${force}`,
			{ method: "DELETE" },
			WpCommentResponseSchema,
		);
	}

	/* ---------------------------------------------------------------------- */
	/* Users                                                                    */
	/* ---------------------------------------------------------------------- */

	/** Retrieves a list of WordPress users. */
	async onGetUsers(options?: WpQueryParams): Promise<FetchResult<WpUser[]>> {
		return this.onRequest<WpUser[]>(`/users${buildQueryParams(options)}`, {}, WpUserListSchema);
	}

	/** Retrieves a single WordPress user by ID. */
	async onGetUser(id: number): Promise<FetchResult<WpUser>> {
		return this.onRequest<WpUser>(`/users/${id}`, {}, WpUserResponseSchema);
	}

	/** Retrieves the currently authenticated WordPress user. */
	async onGetCurrentUser(): Promise<FetchResult<WpUser>> {
		return this.onRequest<WpUser>("/users/me", {}, WpUserResponseSchema);
	}

	/** Creates a new WordPress user. */
	async onCreateUser(data: WpUserCreate): Promise<FetchResult<WpUser>> {
		const parsed = onValidate(WpUserCreateSchema, data);
		if (!parsed.ok) return invalidInput(parsed);
		return this.onRequest<WpUser>(
			"/users",
			{ method: "POST", body: JSON.stringify(data) },
			WpUserResponseSchema,
		);
	}

	/** Updates an existing WordPress user. */
	async onUpdateUser(id: number, data: WpUserUpdate): Promise<FetchResult<WpUser>> {
		const parsed = onValidate(WpUserUpdateSchema, data);
		if (!parsed.ok) return invalidInput(parsed);
		return this.onRequest<WpUser>(
			`/users/${id}`,
			{ method: "POST", body: JSON.stringify(data) },
			WpUserResponseSchema,
		);
	}

	/** Deletes a WordPress user, optionally reassigning their content. */
	async onDeleteUser(id: number, reassign?: number): Promise<FetchResult<WpUser>> {
		const qs = reassign ? `?reassign=${reassign}` : "";
		return this.onRequest<WpUser>(`/users/${id}${qs}`, { method: "DELETE" }, WpUserResponseSchema);
	}

	/* ---------------------------------------------------------------------- */
	/* Roles & Capabilities                                                    */
	/* ---------------------------------------------------------------------- */

	/**
	 * Declares a set of roles, replacing any previous declaration for the same
	 * slugs.
	 *
	 * All definitions are validated before any is stored: a registry left half
	 * registered after a typo is worse than one that failed loudly.
	 *
	 * @param definitions - Role declarations to register.
	 * @throws {Error} If any definition is invalid.
	 *
	 * @example
	 * ```ts
	 * onWpDefineRoles([
	 *   {
	 *     slug: "store_customer",
	 *     label: "Store Customer",
	 *     rank: 5,
	 *     capabilities: ["orders:read:own", "orders:update:own"],
	 *     wpCapabilities: ["read", "read_order", "edit_order"],
	 *   },
	 * ]);
	 * ```
	 */
	onDefineRoles(definitions: WpRoleDefinition[]): void {
		const parsed = onValidate(WpRoleRegistrySchema, definitions);
		if (!parsed.ok) {
			throw new Error("[WordPress] Invalid role definitions: " + parsed.error.message);
		}
		const entries = parsed.data.map((definition) => this.onFreezeRole(definition));
		for (const entry of entries) {
			this.roles.set(entry.slug, entry);
		}
	}

	/** Declares or replaces a single role. */
	onRegisterRole(definition: WpRoleDefinition): void {
		const parsed = onValidate(WpRoleDefinitionSchema, definition);
		if (!parsed.ok) {
			throw new Error("[WordPress] Invalid role definition: " + parsed.error.message);
		}
		this.roles.set(parsed.data.slug, this.onFreezeRole(parsed.data));
	}

	/** Lists every declared role, ordered from most to least privileged. */
	onRoles(): WpRoleDefinition[] {
		return [...this.roles.values()]
			.sort((a, b) => a.rank - b.rank)
			.map((definition) => this.onCopyRole(definition));
	}

	/** Returns a declared role, or `undefined` when the slug was never declared. */
	onGetRole(slug: AccessRole): WpRoleDefinition | undefined {
		const found = this.roles.get(slug);
		return found ? this.onCopyRole(found) : undefined;
	}

	/** Clears the declared roles. Does not touch the access-service registry. */
	onResetRoles(): void {
		this.roles.clear();
	}

	/**
	 * Publishes every declared role to the access service, so `onCan()` and the
	 * framework guards understand WordPress role slugs.
	 *
	 * Declaring a role is not enough: until it is synced, `onCan()` throws on
	 * the unknown slug. Call this once at boot, right after the declarations.
	 *
	 * @example
	 * ```ts
	 * defineWordPressConfig({ baseUrl: "https://mysite.com" });
	 * onWpDefineRoles([/* … *\/]);
	 * onWpSyncRoles();
	 * ```
	 */
	onSyncRoles(): void {
		const access = AccessService.getInstance();
		for (const definition of this.roles.values()) {
			access.registerRole({
				slug: definition.slug,
				label: definition.label,
				rank: definition.rank,
				capabilities: [...definition.capabilities],
			});
		}
	}

	/**
	 * Turns a WordPress user into an access subject.
	 *
	 * Mirrors the roles verbatim instead of filtering unknown ones: a subject
	 * quietly stripped of its roles fails closed and looks like a missing
	 * grant. Pair it with {@link WordPressService.onSyncRoles}.
	 *
	 * @example
	 * ```ts
	 * const me = await onWpGetCurrentUser();
	 * if (me.ok) onCan(onWpAsSubject(me.data), "orders:read:own");
	 * ```
	 */
	onAsSubject(user: WpUser): AccessSubject {
		return { id: user.id, roles: [...user.roles] as AccessRole[] };
	}

	/**
	 * Adds a role to a user and confirms WordPress applied it.
	 *
	 * WordPress silently drops a role slug it does not know — the response is a
	 * `200` with the user unchanged — so a plain update would report success for
	 * a grant that never happened. This verifies the returned `roles` and
	 * fails with `422` when the role is missing, which means the site has no
	 * such role and it must be created by a plugin, an mu-plugin or `wp-cli`.
	 */
	async onAssignRole(userId: number, role: string): Promise<FetchResult<WpUser>> {
		return this.onApplyRole(userId, role, true);
	}

	/**
	 * Removes a role from a user.
	 *
	 * Idempotent by design: removing a role the user does not hold is already
	 * the requested state, so it succeeds instead of raising. Unlike assignment,
	 * nothing here can be silently ignored by WordPress.
	 */
	async onUnassignRole(userId: number, role: string): Promise<FetchResult<WpUser>> {
		return this.onApplyRole(userId, role, false);
	}

	/**
	 * Lists the users holding a role.
	 *
	 * Requests `context=edit` because `roles` is not part of the default
	 * `context=view` payload.
	 */
	async onGetUsersByRole(role: string, options?: WpQueryParams): Promise<FetchResult<WpUser[]>> {
		return this.onRequest<WpUser[]>(
			`/users${buildQueryParams({
				...options,
				roles: role,
				context: "edit",
				_fields: options?._fields ?? WP_USER_EDIT_FIELDS,
			})}`,
			{},
			WpUserListSchema,
		);
	}

	/**
	 * Compares a declared role against what the live site reports.
	 *
	 * `granted` is the intersection across holders: a capability only one
	 * holder has is not a capability the role grants. With no holders there is
	 * nothing to compare against, so the status is `unverifiable` — never
	 * `verified`.
	 *
	 * @param slug - Role slug to audit.
	 * @param maxHolders - Cap on the holders inspected (default `100`).
	 */
	async onAuditRole(slug: string, maxHolders = 100): Promise<FetchResult<WpRoleAudit>> {
		const declared = this.roles.get(slug);
		const declaredWp = declared?.wpCapabilities ?? [];
		const holders: WpUser[] = [];
		let page = 1;

		// Roles and capabilities only appear with `context=edit`; without it the
		// audit would compare an empty map and report every capability missing.
		while (holders.length < maxHolders) {
			const perPage = Math.min(100, maxHolders - holders.length);
			const batch = await this.onGetUsersByRole(slug, { page, per_page: perPage });
			if (!batch.ok) return batch;
			holders.push(...batch.data);
			if (batch.data.length < perPage) break;
			page++;
		}

		const common = holders.length > 0 ? this.onCommonCapabilities(holders) : new Set<string>();
		const granted = declaredWp.filter((capability) => common.has(capability));
		const declaredSet = new Set(declaredWp);

		return {
			data: {
				slug: declared?.slug ?? (slug as AccessRole),
				status:
					holders.length === 0
						? "unverifiable"
						: granted.length === declaredWp.length
							? "verified"
							: "partial",
				holders: holders.length,
				declared: [...declaredWp],
				granted,
				missing: declaredWp.filter((capability) => !common.has(capability)),
				undeclared: [...common].filter((capability) => !declaredSet.has(capability)).sort(),
			},
			error: null,
			url: "",
			status: 200,
			ok: true,
		};
	}

	/**
	 * Capability names every holder has, role caps and per-user extras alike.
	 * @internal
	 */
	private onCommonCapabilities(holders: WpUser[]): Set<string> {
		let common: Set<string> | null = null;
		for (const holder of holders) {
			// `extra_capabilities` are per-user overrides, so they win over the
			// role caps in `capabilities` — including a deliberate `false`.
			const effective = { ...holder.capabilities, ...holder.extra_capabilities };
			const own = new Set(
				Object.keys(effective).filter((capability) => effective[capability] === true),
			);
			const previous: Set<string> = common ?? own;
			common = new Set([...previous].filter((capability) => own.has(capability)));
		}
		return common ?? new Set<string>();
	}

	/**
	 * Rewrites a user's role list with or without `role`.
	 * @internal
	 */
	private async onApplyRole(
		userId: number,
		role: string,
		add: boolean,
	): Promise<FetchResult<WpUser>> {
		const parsedRole = onValidate(WpCapabilitySchema, role);
		if (!parsedRole.ok) return invalidInput(parsedRole);

		const current = await this.onRequest<WpUser>(
			`/users/${userId}?context=edit&_fields=${WP_USER_EDIT_FIELDS}`,
			{},
			WpUserResponseSchema,
		);
		if (!current.ok) return current;

		const held = current.data.roles ?? [];
		const next = add
			? held.includes(role)
				? held
				: [...held, role]
			: held.filter((entry) => entry !== role);

		// Already in the requested state: no request needed, and no chance of
		// WordPress rewriting the rest of the profile.
		if (next.length === held.length) {
			return { ...current, data: current.data };
		}

		const updated = await this.onUpdateUser(userId, { roles: next });
		if (!updated.ok) return updated;

		// A `200` here does not mean the grant landed. WordPress drops slugs it
		// does not know, so the only proof is the roles on the response.
		const applied = add && !(updated.data.roles ?? []).includes(role);
		if (applied) {
			return {
				data: null as never,
				error: {
					message:
						`WordPress did not apply the role "${role}": the site has no such role. ` +
						"Create it in WordPress (plugin, mu-plugin or wp-cli role add) — the REST API cannot.",
					status: WP_ROLE_NOT_APPLIED,
					details: { requested: role, applied: updated.data.roles ?? [] },
				},
				url: updated.url,
				status: WP_ROLE_NOT_APPLIED,
				ok: false,
			};
		}

		return updated;
	}

	/** Freezes a validated definition so the registry cannot be mutated in place. */
	private onFreezeRole(definition: WpRoleDefinition): WpRoleDefinition {
		return Object.freeze({
			...definition,
			capabilities: [...definition.capabilities],
			wpCapabilities: [...definition.wpCapabilities],
		});
	}

	/** Copies a definition so callers never hold live registry state. */
	private onCopyRole(definition: WpRoleDefinition): WpRoleDefinition {
		return {
			...definition,
			capabilities: [...definition.capabilities],
			wpCapabilities: [...definition.wpCapabilities],
		};
	}

	/* ---------------------------------------------------------------------- */
	/* Custom Post Types                                                        */
	/* ---------------------------------------------------------------------- */

	/** Retrieves a list of custom post type entries. */
	async onGetCustomPosts(
		postType: string,
		options?: WpQueryParams,
	): Promise<FetchResult<unknown[]>> {
		return this.onRequest<unknown[]>(`/${postType}${buildQueryParams(options)}`);
	}

	/** Retrieves a single custom post type entry by ID. */
	async onGetCustomPost(
		postType: string,
		id: number,
		options?: WpQueryParams,
	): Promise<FetchResult<unknown>> {
		return this.onRequest<unknown>(`/${postType}/${id}${buildQueryParams(options)}`);
	}

	/** Creates a new custom post type entry. */
	async onCreateCustomPost(
		postType: string,
		data: Record<string, unknown>,
	): Promise<FetchResult<unknown>> {
		return this.onRequest<unknown>(`/${postType}`, {
			method: "POST",
			body: JSON.stringify(data),
		});
	}

	/** Updates a custom post type entry. */
	async onUpdateCustomPost(
		postType: string,
		id: number,
		data: Record<string, unknown>,
	): Promise<FetchResult<unknown>> {
		return this.onRequest<unknown>(`/${postType}/${id}`, {
			method: "POST",
			body: JSON.stringify(data),
		});
	}

	/** Deletes a custom post type entry. */
	async onDeleteCustomPost(
		postType: string,
		id: number,
		force = false,
	): Promise<FetchResult<unknown>> {
		return this.onRequest<unknown>(`/${postType}/${id}?force=${force}`, {
			method: "DELETE",
		});
	}

	/* ---------------------------------------------------------------------- */
	/* Batch Operations                                                         */
	/* ---------------------------------------------------------------------- */

	/** Executes multiple WordPress REST API requests in a single batch. */
	async onBatch(operations: WpBatchOperation[]): Promise<FetchResult<WpBatchResult>> {
		for (const operation of operations) {
			const parsed = onValidate(WpBatchOperationSchema, operation);
			if (!parsed.ok) return invalidInput(parsed);
		}
		return this.onRequest<WpBatchResult>(
			"/batch/v1",
			{ method: "POST", body: JSON.stringify({ requests: operations }) },
			WpBatchResultSchema,
		);
	}

	/* ---------------------------------------------------------------------- */
	/* Pagination Helpers                                                       */
	/* ---------------------------------------------------------------------- */

	/**
	 * Fetches ALL posts matching the criteria, automatically handling pagination.
	 *
	 * @param options - Query params for filtering. Do NOT pass `page` or `per_page`.
	 * @param maxItems - Cap on the total number of posts to fetch (default `1000`).
	 */
	async onListAllPosts(options?: WpQueryParams, maxItems = 1000): Promise<FetchResult<WpPost[]>> {
		const allPosts: WpPost[] = [];
		let page = 1;

		while (true) {
			const result = await this.onGetPosts({ ...options, page, per_page: 100 });
			if (!result.ok) return result;

			allPosts.push(...result.data);

			if (maxItems && allPosts.length >= maxItems) break;
			if (result.data.length < 100) break;
			page++;
		}

		return {
			data: allPosts.slice(0, maxItems),
			error: null,
			url: "",
			status: 200,
			ok: true,
		};
	}

	/** Searches ALL posts by keyword, automatically handling pagination. */
	async onSearchAllPosts(query: string, options?: WpQueryParams): Promise<FetchResult<WpPost[]>> {
		return this.onListAllPosts({ ...options, search: query });
	}

	/** Finds a single post by its URL slug. Returns `null` if not found. */
	async onFindPostBySlug(slug: string): Promise<FetchResult<WpPost | null>> {
		const result = await this.onGetPosts({ slug, per_page: 1 });
		if (!result.ok) return result;

		return {
			data: result.data[0] ?? null,
			error: null,
			url: result.url,
			status: result.status,
			ok: true,
		};
	}
}

/* -------------------------------------------------------------------------- */
/* Initialization                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Registers the WordPress configuration and returns your methods alongside it —
 * the config-file entry point. One call is the whole setup: no separate
 * `onInitWordPress(...)` step.
 *
 * Supports multiple auth methods: Application Passwords (recommended for
 * plugins), JWT tokens, Basic Auth, and nonce-based auth for themes.
 *
 * Declare methods with `function` (never arrows) so `this.config` resolves to
 * the registered config.
 *
 * @typeParam T - The literal passed in: WordPress config plus any methods.
 * @param input - Site URL, auth method and optional namespace, plus your methods.
 * @returns The registered config plus your methods (see {@link ConfigFacade}).
 * @throws {Error} If the config fails Zod validation.
 *
 * @example
 * ```ts
 * import { defineWordPressConfig } from "katanakit-js/adapters/wordpress";
 *
 * export default defineWordPressConfig({
 *   baseUrl: "https://mysite.com",
 *   auth: { type: "application-passwords", username: "admin", password: "xxxx xxxx xxxx" },
 *   getLatest: async function () {
 *     return onWpGetPosts({ per_page: 5 });
 *   },
 * });
 * ```
 */
export function defineWordPressConfig<T extends WordPressConfig>(
	input: T & ThisType<ConfigFacade<T>>,
): ConfigFacade<T> {
	const { config: cfg, methods } = onSplitConfig(input);
	// Zod strips the method entries, so the whole literal is safe to validate.
	WordPressService.getInstance().onInit(input as never);
	return { config: cfg, ...methods } as ConfigFacade<T>;
}

/* -------------------------------------------------------------------------- */
/* Wrappers (backward compatibility)                                          */
/* -------------------------------------------------------------------------- */

/**
 * Retrieves a list of WordPress posts with optional filtering and pagination.
 *
 * @param options - Query params: `per_page`, `page`, `search`, `categories`, etc.
 * @returns Array of posts.
 *
 * @example
 * ```ts
 * const result = await onWpGetPosts({ per_page: 5, status: "publish" });
 * ```
 */
export async function onWpGetPosts(options?: WpQueryParams): Promise<FetchResult<WpPost[]>> {
	return WordPressService.getInstance().onGetPosts(options);
}

/**
 * Retrieves a single WordPress post by ID.
 *
 * @param id - The post ID.
 * @param options - Optional query params (e.g. _embed for featured media).
 * @returns The post object.
 *
 * @example
 * ```ts
 * const result = await onWpGetPost(42, { _embed: true });
 * ```
 */
export async function onWpGetPost(
	id: number,
	options?: WpQueryParams,
): Promise<FetchResult<WpPost>> {
	return WordPressService.getInstance().onGetPost(id, options);
}

/**
 * Creates a new WordPress post.
 *
 * @param data - Post data: `title`, `content`, `status`, `categories`, etc.
 * @returns The created post.
 *
 * @example
 * ```ts
 * const result = await onWpCreatePost({ title: "My New Post", content: "<p>Hello</p>", status: "publish" });
 * ```
 */
export async function onWpCreatePost(data: WpPostCreate): Promise<FetchResult<WpPost>> {
	return WordPressService.getInstance().onCreatePost(data);
}

/**
 * Updates an existing WordPress post.
 *
 * @param id - The post ID to update.
 * @param data - Fields to update.
 * @returns The updated post.
 *
 * @example
 * ```ts
 * await onWpUpdatePost(42, { title: "Updated Title" });
 * ```
 */
export async function onWpUpdatePost(
	id: number,
	data: WpPostUpdate,
): Promise<FetchResult<WpPost>> {
	return WordPressService.getInstance().onUpdatePost(id, data);
}

/**
 * Deletes a WordPress post.
 *
 * @param id - The post ID to delete.
 * @param force - If true, permanently deletes. If false, moves to trash.
 * @returns The deleted post.
 *
 * @example
 * ```ts
 * await onWpDeletePost(42, true);
 * ```
 */
export async function onWpDeletePost(id: number, force = false): Promise<FetchResult<WpPost>> {
	return WordPressService.getInstance().onDeletePost(id, force);
}

/**
 * Retrieves a list of WordPress pages.
 *
 * @param options - Query params for filtering, sorting, and pagination.
 * @returns Array of pages.
 *
 * @example
 * ```ts
 * const result = await onWpGetPages({ per_page: 20 });
 * ```
 */
export async function onWpGetPages(options?: WpQueryParams): Promise<FetchResult<WpPage[]>> {
	return WordPressService.getInstance().onGetPages(options);
}

/**
 * Retrieves a single WordPress page by ID.
 *
 * @param id - The page ID.
 * @param options - Optional query params.
 * @returns The page object.
 *
 * @example
 * ```ts
 * const result = await onWpGetPage(10);
 * ```
 */
export async function onWpGetPage(
	id: number,
	options?: WpQueryParams,
): Promise<FetchResult<WpPage>> {
	return WordPressService.getInstance().onGetPage(id, options);
}

/**
 * Creates a new WordPress page.
 *
 * @param data - Page data (title, content, parent, etc.).
 * @returns The created page.
 *
 * @example
 * ```ts
 * await onWpCreatePage({ title: "About Us", content: "<p>Welcome</p>", status: "publish" });
 * ```
 */
export async function onWpCreatePage(data: WpPageCreate): Promise<FetchResult<WpPage>> {
	return WordPressService.getInstance().onCreatePage(data);
}

/**
 * Updates an existing WordPress page.
 *
 * @param id - The page ID to update.
 * @param data - Fields to update.
 * @returns The updated page.
 *
 * @example
 * ```ts
 * await onWpUpdatePage(10, { title: "Updated About" });
 * ```
 */
export async function onWpUpdatePage(
	id: number,
	data: WpPageUpdate,
): Promise<FetchResult<WpPage>> {
	return WordPressService.getInstance().onUpdatePage(id, data);
}

/**
 * Deletes a WordPress page.
 *
 * @param id - The page ID to delete.
 * @param force - If true, permanently deletes. If false, moves to trash.
 * @returns The deleted page.
 *
 * @example
 * ```ts
 * await onWpDeletePage(10);
 * ```
 */
export async function onWpDeletePage(id: number, force = false): Promise<FetchResult<WpPage>> {
	return WordPressService.getInstance().onDeletePage(id, force);
}

/**
 * Retrieves a list of WordPress media items.
 *
 * @param options - Query params for filtering and pagination.
 * @returns Array of media items.
 *
 * @example
 * ```ts
 * const result = await onWpGetMedia({ per_page: 20 });
 * ```
 */
export async function onWpGetMedia(options?: WpQueryParams): Promise<FetchResult<WpMedia[]>> {
	return WordPressService.getInstance().onGetMedia(options);
}

/**
 * Retrieves a single WordPress media item by ID.
 *
 * @param id - The media item ID.
 * @returns The media object.
 *
 * @example
 * ```ts
 * const result = await onWpGetMediaItem(42);
 * ```
 */
export async function onWpGetMediaItem(id: number): Promise<FetchResult<WpMedia>> {
	return WordPressService.getInstance().onGetMediaItem(id);
}

/**
 * Uploads a file to the WordPress media library.
 *
 * @param file - File (browser), Blob, or Buffer (Node.js) to upload.
 * @param meta - Optional metadata: `title`, `alt_text`, `caption`, etc.
 * @returns The created media item with `source_url`.
 *
 * @example
 * ```ts
 * const result = await onWpUploadMedia(file, { title: "My Image" });
 * ```
 */
export async function onWpUploadMedia(
	file: File | Blob | Buffer,
	meta?: WpMediaMeta,
): Promise<FetchResult<WpMedia>> {
	return WordPressService.getInstance().onUploadMedia(file, meta);
}

/**
 * Updates metadata of a WordPress media item.
 *
 * @param id - The media item ID.
 * @param data - Fields to update.
 * @returns The updated media item.
 *
 * @example
 * ```ts
 * await onWpUpdateMedia(42, { alt_text: "New alt text" });
 * ```
 */
export async function onWpUpdateMedia(
	id: number,
	data: WpMediaUpdate,
): Promise<FetchResult<WpMedia>> {
	return WordPressService.getInstance().onUpdateMedia(id, data);
}

/**
 * Deletes a WordPress media item.
 *
 * @param id - The media item ID.
 * @param force - If true, permanently deletes.
 * @returns The deleted media item.
 *
 * @example
 * ```ts
 * await onWpDeleteMedia(42, true);
 * ```
 */
export async function onWpDeleteMedia(id: number, force = false): Promise<FetchResult<WpMedia>> {
	return WordPressService.getInstance().onDeleteMedia(id, force);
}

/**
 * Retrieves a list of WordPress categories.
 *
 * @param options - Query params for filtering and pagination.
 * @returns Array of categories.
 *
 * @example
 * ```ts
 * const result = await onWpGetCategories({ per_page: 50 });
 * ```
 */
export async function onWpGetCategories(
	options?: WpQueryParams,
): Promise<FetchResult<WpCategory[]>> {
	return WordPressService.getInstance().onGetCategories(options);
}

/**
 * Retrieves a single WordPress category by ID.
 *
 * @param id - The category ID.
 * @returns The category object.
 *
 * @example
 * ```ts
 * const result = await onWpGetCategory(5);
 * ```
 */
export async function onWpGetCategory(id: number): Promise<FetchResult<WpCategory>> {
	return WordPressService.getInstance().onGetCategory(id);
}

/**
 * Creates a new WordPress category.
 *
 * @param data - Category data (name, slug, parent, etc.).
 * @returns The created category.
 *
 * @example
 * ```ts
 * await onWpCreateCategory({ name: "Technology", slug: "tech" });
 * ```
 */
export async function onWpCreateCategory(
	data: WpCategoryCreate,
): Promise<FetchResult<WpCategory>> {
	return WordPressService.getInstance().onCreateCategory(data);
}

/**
 * Updates an existing WordPress category.
 *
 * @param id - The category ID to update.
 * @param data - Fields to update.
 * @returns The updated category.
 *
 * @example
 * ```ts
 * await onWpUpdateCategory(5, { name: "Tech News" });
 * ```
 */
export async function onWpUpdateCategory(
	id: number,
	data: WpCategoryUpdate,
): Promise<FetchResult<WpCategory>> {
	return WordPressService.getInstance().onUpdateCategory(id, data);
}

/**
 * Deletes a WordPress category.
 *
 * @param id - The category ID to delete.
 * @param force - If true, permanently deletes.
 * @returns The deleted category.
 *
 * @example
 * ```ts
 * await onWpDeleteCategory(5);
 * ```
 */
export async function onWpDeleteCategory(
	id: number,
	force = false,
): Promise<FetchResult<WpCategory>> {
	return WordPressService.getInstance().onDeleteCategory(id, force);
}

/**
 * Retrieves a list of WordPress tags.
 *
 * @param options - Query params for filtering and pagination.
 * @returns Array of tags.
 *
 * @example
 * ```ts
 * const result = await onWpGetTags({ search: "javascript" });
 * ```
 */
export async function onWpGetTags(options?: WpQueryParams): Promise<FetchResult<WpTag[]>> {
	return WordPressService.getInstance().onGetTags(options);
}

/**
 * Retrieves a single WordPress tag by ID.
 *
 * @param id - The tag ID.
 * @returns The tag object.
 *
 * @example
 * ```ts
 * const result = await onWpGetTag(12);
 * ```
 */
export async function onWpGetTag(id: number): Promise<FetchResult<WpTag>> {
	return WordPressService.getInstance().onGetTag(id);
}

/**
 * Creates a new WordPress tag.
 *
 * @param data - Tag data (name, slug, etc.).
 * @returns The created tag.
 *
 * @example
 * ```ts
 * await onWpCreateTag({ name: "TypeScript", slug: "typescript" });
 * ```
 */
export async function onWpCreateTag(data: WpTagCreate): Promise<FetchResult<WpTag>> {
	return WordPressService.getInstance().onCreateTag(data);
}

/**
 * Updates an existing WordPress tag.
 *
 * @param id - The tag ID to update.
 * @param data - Fields to update.
 * @returns The updated tag.
 *
 * @example
 * ```ts
 * await onWpUpdateTag(12, { name: "TS" });
 * ```
 */
export async function onWpUpdateTag(id: number, data: WpTagUpdate): Promise<FetchResult<WpTag>> {
	return WordPressService.getInstance().onUpdateTag(id, data);
}

/**
 * Deletes a WordPress tag.
 *
 * @param id - The tag ID to delete.
 * @param force - If true, permanently deletes.
 * @returns The deleted tag.
 *
 * @example
 * ```ts
 * await onWpDeleteTag(12);
 * ```
 */
export async function onWpDeleteTag(id: number, force = false): Promise<FetchResult<WpTag>> {
	return WordPressService.getInstance().onDeleteTag(id, force);
}

/**
 * Retrieves a list of WordPress comments.
 *
 * @param options - Query params for filtering and pagination.
 * @returns Array of comments.
 *
 * @example
 * ```ts
 * const result = await onWpGetComments({ post: 42 });
 * ```
 */
export async function onWpGetComments(options?: WpQueryParams): Promise<FetchResult<WpComment[]>> {
	return WordPressService.getInstance().onGetComments(options);
}

/**
 * Retrieves a single WordPress comment by ID.
 *
 * @param id - The comment ID.
 * @returns The comment object.
 *
 * @example
 * ```ts
 * const result = await onWpGetComment(7);
 * ```
 */
export async function onWpGetComment(id: number): Promise<FetchResult<WpComment>> {
	return WordPressService.getInstance().onGetComment(id);
}

/**
 * Creates a new WordPress comment.
 *
 * @param data - Comment data (post ID, content, author, etc.).
 * @returns The created comment.
 *
 * @example
 * ```ts
 * await onWpCreateComment({ post: 42, content: "Great article!" });
 * ```
 */
export async function onWpCreateComment(data: WpCommentCreate): Promise<FetchResult<WpComment>> {
	return WordPressService.getInstance().onCreateComment(data);
}

/**
 * Updates an existing WordPress comment.
 *
 * @param id - The comment ID to update.
 * @param data - Fields to update.
 * @returns The updated comment.
 *
 * @example
 * ```ts
 * await onWpUpdateComment(7, { content: "Updated comment" });
 * ```
 */
export async function onWpUpdateComment(
	id: number,
	data: WpCommentUpdate,
): Promise<FetchResult<WpComment>> {
	return WordPressService.getInstance().onUpdateComment(id, data);
}

/**
 * Deletes a WordPress comment.
 *
 * @param id - The comment ID to delete.
 * @param force - If true, permanently deletes.
 * @returns The deleted comment.
 *
 * @example
 * ```ts
 * await onWpDeleteComment(7);
 * ```
 */
export async function onWpDeleteComment(
	id: number,
	force = false,
): Promise<FetchResult<WpComment>> {
	return WordPressService.getInstance().onDeleteComment(id, force);
}

/**
 * Retrieves a list of WordPress users.
 *
 * @param options - Query params for filtering and pagination.
 * @returns Array of users.
 *
 * @example
 * ```ts
 * const result = await onWpGetUsers({ roles: "editor" });
 * ```
 */
export async function onWpGetUsers(options?: WpQueryParams): Promise<FetchResult<WpUser[]>> {
	return WordPressService.getInstance().onGetUsers(options);
}

/**
 * Retrieves a single WordPress user by ID.
 *
 * @param id - The user ID.
 * @returns The user object.
 *
 * @example
 * ```ts
 * const result = await onWpGetUser(1);
 * ```
 */
export async function onWpGetUser(id: number): Promise<FetchResult<WpUser>> {
	return WordPressService.getInstance().onGetUser(id);
}

/**
 * Retrieves the currently authenticated WordPress user.
 *
 * @returns The current user object.
 *
 * @example
 * ```ts
 * const result = await onWpGetCurrentUser();
 * ```
 */
export async function onWpGetCurrentUser(): Promise<FetchResult<WpUser>> {
	return WordPressService.getInstance().onGetCurrentUser();
}

/**
 * Creates a new WordPress user.
 *
 * @param data - User data (username, email, password, etc.).
 * @returns The created user.
 *
 * @example
 * ```ts
 * await onWpCreateUser({ username: "johndoe", email: "john@example.com", password: "..." });
 * ```
 */
export async function onWpCreateUser(data: WpUserCreate): Promise<FetchResult<WpUser>> {
	return WordPressService.getInstance().onCreateUser(data);
}

/**
 * Updates an existing WordPress user.
 *
 * @param id - The user ID to update.
 * @param data - Fields to update.
 * @returns The updated user.
 *
 * @example
 * ```ts
 * await onWpUpdateUser(2, { name: "John Smith" });
 * ```
 */
export async function onWpUpdateUser(
	id: number,
	data: WpUserUpdate,
): Promise<FetchResult<WpUser>> {
	return WordPressService.getInstance().onUpdateUser(id, data);
}

/**
 * Deletes a WordPress user.
 *
 * @param id - The user ID to delete.
 * @param reassign - User ID to reassign content to (required for non-admin).
 * @returns The deleted user.
 *
 * @example
 * ```ts
 * await onWpDeleteUser(2, 1);
 * ```
 */
export async function onWpDeleteUser(id: number, reassign?: number): Promise<FetchResult<WpUser>> {
	return WordPressService.getInstance().onDeleteUser(id, reassign);
}

/* -------------------------------------------------------------------------- */
/* Roles & Capabilities wrappers                                               */
/* -------------------------------------------------------------------------- */

/**
 * Declares the site's roles, replacing any previous declaration for the same
 * slugs. Validates the whole registry before storing any of it.
 *
 * @param definitions - Role declarations to register.
 * @throws {Error} If any definition is invalid.
 *
 * @example
 * ```ts
 * onWpDefineRoles([
 *   {
 *     slug: "store_customer",
 *     label: "Store Customer",
 *     rank: 5,
 *     capabilities: ["orders:read:own", "orders:update:own"],
 *     wpCapabilities: ["read", "read_order", "edit_order"],
 *   },
 * ]);
 * ```
 */
export function onWpDefineRoles(definitions: WpRoleDefinition[]): void {
	WordPressService.getInstance().onDefineRoles(definitions);
}

/** Declares or replaces a single role. */
export function onWpRegisterRole(definition: WpRoleDefinition): void {
	WordPressService.getInstance().onRegisterRole(definition);
}

/** Lists every declared role, ordered from most to least privileged. */
export function onWpRoles(): WpRoleDefinition[] {
	return WordPressService.getInstance().onRoles();
}

/** Returns a declared role, or `undefined` when the slug was never declared. */
export function onWpGetRole(slug: AccessRole): WpRoleDefinition | undefined {
	return WordPressService.getInstance().onGetRole(slug);
}

/** Clears the declared roles. Does not touch the access-service registry. */
export function onWpResetRoles(): void {
	WordPressService.getInstance().onResetRoles();
}

/** Publishes every declared role to the access service so `onCan()` and the framework guards understand WordPress role slugs. Call once at boot. */
export function onWpSyncRoles(): void {
	WordPressService.getInstance().onSyncRoles();
}

/**
 * Turns a WordPress user into an access subject for `onCan()` and the guards.
 *
 * @example
 * ```ts
 * const me = await onWpGetCurrentUser();
 * if (me.ok) onCan(onWpAsSubject(me.data), "orders:read:own");
 * ```
 */
export function onWpAsSubject(user: WpUser): AccessSubject {
	return WordPressService.getInstance().onAsSubject(user);
}

/**
 * Adds a role to a user and confirms WordPress applied it.
 *
 * Fails with `422` when the site does not know the role: WordPress drops unknown
 * slugs silently, so the response is the only place that can catch it.
 *
 * @example
 * ```ts
 * const result = await onWpAssignRole(42, "store_customer");
 * if (!result.ok && result.status === 422) {
 *   console.error("Create the role in WordPress first");
 * }
 * ```
 */
export async function onWpAssignRole(userId: number, role: string): Promise<FetchResult<WpUser>> {
	return WordPressService.getInstance().onAssignRole(userId, role);
}

/** Removes a role from a user. Idempotent. */
export async function onWpUnassignRole(
	userId: number,
	role: string,
): Promise<FetchResult<WpUser>> {
	return WordPressService.getInstance().onUnassignRole(userId, role);
}

/**
 * Lists the users holding a role (`context=edit`, so `roles` is included).
 *
 * @example
 * ```ts
 * const result = await onWpGetUsersByRole("store_customer", { per_page: 50 });
 * ```
 */
export async function onWpGetUsersByRole(
	role: string,
	options?: WpQueryParams,
): Promise<FetchResult<WpUser[]>> {
	return WordPressService.getInstance().onGetUsersByRole(role, options);
}

/**
 * Compares a declared role against what the live site reports for its holders.
 *
 * @param slug - Role slug to audit.
 * @param maxHolders - Cap on the holders inspected (default `100`).
 *
 * @example
 * ```ts
 * const audit = await onWpAuditRole("store_customer");
 * if (audit.ok) console.log(audit.data.status, audit.data.missing);
 * ```
 */
export async function onWpAuditRole(
	slug: string,
	maxHolders = 100,
): Promise<FetchResult<WpRoleAudit>> {
	return WordPressService.getInstance().onAuditRole(slug, maxHolders);
}

/**
 * Retrieves a list of custom post type entries.
 *
 * @param postType - The custom post type slug (e.g. "product", "portfolio").
 * @param options - Query params for filtering and pagination.
 * @returns Array of custom post entries.
 *
 * @example
 * ```ts
 * const result = await onWpGetCustomPosts("product", { per_page: 10 });
 * ```
 */
export async function onWpGetCustomPosts(
	postType: string,
	options?: WpQueryParams,
): Promise<FetchResult<unknown[]>> {
	return WordPressService.getInstance().onGetCustomPosts(postType, options);
}

/**
 * Retrieves a single custom post type entry by ID.
 *
 * @param postType - The custom post type slug.
 * @param id - The entry ID.
 * @param options - Optional query params.
 * @returns The custom post entry.
 *
 * @example
 * ```ts
 * const result = await onWpGetCustomPost("product", 15);
 * ```
 */
export async function onWpGetCustomPost(
	postType: string,
	id: number,
	options?: WpQueryParams,
): Promise<FetchResult<unknown>> {
	return WordPressService.getInstance().onGetCustomPost(postType, id, options);
}

/**
 * Creates a new custom post type entry.
 *
 * @param postType - The custom post type slug.
 * @param data - Entry data.
 * @returns The created entry.
 *
 * @example
 * ```ts
 * await onWpCreateCustomPost("product", { title: "Widget", status: "publish" });
 * ```
 */
export async function onWpCreateCustomPost(
	postType: string,
	data: Record<string, unknown>,
): Promise<FetchResult<unknown>> {
	return WordPressService.getInstance().onCreateCustomPost(postType, data);
}

/**
 * Updates a custom post type entry.
 *
 * @param postType - The custom post type slug.
 * @param id - The entry ID.
 * @param data - Fields to update.
 * @returns The updated entry.
 *
 * @example
 * ```ts
 * await onWpUpdateCustomPost("product", 15, { title: "Updated Widget" });
 * ```
 */
export async function onWpUpdateCustomPost(
	postType: string,
	id: number,
	data: Record<string, unknown>,
): Promise<FetchResult<unknown>> {
	return WordPressService.getInstance().onUpdateCustomPost(postType, id, data);
}

/**
 * Deletes a custom post type entry.
 *
 * @param postType - The custom post type slug.
 * @param id - The entry ID.
 * @param force - If true, permanently deletes.
 * @returns The deleted entry.
 *
 * @example
 * ```ts
 * await onWpDeleteCustomPost("product", 15, true);
 * ```
 */
export async function onWpDeleteCustomPost(
	postType: string,
	id: number,
	force = false,
): Promise<FetchResult<unknown>> {
	return WordPressService.getInstance().onDeleteCustomPost(postType, id, force);
}

/**
 * Executes multiple WordPress REST API requests in a single batch.
 *
 * @param operations - Array of batch operations to execute.
 * @returns Combined results from all operations.
 *
 * @example
 * ```ts
 * const result = await onWpBatch([
 *   { method: "GET", path: "/wp/v2/posts/1" },
 * ]);
 * ```
 */
export async function onWpBatch(
	operations: WpBatchOperation[],
): Promise<FetchResult<WpBatchResult>> {
	return WordPressService.getInstance().onBatch(operations);
}

/**
 * Fetches ALL posts matching the criteria, automatically handling pagination.
 *
 * @param options - Query params for filtering. Do NOT pass `page` or `per_page`.
 * @param maxItems - Cap on the total number of posts to fetch (default `1000`).
 * @returns All posts as a flat array.
 *
 * @example
 * ```ts
 * const result = await onWpListAllPosts({ status: "publish" });
 * ```
 */
export async function onWpListAllPosts(
	options?: WpQueryParams,
	maxItems = 1000,
): Promise<FetchResult<WpPost[]>> {
	return WordPressService.getInstance().onListAllPosts(options, maxItems);
}

/**
 * Searches ALL posts by keyword, automatically handling pagination.
 *
 * @param query - Search term (searches title and content).
 * @param options - Additional filters (`status`, `categories`, etc.).
 * @returns All posts matching the search.
 *
 * @example
 * ```ts
 * const result = await onWpSearchAllPosts("tutorial");
 * ```
 */
export async function onWpSearchAllPosts(
	query: string,
	options?: WpQueryParams,
): Promise<FetchResult<WpPost[]>> {
	return WordPressService.getInstance().onSearchAllPosts(query, options);
}

/**
 * Finds a single post by its URL slug. Returns `null` if not found.
 *
 * @param slug - The post slug (e.g. "hello-world").
 * @returns The post or `null` if not found.
 *
 * @example
 * ```ts
 * const result = await onWpFindPostBySlug("hello-world");
 * ```
 */
export async function onWpFindPostBySlug(slug: string): Promise<FetchResult<WpPost | null>> {
	return WordPressService.getInstance().onFindPostBySlug(slug);
}
