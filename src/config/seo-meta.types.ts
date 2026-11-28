/**
 * SEO types, framework-agnostic.
 *
 * Three object/intersection types cover the whole surface:
 * - {@link SeoMeta} — core HTML head fields
 * - {@link SeoSocial} — Open Graph, article and Twitter/X fields
 * - {@link SeoMetaOptions} — site config plus every page metadata field
 */

type SeoBooleanable = boolean | "true" | "false" | "" | 0 | 1;

type SeoImage = {
	url?: string;
	secureUrl?: string;
	type?: string;
	width?: string | number;
	height?: string | number;
	alt?: string;
};

type SeoRobots = {
	index?: SeoBooleanable;
	follow?: SeoBooleanable;
	noindex?: SeoBooleanable;
	nofollow?: SeoBooleanable;
	none?: SeoBooleanable;
	noarchive?: SeoBooleanable;
	nosnippet?: SeoBooleanable;
};

/** Core HTML head fields. */
export type SeoMeta = {
	title?: string | null;
	description?: string | null;
	keywords?: string | null;
	author?: string | null;
	canonical?: string | null;
	url?: string | null;
	charset?: string | null;
	viewport?: string | Record<string, string | number | undefined> | null;
	robots?: string | SeoRobots | null;
};

/** Open Graph, article and Twitter/X fields. */
export type SeoSocial = {
	ogUrl?: string | null;
	ogTitle?: string | null;
	ogDescription?: string | null;
	ogType?: string | null;
	ogLocale?: string | null;
	ogSiteName?: string | null;
	ogImage?: string | SeoImage | readonly SeoImage[] | null;
	ogImageUrl?: string | null;
	ogImageSecureUrl?: string | null;
	ogImageType?: string | null;
	ogImageWidth?: string | number | null;
	ogImageHeight?: string | number | null;
	ogImageAlt?: string | null;

	articleAuthor?: readonly string[] | null;
	articleModifiedTime?: string | null;
	articlePublishedTime?: string | null;
	articleSection?: string | null;
	articleTag?: readonly string[] | null;

	twitterCard?: "summary" | "summary_large_image" | null;
	twitterTitle?: string | null;
	twitterDescription?: string | null;
	twitterImage?: string | null;
	twitterImageAlt?: string | null;
	twitterSite?: string | null;
	twitterCreator?: string | null;
};

/** Site configuration plus every page metadata field. */
export type SeoMetaOptions = SeoMeta &
	SeoSocial & {
		site?: string | null;
		siteTitle?: string | null;
		lang?: string | null;
		rss?:
			| Partial<{
					enabled: boolean;
					path: string;
					title?: string;
					description?: string;
					limit: number;
			  }>
			| null;
		seo?:
			| Partial<{
					noindex: boolean;
					canonical: boolean;
					openGraph: boolean;
					twitterCard: boolean;
					jsonLd: boolean;
			  }>
			| null;
		nav?: Array<{ label: string; href: string; external?: boolean }> | null;
	};
