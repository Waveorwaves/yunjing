import { formatValue } from "./format.js";
import type { Row, ValueFormat } from "./types.js";

export interface TableColumnSpec {
  /** Row key, e.g. "users.plan" or "orders.revenue". */
  key: string;
  label: string;
  format?: ValueFormat;
}

export interface DataTableSpec {
  title?: string;
  columns: TableColumnSpec[];
}

export interface DataTableProps {
  spec: DataTableSpec;
  data: Row[];
}

export function DataTable({ spec, data }: DataTableProps) {
  return (
    <div className="yj-table" data-widget="table">
      {spec.title ? <div className="yj-table-title">{spec.title}</div> : null}
      <table>
        <thead>
          <tr>
            {spec.columns.map((c) => (
              <th key={c.key}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, i) => (
            <tr key={i}>
              {spec.columns.map((c) => (
                <td key={c.key}>
                  {c.format
                    ? formatValue(row[c.key], c.format)
                    : String(row[c.key] ?? "–")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
