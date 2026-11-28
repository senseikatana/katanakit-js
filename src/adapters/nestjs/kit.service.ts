import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import type { QueryClient } from "@tanstack/query-core";

import { FetchApiManager } from "@/core/services/http.service.js";
import { onInitQueryClient, onQueryClient } from "@/core/services/query.service.js";
import type { ApisConfig, FetchOptions, FetchResult, UrlOptions } from "@/types/index.js";

import { KATANA_KIT_OPTIONS, type KatanaKitModuleOptions } from "./options.js";

/**
 * Injectable facade over the KatanaKit HTTP client for NestJS providers.
 *
 * It exists so backend services never reach for module-level singletons
 * directly: inject `KatanaKitService` and call the same `use*` methods you use
 * anywhere else. Every call returns a Safe Result (`{ data, error, ok }`), so
 * Nest exception filters stay in charge of mapping failures to HTTP responses.
 *
 * `onModuleInit()` registers the APIs and the optional query client passed to
 * {@link KatanaKitModuleOptions}; calling those setters stays idempotent.
 *
 * @example
 * ```ts
 * import { Injectable } from "@nestjs/common";
 * import { KatanaKitService } from "katanakit-js/adapters/nestjs";
 *
 * @Injectable()
 * export class PokemonService {
 *   constructor(private readonly kit: KatanaKitService) {}
 *
 *   findById(id: number) {
 *     return this.kit.get<{ name: string }>("pokeapi", "pokemonById", { params: { id } });
 *   }
 * }
 * ```
 */
@Injectable()
export class KatanaKitService implements OnModuleInit {
	private initialized = false;

	constructor(
		@Inject(KATANA_KIT_OPTIONS)
		private readonly options: KatanaKitModuleOptions = {},
	) {}

	/** Registers `apis` and `queryClient` (when provided) exactly once. */
	onModuleInit(): void {
		if (this.initialized) return;
		if (this.options.apis) FetchApiManager.getInstance().init(this.options.apis);
		if (this.options.queryClient) onInitQueryClient(this.options.queryClient);
		this.initialized = true;
	}

	/** Registers APIs without going through the module (idempotent per entry). */
	onInit(apisConfig: ApisConfig): void {
		FetchApiManager.getInstance().init(apisConfig);
	}

	/** Returns the registered API map (base URIs, endpoints, default query). */
	onGetApis(): ApisConfig {
		return FetchApiManager.getInstance().getApis();
	}

	/** Builds a full URL for a registered endpoint without performing a request. */
	onBuildUrl(apiName: string, endpointName: string, options?: UrlOptions): string {
		return FetchApiManager.getInstance().buildUrl(apiName, endpointName, options);
	}

	/** Performs a request with any HTTP method and returns a Safe Result. */
	onFetch<T = unknown>(
		apiName: string,
		endpointName: string,
		options?: FetchOptions<T>,
	): Promise<FetchResult<T>> {
		return FetchApiManager.getInstance().fetch<T>(apiName, endpointName, options);
	}

	/** GET helper over a registered endpoint. */
	onGet<T = unknown>(
		apiName: string,
		endpointName: string,
		urlOptions?: UrlOptions,
	): Promise<FetchResult<T>> {
		return FetchApiManager.getInstance().get<T>(apiName, endpointName, urlOptions);
	}

	/** POST helper; the body is JSON-serialized unless it is already raw. */
	onPost<T = unknown>(
		apiName: string,
		endpointName: string,
		body?: unknown,
		urlOptions?: UrlOptions,
	): Promise<FetchResult<T>> {
		return FetchApiManager.getInstance().post<T>(apiName, endpointName, body, urlOptions);
	}

	/** PUT helper; the body is JSON-serialized unless it is already raw. */
	onPut<T = unknown>(
		apiName: string,
		endpointName: string,
		body?: unknown,
		urlOptions?: UrlOptions,
	): Promise<FetchResult<T>> {
		return FetchApiManager.getInstance().put<T>(apiName, endpointName, body, urlOptions);
	}

	/** PATCH helper; the body is JSON-serialized unless it is already raw. */
	onPatch<T = unknown>(
		apiName: string,
		endpointName: string,
		body?: unknown,
		urlOptions?: UrlOptions,
	): Promise<FetchResult<T>> {
		return FetchApiManager.getInstance().patch<T>(apiName, endpointName, body, urlOptions);
	}

	/** DELETE helper over a registered endpoint. */
	onDelete<T = unknown>(
		apiName: string,
		endpointName: string,
		urlOptions?: UrlOptions,
	): Promise<FetchResult<T>> {
		return FetchApiManager.getInstance().delete<T>(apiName, endpointName, urlOptions);
	}

	/** The shared TanStack Query client (created on first access when not initialized). */
	onQueryClient(): QueryClient {
		return onQueryClient();
	}
}
