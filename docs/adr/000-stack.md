# ADR-000: TypeScript-only monorepo for the MVP

- Status: Accepted
- Date: 2026-08-14

## Context

Yunjing's MVP (see `docs/MVP_PLAN.md`) generates React/TypeScript dashboard
code from versioned spec files, backed by a SQL query layer over Postgres and
DuckDB. Two stacks were considered:

1. TypeScript-only monorepo (Next.js studio, TS packages)
2. React/TS frontend + Python (FastAPI) backend

## Decision

**TypeScript-only monorepo (pnpm workspaces) for the MVP.**

Rationale:

- The output artifact is React/TS code. A same-language emitter can share
  types with the widget library and studio, and `tsc` on generated output is
  a test. Generated-code quality is a headline feature; the language seam of
  option 2 would sit exactly on top of it.
- One toolchain (build/test/CI/deploy) — significant velocity for a solo
  builder; simpler OSS onboarding (`npx yunjing`, no Python env).
- MVP data needs are fully covered by `pg` and `@duckdb/node-api`.
- Python's advantages (sqlglot, pandas/sklearn/Prophet) map to features
  deliberately cut from the MVP (advanced SQL transpilation, Phase-4 ML).

## Hedges (binding on future design)

1. The query layer stays behind a narrow interface —
   `compile(request) → SQL` and `execute(sql) → rows` — so a Python
   sqlglot-based compiler service can replace the TS compiler behind the same
   interface if/when dialect transpilation outgrows it.
2. Phase-4 ML (forecasting, anomaly detection) will be a **Python sidecar
   service**, not TS stats libraries. Do not port ML to JS.

## Consequences

- All spec schemas in Zod; types flow end-to-end without serialization
  boundaries in the MVP.
- CI must type-check and lint *generated* code, not just source.
- Revisit this ADR only via a superseding ADR if the compiler or ML
  requirements exceed the hedges above.
