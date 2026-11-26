---
title: Dashboard example
description: Every documented UI component composed into one working admin screen.
---

# Dashboard example

A complete admin dashboard built **only** with the documented katanakit-js
pieces: the `@katanakit/ui` component factories, the toolkit services
(DomService, ObserverService, ThemeService, TimingService) and the KatanaKit CSS
framework. No framework runtime and no bundler — plain
`<script type="module">` importing the compiled package. No native
`IntersectionObserver`, `localStorage`, `setTimeout` or `querySelector` in the
example: the services wrap them.

The page structure takes its cues from the common admin-template groups
(products, users, orders, settings…) but every line of markup, copy and mock
data here is written for this repository. No third-party template code or
assets are vendored.

## What it demonstrates

| Section | katanakit-js pieces |
| --- | --- |
| Overview stat cards | `useCard()`, `useBadge()`, badge variants |
| Overview alert | `useAlert()` with `dismissible` + `onDismiss` |
| Overview tabs (Revenue / Customers / Activity) | `useTabs()` with node content |
| Buttons | `useButton()` — 4 variants, 3 sizes, `loading`, `disabled` |
| Badges | `useBadge()` — neutral, info, success, warning, danger |
| Alerts | `useAlert()` — all variants, `role="alert"` for danger |
| Forms | `useInput()` (help/error/required/disabled, plus `autocomplete`/`inputmode`/`spellCheck`), `useSelect()` |
| Tabs | `useTabs()` with a disabled tab, roving tabindex |
| Cards | `useCard()` — default and `elevated`, footer slot |
| Modal | `modal.open()` — simple, small, and a form dialog with focus traps |
| Toasts | `toast.info/success/warning/error/loading`, `handle.update()` |
| Orders table | `useInput()` search filter, badges, row actions in a modal |
| Utilities | spacing, colours, typography, grid and effects classes |
| Settings | `useInitTheme()` / `useToggleTheme()` (ThemeService + StorageService), destructive flow in a modal |
| Sidebar scrollspy | `useObserverCreate()` / `useObserverObserveAll()` (ObserverService) |
| Orders filter | `useDebounce()` (TimingService) |
| Loading toast timer | `useSetTimeout()` (TimingService) |
| DOM assembly | `useCreateElement()`, `useAppend()`, `useSetAttribute()`, `useSetText()`, `useSetHtml()`, `useOn()` (DomService) |

Docs: [components](https://senseikatana.com/docs/ui-kit/components/button) ·
[CSS framework](https://senseikatana.com/docs/ui-kit/css/) ·
[Tailwind & presets](https://senseikatana.com/docs/ui-kit/css/integrations/tailwind).

## Run it

From the repository root:

```bash
bun install
bun run build      # compiles the library (dist/) and @katanakit/ui (ESM + CSS)
bunx serve .       # or: python3 -m http.server 8080
```

Open `http://localhost:3000/examples/dashboard/` (or `:8080` with Python).

The example links `packages/ui/dist/styles.css`, imports the component
factories from `packages/ui/dist/index.js` and the services from the library's
`dist/` modules, so it always reflects the workspace source instead of a
published copy.

## Notes

- The only CSS written for this example is `dashboard.css` — the shell
  (sidebar, sticky top bar, table chrome). Components, tokens and utilities
  come from the kit.
- Mock records store numbers and ISO dates; `Intl.NumberFormat` and
  `Intl.DateTimeFormat` render them. Currency, counts and dates therefore read
  correctly per locale instead of being baked into the data as strings.
- The form fields set `autocomplete` (and `spellCheck={false}` on the email
  field) so password managers and mobile keyboards behave. The search filter
  opts out of autocomplete entirely.
- The shell respects `prefers-reduced-motion` for smooth scrolling, keeps
  `font-variant-numeric: tabular-nums` on the stat cards and the orders table so
  figures line up, and gives the sidebar links the same visible focus ring as
  the kit's components.
- Dark mode is the kit's `:root[data-theme="dark"]` token override; the toggle
  writes the attribute, nothing recompiles.
- To compose the same CSS with a Tailwind 4 pipeline (optionally FlyonUI or
  daisyUI), follow
  [Tailwind & presets](https://senseikatana.com/docs/ui-kit/css/integrations/tailwind).
- `@katanakit/ui` is not published yet (roadmap phase 5); the example imports
  the workspace build on purpose.
