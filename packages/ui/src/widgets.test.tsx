import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Chart } from "./Chart.js";
import { DataTable } from "./DataTable.js";
import { formatValue } from "./format.js";
import { KpiCard } from "./KpiCard.js";
import type { Row } from "./types.js";

// Fixtures mirror @yunjing/query output: qualified keys, Date/bigint values.
const monthly: Row[] = [
  { "orders.order_month": new Date("2024-01-01"), "orders.revenue": 75 },
  { "orders.order_month": new Date("2024-02-01"), "orders.revenue": 10 },
];
const byPlan: Row[] = [
  { "users.plan": "pro", "orders.revenue": 75, "orders.order_count": 3n },
  { "users.plan": "free", "orders.revenue": 10, "orders.order_count": 1n },
];

describe("formatValue", () => {
  it("formats numbers, currency, percent, bigint, null, Date", () => {
    expect(formatValue(1234.567)).toBe("1,234.57");
    expect(formatValue(75, "currency_usd")).toBe("$75.00");
    expect(formatValue(0.123, "percent")).toBe("12.3%");
    expect(formatValue(3n)).toBe("3");
    expect(formatValue(null)).toBe("–");
    expect(formatValue(new Date("2024-01-01"))).toBe("2024-01-01");
  });
});

describe("KpiCard", () => {
  it("renders a formatted single value", () => {
    const html = renderToStaticMarkup(
      <KpiCard
        spec={{ title: "Revenue", metric: "orders.revenue", format: "currency_usd" }}
        data={[{ "orders.revenue": 85 }]}
      />,
    );
    expect(html).toContain("Revenue");
    expect(html).toContain("$85.00");
  });

  it("renders a placeholder for empty data", () => {
    const html = renderToStaticMarkup(
      <KpiCard spec={{ title: "Revenue", metric: "orders.revenue" }} data={[]} />,
    );
    expect(html).toContain("–");
  });
});

describe("DataTable", () => {
  it("renders headers and formatted cells", () => {
    const html = renderToStaticMarkup(
      <DataTable
        spec={{
          title: "By plan",
          columns: [
            { key: "users.plan", label: "Plan" },
            { key: "orders.revenue", label: "Revenue", format: "currency_usd" },
            { key: "orders.order_count", label: "Orders", format: "number" },
          ],
        }}
        data={byPlan}
      />,
    );
    expect(html).toContain("<th>Plan</th>");
    expect(html).toContain("$75.00");
    expect(html).toContain("pro");
  });
});

describe("Chart", () => {
  it("renders line and bar containers from spec", () => {
    for (const kind of ["line", "bar"] as const) {
      const html = renderToStaticMarkup(
        <Chart
          spec={{
            kind,
            title: "Monthly revenue",
            x: "orders.order_month",
            series: [{ key: "orders.revenue" }],
            format: "currency_usd",
          }}
          data={monthly}
        />,
      );
      expect(html).toContain(`data-widget="chart-${kind}"`);
      expect(html).toContain("Monthly revenue");
    }
  });
});
