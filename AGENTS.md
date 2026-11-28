# AGENTS.md — katanakit-js

TypeScript service toolkit using ESM and hexagonal architecture. Bun is the package manager and script runner; Node.js >= 22.18 is required. Read `CONTRIBUTING.md` before architectural changes; it is the detailed development contract.

## Working rules

- Keep changes focused. For public features or API changes, update `README.md` and the relevant docs pages with the code.
- Write code, identifiers, comments, errors, and documentation in English.
- Never commit real tokens or secrets. Use `.env.example` as the template; `.env` is gitignored. Leave `CLOUDFLARE_API_TOKEN` empty locally when using Wrangler's OAuth login.
- `.npmrc` disables dependency lifecycle scripts with `allow-scripts=`. Allow a script explicitly only when a new dependency requires it.

## Architecture and API

- `src/core/services/` contains domain logic and stays free of **platform** I/O: no filesystem, no framework or unguarded browser access, and no static `node:*` imports — a platform module may only enter through a lazy `import()` inside a method, as `generator.service.ts` does with `node:crypto`. Universal APIs present in every supported runtime (`fetch`, `URL`, `crypto`, guarded `process.env`) are allowed — `http.service.ts` wraps the global `fetch` by design; ADR-0004 and ADR-0016 record the boundary. `src/infrastructure/` owns platform I/O; `src/adapters/` contains framework and platform integrations; `src/config/` contains site and SEO configuration.
- Keep shared contracts under `src/types/` organized by feature (FBA): one folder per domain or integration (`astro/`, `core/`, `express/`, `insforge/`, `notion/`, `rss/`, `vue/`, `wordpress/`, `cli/`), each with an `index.ts` barrel and leaf modules split by topic (`types.ts`, `core/access.ts`, `cli/keyvault.ts`). `src/types/index.ts` re-exports the feature barrels. Types used only by one class may stay in that class file. Keep validation schemas in `src/schemas/`. Prefer deriving types from schemas where practical; do not duplicate existing shapes.
- **Use the `@/` alias for imports inside `src/`.** `@/*` maps to `src/*`, so `@/core/services/access.service.js` works at any depth — never a chain of `../../`. Keep a `./` sibling import relative, where it is already the shortest form. `tsc` alone does **not** rewrite the alias in its output, so `bun run build` runs `tsc-alias` right after `tsc6`; a new alias or a new tsconfig needs adding to that chain too. `~/*` and `~#/…` are declared as Nuxt-style aliases for the same target.
- Framework integrations must remain out of the main `src/index.ts` barrel. Expose and import them through their package subpaths declared in `package.json`.
- Public methods use descriptive names. Preferred convention: `on<Name>` for module-level helpers and side-effecting methods (e.g. `onFilter`, `onFetch`, `onLogger`), and plain descriptive names for pure class methods (e.g. `filter`, `get`, `can`). Services are Singleton facades with module-level `on*` exports in the same file. `adapters/nuxt` is an intentional pure-function exception. Pure value builders in `packages/ui` (`toastClass()`, `buttonClass()`) keep their names because they imply no lifecycle. Component facades exported as stable module bindings (currently `toast`) follow the same rule.
- Every `packages/ui` component follows one contract: a pure `<name>Class(options)` string builder (SSR-safe, no DOM) and an `on<Name>(options)` element factory (needs a DOM, throws with a pointer to the pure alternative). Only stateful components add a stable module binding — `toast` is the sole one today, because it is the only component with cross-call state. Do not add a binding to a stateless component just for symmetry.
- Component class names in `packages/ui` are **unprefixed** (`.btn`, `.card`, `.toast`) and all wrapped in `@layer katana` in `packages/ui/src/styles/index.scss`. Unlayered CSS beats layered CSS regardless of specificity, which is what makes coexistence with daisyUI deterministic instead of import-order-dependent. Theme tokens stay outside the layer (a layer cannot influence `:root`); `@keyframes` and kit-private custom properties keep the `katana-` prefix.
- `packages/ui/tailwind/` holds the copy-paste Tailwind CSS 4 snippet catalog (`html/` for Vue/Astro/vanilla, `react/` for `.tsx`). It is content: outside `src/`, never compiled by `tsc`, never published with `@katanakit/ui`. Its docs live in `docs/packages/tailwind-components.md`; `scripts/sync-tailwind-components.mjs` copies the HTML for previews and regenerates the catalog before every docs build.
- Keep imports side-effect-free. Guard browser APIs (`window`, `document`, `navigator`) so browser-dependent code remains safe in Node/Bun and SSR.
- For fallible async operations, use the Safe Result shape `{ data, error, ok }`; prefer existing helpers such as `onAttempt()`, `onTryJsonParse()`, and `onErrorNormalize()` at boundaries.
- Optional integrations belong in `peerDependencies` with `peerDependenciesMeta.optional`, not in `dependencies`. `adapters/better-auth` is one: its social-provider id union is re-derived from `better-auth/social-providers` (type import plus a lazy runtime read), so `SocialProviderId` follows whatever the installed peer ships — never hand-list vendor ids.
- `src/prisma/schema.d.ts` and `src/prisma/schema.json` are generated. Edit `src/prisma/schema.prisma` and regenerate with `bunx --bun prisma contract emit`; Prisma config requires `DATABASE_URL`.

## Commands and verification

Scripts are grouped so nothing runs twice. The shipping commands chain them in one order:
**tests → build → docs → deploy**, each step exactly once.

**Quality gate** — run this before anything else:

- `bun run check` — ESLint, root and UI typechecks, then Vitest. This is the gate.
- `bun run test`, `bun run typecheck`, `bun run lint` — the three pieces of `check`, usable alone.
- Run one test file with `bunx vitest run <path>`. Tests live under `tests/` and `packages/**/tests/`; Vitest maps `@/` to `src`.

**Build** — `clean` runs here and nowhere else:

- `bun run build` — `clean`, then `build:lib`.
- `bun run build:lib` — `tsc` + `tsc-alias`, `build:ui`, copies `styles.css` into `dist/`, then synchronizes version references. That step can modify `package.json` and README/docs references; review those changes rather than discarding them blindly.

`build` deliberately does **not** run `check`. Call `bun run check && bun run build`, or use a shipping script below — chaining `check` into `build` made the tests run twice.

**Docs** — production build by default, `dev` for the server:

- `bun run docs` — production build (delegates to `senseikatana/docs`).
- `bun run dev` — VitePress dev server (delegates to `senseikatana/docs`).

**Shipping** — each runs `check`, then `build`, then its deployment:

- `bun run deploy` — Cloudflare Pages (delegates to `senseikatana/docs`).
- `bun run release` — npm publish via `scripts/npm-publish.mjs`.

Docs are now maintained in the sibling repository `senseikatana/docs/`: its `scripts/docs.mjs` syncs generated content from this repository and runs VitePress. `scripts/docs-prepare.mjs` stays here (TypeDoc API + changelog page) and is invoked by `docs.mjs` during every docs build.

## Git and releases

- Use Conventional Commits. Features land in `dev` first; PRs to `main` come from `dev`.
- There is no GitHub Actions pipeline. Releases are performed locally.
- `CHANGELOG.md` contains released versions only—do not add an `[Unreleased]` section or hand-edit release entries. `scripts/generate-release-notes.mjs` generates release notes from commit subjects when a release is prepared.
- `bun run build` runs the version synchronization step; review any resulting changes to version references.
