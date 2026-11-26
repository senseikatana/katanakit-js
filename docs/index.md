---
title: Documentation
description: Where every hand-written document lives, and what each folder covers.
---

# Documentation

Every hand-written document in this repository lives under `docs/`. The folders
below mirror what each page describes, so documentation sits together in one
place instead of scattered across the code it explains.

## Overview

- [Project README](../README.md) — install, API surface, adapters and release flow.
- [Changelog](https://github.com/senseikatana/katanakit-js/blob/main/CHANGELOG.md) — released versions only, generated from commit subjects.

## Examples

- [Assistant demo](./examples/assistant.md) — a tool-calling assistant with a confined file reader.
- [Dashboard](./examples/dashboard.md) — every UI component composed into one admin screen.
- [Query examples](./examples/query.md) — the same cache through six framework adapters.
- [Seed data](./examples/seed.md) — Faker-driven fixtures you can regenerate.

## Packages

- [@katanakit/ui](./packages/katanakit-ui.md) — pure class builders and DOM factories.
- [Tailwind components](./packages/tailwind-components.md) — the copy-paste snippet catalog.

## Generated pages

`docs/api/` and `docs/changelog.md` are build output from
`scripts/docs-prepare.mjs` and are gitignored. Run `bun run docs` to rebuild
them; never edit them by hand.
