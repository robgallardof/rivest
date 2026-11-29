import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDownToLine, ArrowUpDown, Copy, Search } from "lucide-react";
import { toCsv, type JsonTableData } from "../lib/json-table";

export default function JsonTable({
  data,
  onCopy,
}: {
  data: JsonTableData;
  onCopy: (text: string) => void;
}) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<{ column: string; dir: "asc" | "desc" } | null>(null);

  const visibleRows = useMemo(() => {
    const query = filter.trim().toLowerCase();
    const filtered = query
      ? data.rows.filter((row) =>
          data.columns.some((col) => (row[col] ?? "").toLowerCase().includes(query)),
        )
      : data.rows;

    if (!sort) return filtered;
    const { column, dir } = sort;
    const factor = dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const av = a[column] ?? "";
      const bv = b[column] ?? "";
      const an = Number(av);
      const bn = Number(bv);
      if (av !== "" && bv !== "" && Number.isFinite(an) && Number.isFinite(bn)) {
        return (an - bn) * factor;
      }
      return av.localeCompare(bv) * factor;
    });
  }, [data, filter, sort]);

  function exportCsv() {
    const csv = toCsv(data.columns, visibleRows);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "rivest-response.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="json-table-view">
      <div className="json-table-toolbar">
        <label className="json-table-search">
          <Search size={14} aria-hidden="true" />
          <input
            value={filter}
            placeholder={t("tableFilter")}
            aria-label={t("tableFilter")}
            onChange={(event) => setFilter(event.target.value)}
          />
        </label>
        <span className="muted small">
          {t("tableCount", { shown: visibleRows.length, total: data.totalRows })}
        </span>
        <button type="button" className="text-button action-button" onClick={exportCsv}>
          <ArrowDownToLine size={14} />
          {t("exportCsv")}
        </button>
      </div>
      <div className="json-table-scroll">
        <table className="json-table">
          <thead>
            <tr>
              {data.columns.map((column) => {
                const active = sort?.column === column;
                return (
                  <th
                    key={column}
                    aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                  >
                    <button
                      type="button"
                      className={`table-sort-btn ${active ? "active" : ""}`}
                      onClick={() =>
                        setSort((prev) =>
                          prev?.column === column
                            ? prev.dir === "asc"
                              ? { column, dir: "desc" }
                              : null
                            : { column, dir: "asc" },
                        )
                      }
                    >
                      <span>{column}</span>
                      <ArrowUpDown size={12} aria-hidden="true" />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={data.columns.length} className="muted">
                  {t("noResults")}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {data.columns.map((column) => {
                    const value = row[column] ?? "";
                    return (
                      <td key={column}>
                        <div className="json-table-cell">
                          <span title={value}>{value}</span>
                          {value && (
                            <button
                              type="button"
                              className="icon-button table-copy-btn"
                              aria-label={`${t("copy")} ${column}`}
                              onClick={() => onCopy(value)}
                            >
                              <Copy size={12} />
                            </button>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
