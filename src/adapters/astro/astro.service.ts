import type {
	AstroPath,
	AstroServiceResult,
	CollectionEntryLike,
	PaginationProps,
	PathsOptions,
} from "@/types/index.js";

/** Contract of the Astro facade. */
interface IAstroService {
	pathsFrom<T, TParam extends string = "slug", TProps = T>(
		items: T[],
		options?: PathsOptions<T, TParam, TProps>,
	): AstroPath<TParam, TProps>[];

	staticPaths<
		TData = unknown,
		TParam extends string = "slug",
		TProps = CollectionEntryLike<TData>,
	>(
		getCollectionFn: (collection: string) => Promise<CollectionEntryLike<TData>[]>,
		collectionName: string,
		options?: PathsOptions<CollectionEntryLike<TData>, TParam, TProps>,
	): Promise<AstroServiceResult<AstroPath<TParam, TProps>[]>>;

	findEntry<T>(items: T[], value: string, keyFrom?: (item: T) => string | number): T | null;

	paginate<T, TParam extends string = "page">(
		items: T[],
		pageSize?: number,
		param?: TParam,
	): AstroPath<TParam, PaginationProps<T>>[];

	pathsFromValues<TParam extends string = "slug">(
		values: (string | number)[],
		param?: TParam,
	): AstroPath<TParam, string | number>[];

	uniqueValues<T, V>(items: T[], keyFrom: (item: T) => V | V[]): V[];
}

type CollectionRecord = { slug?: string; id?: string } | null | undefined;

/** Default key: slug, then id. */
function defaultKeyFrom<T>(item: T): string {
	const record = item as CollectionRecord;
	return record?.slug ?? record?.id ?? "";
}

/** Pure conversion from items to Astro paths. */
function toAstroPaths<T, TParam extends string = "slug", TProps = T>(
	items: T[],
	options: PathsOptions<T, TParam, TProps> = {},
): AstroPath<TParam, TProps>[] {
	const {
		param = "slug" as TParam,
		valueFrom = defaultKeyFrom,
		propsFrom = (item: T) => item as unknown as TProps,
		paramsFrom,
	} = options;

	return items.map((item) => ({
		params: (paramsFrom
			? paramsFrom(item)
			: { [param]: String(valueFrom(item)) }) as Record<TParam, string | undefined>,
		props: propsFrom(item),
	}));
}

/** Singleton facade for Astro content collections. */
export class AstroCollections implements IAstroService {
	private static instance: AstroCollections;

	private constructor() {}

	static getInstance(): AstroCollections {
		if (!AstroCollections.instance) {
			AstroCollections.instance = new AstroCollections();
		}
		return AstroCollections.instance;
	}

	/** Converts collection items into Astro static paths. */
	pathsFrom<T, TParam extends string = "slug", TProps = T>(
		items: T[],
		options: PathsOptions<T, TParam, TProps> = {},
	): AstroPath<TParam, TProps>[] {
		return toAstroPaths(items, options);
	}

	/** Fetches a collection and converts it into a safe result. */
	async staticPaths<
		TData = unknown,
		TParam extends string = "slug",
		TProps = CollectionEntryLike<TData>,
	>(
		getCollectionFn: (collection: string) => Promise<CollectionEntryLike<TData>[]>,
		collectionName: string,
		options: PathsOptions<CollectionEntryLike<TData>, TParam, TProps> = {},
	): Promise<AstroServiceResult<AstroPath<TParam, TProps>[]>> {
		try {
			const entries = await getCollectionFn(collectionName);
			return { data: toAstroPaths(entries, options), error: null, ok: true };
		} catch (error: unknown) {
			return {
				data: null,
				error: {
					message: `Error generating routes for collection "${collectionName}"`,
					collectionName,
					details: error instanceof Error ? error.message : String(error),
				},
				ok: false,
			};
		}
	}

	/** Finds an entry by slug or a custom key. */
	findEntry<T>(
		items: T[],
		value: string,
		keyFrom: (item: T) => string | number = defaultKeyFrom,
	): T | null {
		return items.find((item) => String(keyFrom(item)) === value) ?? null;
	}

	/** Generates paginated paths. */
	paginate<T, TParam extends string = "page">(
		items: T[],
		pageSize = 10,
		param: TParam = "page" as TParam,
	): AstroPath<TParam, PaginationProps<T>>[] {
		const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
		return Array.from({ length: totalPages }, (_, index) => {
			const currentPage = index + 1;
			return {
				params: { [param]: currentPage === 1 ? undefined : String(currentPage) } as Record<
					TParam,
					string | undefined
				>,
				props: {
					items: items.slice(index * pageSize, (index + 1) * pageSize),
					currentPage,
					totalPages,
				},
			};
		});
	}

	/** Converts simple values into paths. */
	pathsFromValues<TParam extends string = "slug">(
		values: (string | number)[],
		param: TParam = "slug" as TParam,
	): AstroPath<TParam, string | number>[] {
		return values.map((value) => ({
			params: { [param]: String(value) } as Record<TParam, string | undefined>,
			props: value,
		}));
	}

	/** Extracts unique values, including array-valued keys. */
	uniqueValues<T, V>(items: T[], keyFrom: (item: T) => V | V[]): V[] {
		return [...new Set(items.flatMap(keyFrom))];
	}
}

export const { pathsFrom, staticPaths, findEntry, paginate, pathsFromValues, uniqueValues } =
	AstroCollections.getInstance();
