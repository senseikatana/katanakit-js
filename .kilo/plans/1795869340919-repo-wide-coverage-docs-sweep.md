# Repo-wide sweep — close the verified coverage and docs gaps

## Goal

Close every verified hole left by the repo-wide examination: modules with zero
tests, UI surface exported without docs/tests, and documentation pages that the
repo itself claims to have but does not. No new product features.

## Scope decisions (already agreed)

- **Browser-only modules** (`viewport`, `sensors`, `observer`, `worker`): jsdom
  unit tests for the SSR guards and pure logic **plus** Playwright e2e for real
  browser behaviour. Restore the missing `test:e2e` script.
- Out of scope: roadmap "Next" features (HTTP interceptors, structured logger,
  coverage reporting in the gate), Katana UI phases 1–5 (shells, blocks, pages),
  Tailwind catalog.

> Evidence is from static analysis (import graph + docs tree). The coverage run
> was not executed in this session; run `bunx vitest run --coverage` once to
> confirm the 0% list before/after.

## Verified findings

### A. Source modules with zero test references

Confirmed by grepping `tests/**` and `packages/ui/tests/**` for each module path
and its exported names:

- `src/infrastructure/viewport/viewport.service.ts` (~30 exports)
- `src/infrastructure/sensors/sensors.service.ts` (~12 exports)
- `src/infrastructure/observer/observer.service.ts` (~14 exports incl. lazy loader)
- `src/infrastructure/worker/worker.service.ts` (~7 exports incl. pools)
- `src/infrastructure/decorators/{cache,logger,retry}.decorator.ts`
- `src/infrastructure/currency/{currency,frankfurter}.service.ts`
- `src/infrastructure/media/media.service.ts` (`onEnhanceVideoFacades`)
- `src/core/services/generator.service.ts` (`GeneratorService`: `numericId`,
  `uuid`, `slugify`, `token`, `hash`, `generate`; strategies
  `LazyNodeCryptoStrategy`, `NativeUuidStrategy`)
- `src/prisma/assistant.store.ts` and `src/prisma/use-prisma.ts`
- `src/adapters/cli/bin.ts` and `src/adapters/cli/index.ts` (`runCli`)
- `src/adapters/angular/watch.ts` (react/solid/svelte watch are covered inside
  their fetch tests; angular is not)
- `packages/ui/src/components/banner.ts`
- `packages/ui/src/utils/format.ts`

### B. Documentation gaps

- `packages/ui/src/index.ts:3` exports `banner`, but there is no
  `docs/ui-kit/components/banner.md`; `docs/ui-kit/index.md:10-11` omits it too.
- `packages/ui/src/index.ts:11` exports `formatCurrency/dateLabel/amount`, with
  no docs page anywhere.
- `docs/guides/services/index.md:3` promises "One page per service", but
  `sensors` and `decorators` have no dedicated guide (only prose in
  `docs/start/architecture.md`).
- `docs/guides/drizzle.md` exists; there is no `docs/guides/prisma.md`.

### C. Repo self-contradictions to fix in the same pass

- `vitest.config.ts:62-66` says Worker/Sensors/Viewport/Observer "need a real
  browser, which `bun run test:e2e` covers instead" — but `tests/e2e/` only has
  `modal`, `tabs-select` and `toast`, and `package.json` has no `test:e2e`
  script.
- `playwright.config.ts:15` documents "Run with `bun run test:e2e`", which does
  not exist at `package.json:155-173`.

### D. Healthy — do not duplicate work

- `tests/core.services.test.ts` already covers generator-adjacent geometry,
  error, reactive, converter, `formatter`, timing, utils and theme.
  `generator.service.ts` is the one genuinely uncovered core service.
- Schemas are exercised through `validation/auth/directory/faker/grant` tests.
- Guards are covered by `tests/meta-guards.test.ts`; layering, subpaths and
  barrel uniqueness by `tests/architecture.test.ts`.
- react/solid/svelte watch adapters are imported by their fetch tests.

## Ordered tasks

### Phase 1 — Non-browser unit tests (Vitest, node)

1. `tests/generator.service.test.ts` — cover `numericId`, `uuid`, `slugify`,
   `token`, `hash` (explicit salt, random salt when omitted), `generate`, and
   both strategies. Assert the instance counter is per-instance, not static.
2. `tests/currency.infrastructure.test.ts` — cover
   `onCreateCurrencyConverter` composition (idempotent, injected provider kept)
   and `FrankfurterCurrencyProvider.fetchRates`: success snapshot, non-ok
   passthrough, malformed payload → 502, `baseUri` override, subset `quotes`.
   Mock `onGet`/`fetch`; no network.
3. `tests/decorators.test.ts` — `RetryDecorator` (retries, delay, success after
   failure), `CacheDecorator` (`ttlMs`, `keyFn`, memoization, expiry),
   `LoggerDecorator` (start/ok/error, level), and composition
   `Retry(Logger(fn))`.
4. `tests/media.infrastructure.test.ts` — `onEnhanceVideoFacades`: no-op
   outside a DOM, enhances `[data-video-facade]` on click, returned disposer
   removes listeners.
5. `tests/prisma.store.test.ts` — mirror `tests/drizzle.store.test.ts`:
   `onCreatePrismaStore`/`PrismaConversationStore` contract, missing
   `DATABASE_URL` error, `onPrismaClient` memoization. Mock
   `@prisma/orm-postgres`.
