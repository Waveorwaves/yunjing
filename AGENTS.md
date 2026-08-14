# Yunjing — Agent & Contributor Conventions

Yunjing (云镜, "Cloud Mirror") is an open-source, developer-first analytics
platform: versioned semantic layer + dashboards-as-code + GUI↔code editing.

## Read first

- `docs/VISION.md` — the whole picture and long-range guardrails
- `docs/MVP_PLAN.md` — current scope, milestones, and deliberate cuts
- `docs/adr/` — architecture decision records; **never contradict an accepted
  ADR without writing a superseding one**

## Hard rules

- **Scope discipline:** if a change implements something listed under
  "Deliberate MVP cuts" in MVP_PLAN.md, stop and ask the user.
- The semantic layer file and dashboard spec are the single sources of truth.
  Generated React code is a build artifact — never make it hand-edit-only.
- Widgets in `packages/ui` are pure: `{spec, data}` in, JSX out. No fetching.
- Every widget/metric/dimension references data by *name defined in the
  semantic layer* — raw SQL strings never appear in dashboard specs.
- Generated code must pass `tsc` and `eslint`; CI enforces this.

## Stack

- TypeScript everywhere, pnpm workspaces monorepo
- Next.js (`apps/studio`), Vite (generated dashboard template)
- Zod for all spec schemas; vitest for tests
- Connectors: `pg` (Postgres), `@duckdb/node-api` (DuckDB, also CSV/Parquet)

## Commands (verified)

- Install: `pnpm install`
- Build: `pnpm build` (tsc per package)
- Test: `pnpm test` (vitest, root config)
- Lint: `pnpm lint` (eslint flat config)
- Typecheck only: `pnpm typecheck`

Note: TypeScript is pinned to ~5.9 — TS 7.x is not yet supported by
typescript-eslint. Do not bump without checking that support.
