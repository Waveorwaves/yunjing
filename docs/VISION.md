# Yunjing (云镜) — Vision

> **Cloud Mirror**: a mirror that reflects your data, faithfully.

## One-liner

An open-source, developer-first analytics platform where a **versioned semantic
layer** makes LLM-generated dashboards *correct by construction*, and every
dashboard is **real code in your repo** — editable through a GUI or a code
editor, both views of the same source of truth.

## The problem

- "Chat with your data" tools guess at what `col_amt_3` means and lose user
  trust after the second wrong number.
- BI incumbents (Tableau, Power BI, Metabase, Superset) lock dashboards inside
  their own hosted artifact — you can't own, version, review, or embed them as
  first-class code.
- Screenshot-to-code tools (v0, Lovable) generate pretty layouts bound to fake
  data; all the real work (data binding, permissions, correctness) remains.

## The bet (in priority order)

1. **The semantic layer is the product, not the dashboards.**
   Metric definitions, joins, and business logic live in a versioned,
   human-and-LLM-readable file. LLMs compose from *verified* definitions
   instead of guessing — that is the trust moat.
2. **Output is code you own.** Dashboards are React components + query
   definitions in the user's repo: embeddable in their product, reviewed in
   PRs, never trapped in our database.
3. **GUI ↔ code bidirectionality.** A drag in the GUI produces a clean,
   human-readable diff; a code edit reflects instantly in the GUI.
4. **LLM dashboard generation is the demo, not the moat.** Introspect schema →
   LLM drafts the semantic layer → human confirms → dashboards get proposed
   and generated on a foundation that makes them right.

## Who it's for

Primary: **developers adding analytics to their own product** (embedded
analytics) or to their team's internal tooling. Not enterprise BI buyers, not
Excel analysts (at least not first).

## What we are NOT

- **Not an ETL tool.** We sit on top of data that is already SQL-queryable.
  Multi-source? Land it in a warehouse first (industry-standard answer).
- **Not an ML training platform.** Later, we ship *canned* ML on top of
  defined metrics (anomaly detection, forecasting) — never custom training infra.
- **Not another hosted BI SaaS-first play.** Open-source core, code-ownership
  first; hosting can come later as a business model.

## Roadmap (resolution decreases with distance)

| Phase | What | Why |
|---|---|---|
| **1. MVP** (detailed in `MVP_PLAN.md`) | Semantic layer + dashboards-as-code + GUI↔code editing, Postgres + DuckDB | The product |
| 2 | LLM onboarding wizard (schema introspection → drafted semantic layer) + LLM dashboard proposals | The marketing |
| 3 | Embedded analytics hardening: multi-tenant row-level security, theming, design-system-constrained output | The wedge into paying users |
| 4 | Anomaly detection + forecasting on metrics, schema-drift detection | The retention features |
| 5 | More connectors (Snowflake, BigQuery, ClickHouse), maybe DuckDB `ATTACH` federation | Breadth |

## Long-range guardrails (check every MVP decision against these)

- The semantic layer format must be expressive enough to later carry:
  permissions/row-level security, metric-level ML annotations (forecastable,
  anomaly-monitored), and provenance metadata. Design it extensible from day 1.
- Generated dashboard code must never depend on a Yunjing runtime server to
  merely *render* — the query layer is the only server-side dependency.
- Everything an LLM writes, a human can read and diff.