6. `tests/cli.test.ts` — exercise `runCli` with stubbed `process.argv`,
   `process.stdout/stderr` and `process.exit`: `help`, unknown command, and one
   happy path per group (`keys list`, `mcp list`, `agents list`) against an
   empty vault. Keep the vault path in a temp dir via `KATANAKITAI_VAULT`.
7. `tests/angular.watch.test.ts` — wrap `onWatch` in
   `runInInjectionContext` with an Angular `signal`; assert callback on change,
   `immediate`, manual stop. If the injection context proves brittle, document
   the limitation and move the assertion to e2e in Phase 2.

### Phase 2 — Browser-only modules

8. jsdom unit tests (each file starts with `// @vitest-environment jsdom`):
   - `tests/viewport.service.test.ts` — SSR defaults with `window` unset;
     scroll math with stubbed `window`/`document`; `prefers-*`; title
     set/temp with fake timers; `onFocusElement`/fullscreen guards.
   - `tests/observer.service.test.ts` — stub `IntersectionObserver`,
     `ResizeObserver`, `MutationObserver`; create/observe/observeAll/
     unobserve/disconnect/disconnectAll/has/keys; lazy-loader init/stop.
   - `tests/sensors.service.test.ts` — stub `navigator.mediaDevices`,
     `geolocation`, `DeviceOrientationEvent`/`DeviceMotionEvent`, `vibrate`,
     `getBattery`; SSR returns `null`/`false`.
   - `tests/worker.service.test.ts` — stub global `Worker`; `onRun` success/
     error/message, `onCreatePool`/`onRunPool` concurrency + `taskId`
     correlation, `onTerminate`/`onTerminateAll`/`onHasWorker`/`onWorkerKeys`.
9. Restore e2e plumbing:
   - Add `"test:e2e": "playwright test"` (and a dev convenience script if
     desired) to `package.json` next to `test`.
   - Extend `scripts/serve-fixture.mjs` to serve the core build (`dist/`) under
     a fixed path (e.g. `/core/*`) and run `bun run build:types` before
     serving, keeping the existing UI build/serve path intact.
   - Add fixture entries/targets for the four modules (scroll tall page,
     IntersectionObserver target, camera/geolocation buttons, worker spawn).
10. Playwright specs in `tests/e2e/`:
    - `viewport.browser.test.ts` — scroll/focus/fullscreen/title in a real
      browser.
    - `observer.browser.test.ts` — real Intersection/Resize/Mutation callbacks.
    - `sensors.browser.test.ts` — deterministic only: vibration return,
      orientation/motion event dispatch, geolocation with granted permissions.
    - `worker.browser.test.ts` — real Worker via Blob URL, pool concurrency.

### Phase 3 — UI package tests

11. `packages/ui/tests/banner.test.ts` — `bannerClass` defaults/layout/tone/
    dismissible; badge derived from `price`/`wasPrice` and explicit `badge`
    winning; CTA renders `.btn.btn--primary`; image `priority` → eager +
    `fetchpriority=high` vs default lazy; countdown ticks, expires once, and
    self-disposes when detached; dismissible close removes node + `onDismiss`;
    SSR throws with a pointer to `bannerClass`.
12. `packages/ui/tests/format.test.ts` — `formatCurrency` (currency/locale/
    digits/`rate` as percent and fraction), `dateLabel` (string/`Date`/locale/
    `formatOptions`), `amount` (locale/digits).

### Phase 4 — Docs

13. `docs/ui-kit/components/banner.md` — frontmatter + intro, variants
    (`hero`/`card`/`bar`), tones, price/badge/countdown/dismissible, a11y notes,
    and a live demo wired the same way as the other component pages
    (`<ClientOnly>` + `docs/public/component.js` if a new demo is required).
14. `docs/ui-kit/components/format.md` (or a "Utilities" section) documenting
    `formatCurrency`, `dateLabel` and `amount`.
15. Update `docs/ui-kit/index.md:10-11` to include banner and the format utils.
16. `docs/guides/services/sensors.md` and `docs/guides/services/decorators.md`;
    add both rows to `docs/guides/services/index.md`.
17. `docs/guides/prisma.md` mirroring `docs/guides/drizzle.md`; link from
    `docs/start/getting-started.md` and `docs/start/architecture.md`.
18. Correct the self-contradictions: update the `vitest.config.ts` coverage
    comment (real e2e coverage + current uncovered count) and
    `playwright.config.ts:15` once the script exists.

## Validation

- `bun run check` — ESLint + root/UI typecheck + Vitest. Must stay green.
- `bunx vitest run --coverage` — confirm the previously 0% modules are covered
  and thresholds (`vitest.config.ts:70-75`) still pass.
- `bun run test:e2e` — after adding the script and installing browsers.
- `bun run docs` (or `bun run docs` per CONTRIBUTING) and `bun run audit:urls`
  after docs changes.

## Risks / notes

- Sensors/geolocation/media e2e can be flaky: grant context permissions and
  assert only deterministic outcomes; keep them out of `check`.
- Worker e2e needs a real worker script — use a Blob URL to avoid adding a new
  build artifact.
- Extending `serve-fixture.mjs` to core `dist` requires building core
  (`build:types`) first; do not break the existing UI fixture path.
- Prisma is an optional heavy peer — mock it, never connect.
- Angular `effect` needs an injection context; if brittle, fall back to e2e.
- Do not edit generated files (`src/prisma/schema.d.ts`, `schema.json`); they
  come from `schema.prisma`.