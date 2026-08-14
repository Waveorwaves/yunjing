# ADR-001: Semantic layer file format

- Status: Accepted
- Date: 2026-08-14

## Context

The semantic layer file is Yunjing's central API: authored by humans, drafted
by LLMs (Phase 2 wizard), read by the query compiler, and **edited
programmatically by the studio GUI** (bidirectionality). It must be:

1. Human-readable and diff-friendly (PR review is a core workflow)
2. LLM-writable with low syntax-error rates
3. Round-trippable by the GUI *without destroying comments/ordering*
4. Statically validatable with precise, line-anchored errors
5. Extensible without breaking changes (`version:`, `meta:` bags)

Demo scenario used throughout: a SaaS app with `users` and `orders` tables in
Postgres/DuckDB; metrics like `revenue` and `active_users`.

---

## Candidate A — YAML (canonical), dbt/Lightdash lineage

```yaml
# semantic.yunjing.yaml
version: 1
source: postgres            # connection defined elsewhere (env/connections file)

models:
  users:
    table: public.users
    primary_key: id
    dimensions:
      signup_date: { column: created_at, type: time }
      plan:        { column: plan, type: string }
    metrics:
      active_users:
        sql: count(distinct ${users.id})
        filters: [ "${users.status} = 'active'" ]
        description: Users with status active
        format: number

  orders:
    table: public.orders
    primary_key: id
    joins:
      users: { on: "${orders.user_id} = ${users.id}", type: many_to_one }
    dimensions:
      order_month: { column: created_at, type: time, granularity: month }
      status:      { column: status, type: string }
    metrics:
      revenue:
        sql: sum(${orders.amount_cents}) / 100.0
        filters: [ "${orders.status} = 'completed'" ]
        description: Completed order revenue in dollars
        format: currency_usd
        meta: {}          # future: permissions, ML annotations
```

- Pros: best diff/PR ergonomics; LLMs are heavily trained on dbt-style YAML;
  the `yaml` npm package's Document API supports **comment- and
  order-preserving programmatic edits** (solves GUI round-trip); trivially
  language-agnostic (Python sidecar in Phase 4 reads it directly).
- Cons: no autocomplete while hand-editing unless we ship a JSON Schema
  (we can generate one from Zod — cheap); YAML footguns (implicit typing)
  mitigated by strict schema validation.

## Candidate B — TypeScript-native (config-as-code)

```ts
// semantic.yunjing.ts
import { defineModel, metric, dimension } from "@yunjing/core";

export const orders = defineModel("orders", {
  table: "public.orders",
  primaryKey: "id",
  joins: { users: { on: (o, u) => sql`${o.user_id} = ${u.id}`, type: "many_to_one" } },
  dimensions: {
    order_month: dimension.time("created_at", { granularity: "month" }),
    status: dimension.string("status"),
  },
  metrics: {
    revenue: metric({
      sql: (o) => sql`sum(${o.amount_cents}) / 100.0`,
      filters: [(o) => sql`${o.status} = 'completed'`],
      format: "currency_usd",
    }),
  },
});
```

- Pros: full autocomplete + type-checking while authoring; invalid references
  fail at compile time.
- Cons: **GUI round-trip requires AST rewriting (ts-morph) — high complexity,
  fragile with arbitrary user code**; must *execute* user code to read the
  spec (sandboxing, slower validation); non-TS consumers (Python sidecar,
  Phase 4) can't read it without invoking Node; LLM edits to code files have
  higher structural-error rates than YAML edits.

## Candidate C — JSON (canonical) + generated types

Same shape as A but JSON. Pros: perfect programmatic round-trip. Cons: no
comments (dealbreaker — descriptions/annotations are first-class in a
semantic layer), poor hand-editing UX, noisy diffs. Rejected quickly.

---

## Decision (proposed)

**Candidate A: YAML canonical**, with these hardenings:

1. Zod schema in `@yunjing/core` is the single validator; a JSON Schema is
   generated from it and shipped for editor autocomplete
   (`yaml-language-server` directive at file top).
2. GUI edits go through the `yaml` Document API (comment/order preserving);
   round-trip stability is CI-tested (parse → edit → serialize → diff).
3. `${model.column}` reference syntax (dbt/Lightdash convention) — resolvable
   without executing anything, familiar to LLMs.
4. Every entity accepts optional `meta: {}` (opaque bag) and the file carries
   `version: 1`; unknown top-level keys warn, unknown `meta` keys never error.
5. Dashboard specs (ADR-002) follow the same conventions.

Candidate B is not discarded forever: a typed TS *authoring* wrapper that
compiles down to the canonical YAML could ship later as sugar. The canonical
on-disk format stays YAML.

## Consequences

- `packages/core` owns: Zod schemas, YAML load/validate with line-anchored
  errors, reference resolver (`${...}`), JSON Schema generation.
- The studio never re-serializes from the object model; it always mutates the
  YAML Document to preserve human formatting.
- Cross-language readers (future Python sidecar) parse the YAML + JSON Schema
  directly; no Node dependency.
