import { useState } from "react";
import { Table } from "lucide-react";

interface Column<T> {
  header: string;
  align?: "left" | "right";
  render: (row: T) => string;
}

interface AccessibleChartTableProps<T> {
  caption: string;
  summaryText: string;
  rows: T[];
  columns: Array<Column<T>>;
}

/**
 * Provides an always-available screen-reader summary plus a keyboard-toggleable
 * tabular view for every Recharts visualization so assistive technology users
 * can inspect exact numeric values.
 */
export function AccessibleChartTable<T>({
  caption,
  summaryText,
  rows,
  columns,
}: AccessibleChartTableProps<T>) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="space-y-2 pt-1">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#595959]">
        <p>{summaryText}</p>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-[#F8F9FB] px-2 py-1 font-medium text-[#171717] hover:bg-[#F3F4F6] cursor-pointer"
        >
          <Table className="h-3 w-3" aria-hidden="true" />
          {expanded ? "Hide data table" : "View data table"}
        </button>
      </div>

      {expanded && (
        <div className="overflow-x-auto rounded border border-[#E5E7EB]">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F8F9FB] text-[#595959]">
                {columns.map((col) => (
                  <th
                    key={col.header}
                    scope="col"
                    className={`px-2.5 py-1.5 font-medium ${col.align === "right" ? "text-right" : "text-left"}`}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] bg-white">
              {rows.map((row, idx) => (
                <tr key={idx}>
                  {columns.map((col) => (
                    <td
                      key={col.header}
                      className={`px-2.5 py-1.5 text-[#171717] ${col.align === "right" ? "text-right" : "text-left"}`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
