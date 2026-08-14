# Yunjing (云镜)

> **Cloud Mirror** — a mirror that reflects your data, faithfully.

Open-source, developer-first analytics: a **versioned semantic layer** that
makes LLM-generated dashboards correct by construction, with every dashboard
emitted as **real React code in your repo** — editable via GUI or code, both
views of the same source of truth.

**Status: early scaffolding (pre-MVP).**

- Vision: [`docs/VISION.md`](docs/VISION.md)
- MVP plan: [`docs/MVP_PLAN.md`](docs/MVP_PLAN.md)
- Decisions: [`docs/adr/`](docs/adr/)

## Development

```sh
pnpm install
pnpm build && pnpm lint && pnpm test
```

## Layout

| Path | Purpose |
|---|---|
| `packages/core` | Semantic layer: schema types, parser, validator |
| `packages/query` | Compiles metric requests → SQL; executes |
| `packages/connectors` | Postgres, DuckDB (CSV/Parquet via DuckDB) |
| `packages/codegen` | Dashboard spec → React components |
| `packages/ui` | Widget library (charts, tables, KPI cards) |
| `apps/studio` | GUI editor + live preview (lands in M5) |
