# ADR-002: Dashboard spec format

- Status: Accepted
- Date: 2026-08-17

## Context

The dashboard spec is the second source-of-truth file (after the semantic
layer, ADR-001). Both the studio GUI and the code editor mutate it; codegen
consumes it. Most conventions are inherited from ADR-001: YAML canonical,
comment-preserving Document edits, `version:` + `meta:` bags, Zod as the
single validator with a generated JSON Schema.

## Decision

One file per dashboard: `<name>.dashboard.yaml`.

```yaml
version: 1
title: Demo SaaS Overview
semantic_layer: ./semantic.yunjing.yaml   # relative path to the layer file

widgets:
  revenue_kpi:
    type: kpi
    title: Total revenue
    position: { x: 0, y: 0, w: 3, h: 2 }
    metric: orders.revenue                # qualified names only — never SQL

  revenue_by_month:
    type: chart
    kind: line
    title: Revenue by month
    position: { x: 3, y: 0, w: 9, h: 4 }
    x: orders.order_month
    metrics: [orders.revenue]

  revenue_by_plan:
    type: table
    title: Revenue by plan
    position: { x: 0, y: 2, w: 3, h: 4 }
    dimensions: [users.plan]
    metrics: [orders.revenue, orders.order_count]
```

Key choices:

1. **Widgets are declarative; queries are derived.** A widget names metrics
   and dimensions; the query request (`@yunjing/query` shape) is derived
   mechanically (kpi → ungrouped metric; chart → metrics grouped by `x`;
   table → metrics grouped by `dimensions`). Users never write queries, and
   raw SQL is structurally impossible in this file (AGENTS.md hard rule).
2. **Layout is a 12-column grid** with `position: {x, y, w, h}` in cell
   units. Simple for the GUI's drag model, deterministic for codegen
   (CSS grid), no free-form pixel coordinates to diff badly.
3. **Formats and labels default from the semantic layer** (a metric's
   `format`/`description` follow it everywhere) and can be overridden per
   widget. Definitions stay DRY; display stays customizable.
4. **Cross-file validation**: loading a dashboard against a layer verifies
   every referenced metric/dimension exists. Same line-anchored error
   reporting as ADR-001.
5. Widget names are snake_case identifiers (stable React component names and
   query keys in generated code).

## Consequences

- `@yunjing/core` owns the dashboard schema, loader, and cross-validation.
- `@yunjing/codegen` consumes `(layer, dashboard)` and derives queries; it
  never parses SQL.
- Filters (MVP: single optional date-range/equality filter per dashboard) can
  be added under a `filters:` key later without breaking `version: 1` — the
  schema tolerates additive optional keys.
