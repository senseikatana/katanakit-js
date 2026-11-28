/**
 * Astro convenience re-exports of the framework-agnostic SEO helpers.
 * Prefer importing from `katanakit-js` directly.
 *
 * Inside Nuxt apps use Nuxt's own `onSeoMeta` / `onHead` instead.
 */
export type {
	SeoMeta,
	SeoMetaOptions,
	SeoSocial,
	SeoTagNode,
	SeoTagResult,
} from "@/config/seo.service.js";
export {
	onApplySeoTag,
	onGenerateMetaTags,
	onHeadTags,
	onRssHeadLink,
	onSeoMeta,
	onTitle,
} from "@/config/seo.service.js";
export { type SiteConfig, siteConfig } from "@/config/site.config.js";
