import type { z } from "zod";

import { AstroServiceErrorSchema } from "@/schemas/core.schema.js";

import type { SafeResult } from "../core/http.js";

/** Minimal shape of an Astro collection entry. */
export interface CollectionEntryLike<TData = unknown> {
	id: string;
	slug?: string;
	data?: TData;
	[key: string]: unknown;
}

/** Options for building Astro paths from a collection. */
export interface PathsOptions<T, TParam extends string = string, TProps = T> {
	param?: TParam;
	valueFrom?: (item: T) => string | number;
	propsFrom?: (item: T) => TProps;
	paramsFrom?: (item: T) => Record<string, string>;
}

/** One Astro static path. */
export interface AstroPath<TParam extends string = string, TProps = unknown> {
	params: Record<TParam, string | undefined>;
	props: TProps;
}

/** Props for a paginated Astro path. */
export interface PaginationProps<T> {
	items: T[];
	currentPage: number;
	totalPages: number;
}

export type AstroServiceError = z.infer<typeof AstroServiceErrorSchema>;

export type AstroServiceResult<T> = SafeResult<T, AstroServiceError>;
