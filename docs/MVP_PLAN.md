# Yunjing MVP — Detailed Plan

> **Status: MVP complete (M0–M6).** This document is the frozen record of
> what was in scope for the MVP and what was deliberately cut. Phase 2
> planning lives in a separate doc (`docs/PHASE2_PLAN.md`) so this plan
> stays a faithful snapshot of the MVP decision, not a living document.

Goal: a developer can point Yunjing at a Postgres DB or a CSV/Parquet file,
define (or confirm) a semantic layer, build a dashboard visually or in code,
and end up with **runnable React dashboard code + query definitions in their
own repo** with numbers that are correct by construction.

Out of scope for MVP: LLM onboarding wizard, embedded auth/RLS, ML features,
warehouses other than Postgres/DuckDB, hosting.

---

## Stack decision (and why)

**TypeScript monorepo, pnpm workspaces.**

- The output artifact is React code → the whole toolchain being TS keeps
  generation, type-checking of generated code, and the GUI in one world.
- DuckDB has first-class Node bindings (`@duckdb/node-api`); `pg` covers
  Postgres. No Python needed until ML phase (and even then, likely a sidecar).
- Next.js for the studio app (GUI editor + preview). Vite for the generated
  dashboard starter template (lighter, more portable for users embedding it).

```
yunjing/
├─ docs/                       # this plan, vision, ADRs
├─ packages/
│  ├─ core/                    # semantic layer: schema types, parser, validator
│  ├─ query/                   # compiles metric requests → SQL (per dialect), executes
│  ├─ connectors/              # postgres, duckdb (one interface: "accepts SQL")
│  ├─ codegen/                 # dashboard spec → React components (the emitter)
│  └─ ui/                      # widget component library (chart, table, KPI card)
├─ apps/
│  └─ studio/                  # Next.js: GUI editor, code editor, live preview
└─ examples/
   └─ demo/                    # sample dataset + generated dashboard (dogfood)
```

---

## The three core artifacts (all files, all versionable)

1. **Semantic layer file** — `semantic.yunjing.yaml` (final format = ADR-001)
   - models (tables/views), dimensions, metrics (name, sql, description,
     format), joins, defaults
   - extensibility: every entity allows a `meta:` bag for future
     permissions/ML annotations
2. **Dashboard spec** — `*.dashboard.yaml` — layout grid, widgets, each widget
   references *metrics/dimensions by name only* (never raw SQL)
3. **Generated code** — React components emitted from (2), importing from
   `@yunjing/ui`, fetching through the query layer. Regenerable; user-owned.

**Key invariant:** GUI edits and code-editor edits both mutate the *spec*
files; generated React is a build artifact of the spec. This makes GUI↔code
bidirectionality tractable for MVP (both edit YAML) while still delivering
"real code in your repo." Direct hand-editing of generated components is a
post-MVP problem (ejection story).

---

## Milestones

### M0 — Foundation (repo + ADRs)
- [ ] pnpm monorepo scaffold, TS config, lint, vitest, CI
- [ ] **ADR-001: semantic layer file format** ← hardest-to-change decision;
      write the ADR before code. Draft in `docs/adr/001-semantic-layer.md`
- [ ] ADR-002: dashboard spec format
- Exit: `pnpm build && pnpm test` green on empty packages

### M1 — Semantic layer core (`packages/core`)
- [ ] Zod schemas for semantic layer + dashboard spec (types come free)
- [ ] Parser/validator with human-readable errors (line numbers)
- [ ] Golden-file tests: valid/invalid example files
- Exit: can load, validate, and round-trip the demo semantic layer

### M2 — Query engine (`packages/query` + `connectors`)
- [ ] Connector interface: `query(sql) → rows`, `introspect() → schema`
- [ ] DuckDB connector (also handles CSV/Parquet in place — demo path)
- [ ] Postgres connector
- [ ] Compiler: `{metrics, dimensions, filters, limit}` → SQL
      (start naive: single model + declared joins; no fan-out handling yet —
      document the limitation)
- [ ] Snapshot tests on compiled SQL + result tests against demo DuckDB db
- Exit: `getMetric("revenue", by: "month")` returns correct rows from demo data

### M3 — Widget library (`packages/ui`)
- [ ] KPI card, line/bar chart (recharts or observable-plot — decide by
      bundle size, since users embed this), data table
- [ ] All widgets take `{spec, data}` props; zero fetching inside (portability)
- Exit: Storybook (or simple gallery page) renders all widgets from fixtures

### M4 — Codegen (`packages/codegen`)
- [ ] Dashboard spec → React page: grid layout + widget instances + typed
      data-fetch hooks calling the query layer
- [ ] Emit into a Vite starter template; output must pass `tsc` + `eslint`
      (test this in CI — generated-code quality is a headline feature)
- Exit: `yunjing generate demo.dashboard.yaml` → `pnpm dev` in output runs

### M5 — Studio (`apps/studio`)
- [ ] Connect screen: Postgres URL or file drop (→ DuckDB)
- [ ] Semantic layer editor: code pane (Monaco, YAML) with validation
      squiggles; simple form view for metrics (GUI side of bidirectionality)
- [ ] Dashboard editor: drag-grid canvas + widget config panel ↔ Monaco pane
      on the spec YAML; edits in either reflect in the other (shared store,
      spec is the single source of truth)
- [ ] Live preview running real queries
- [ ] "Export" button → runs codegen into a target directory
- Exit: full loop — connect demo CSV → tweak a metric → drag two widgets →
  preview correct numbers → export → generated app runs standalone

### M6 — Dogfood + polish
- [ ] Build `examples/demo` end-to-end with a realistic dataset (e.g. a SaaS
      orders/users dataset) using only the studio
- [ ] README with 5-minute quickstart; record friction, fix top 5 issues
- Exit: a stranger can go from `git clone` to rendered dashboard in <15 min

---

## Deliberate MVP cuts (do not sneak these in)

- No LLM features (the wizard lands in Phase 2 *on top of* introspection —
  but `introspect()` in M2 is designed with that consumer in mind)
- No auth, no multi-user, no hosting
- No cross-source joins, no NoSQL, no REST-API sources
- No hand-edit-generated-code sync (spec is the only editable surface)
- No dashboard filters UI beyond a basic date-range (one filter type, done well)

## Risks & mitigations

| Risk | Mitigation |
|---|---|
| SQL compiler correctness (joins, fan-out double-counting) | Constrain M2 scope: single-model + explicit joins; snapshot + result tests; document limits |
| GUI↔code sync complexity explodes | Spec-as-single-source-of-truth (both surfaces edit YAML); defer generated-code sync |
| Semantic format needs breaking change later | ADR-001 review against VISION guardrails; `version:` field + `meta:` bags from day 1 |
| Widget lib bloat | 3 widgets only; charts behind one wrapper component so the lib can be swapped |

## First working session

1. M0 scaffold
2. Write ADR-001 (semantic layer format) — worth a dedicated deep session
3. M1 with a hand-written `examples/demo/semantic.yunjing.yaml`
