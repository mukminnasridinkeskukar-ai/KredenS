"use client";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number;
  className?: string;
}

export function DataTable<T extends Record<string, any>>({
  columns, rows, searchKeys, pageSize = 10, emptyMessage = "Tidak ada data.", rowKey = "id",
  toolbar, onFilteredChange,
}: {
  columns: Column<T>[];
  rows: T[];
  searchKeys?: (keyof T)[];
  pageSize?: number;
  emptyMessage?: string;
  rowKey?: string;
  toolbar?: React.ReactNode;
  /** Dipanggil setiap hasil pencarian/sort berubah — dipakai Export/Print. */
  onFilteredChange?: (rows: T[]) => void;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<1 | -1>(1);

  // deferred search: input tetap responsif; pemfilteran besar tidak memblok ketikan
  const deferredQ = useDeferredValue(q);
  const filtered = useMemo(() => {
    let out = rows;
    if (deferredQ && searchKeys?.length) {
      const needle = deferredQ.toLowerCase();
      out = out.filter((r) => searchKeys.some((k) => String(r[k] ?? "").toLowerCase().includes(needle)));
    }
    if (sortKey) {
      const col = columns.find((c) => c.key === sortKey);
      if (col?.sortValue) {
        out = [...out].sort((a, b) => {
          const av = col.sortValue!(a); const bv = col.sortValue!(b);
          if (av < bv) return -1 * sortDir;
          if (av > bv) return 1 * sortDir;
          return 0;
        });
      }
    }
    return out;
  }, [rows, q, searchKeys, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const curPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((curPage - 1) * pageSize, curPage * pageSize);

  useEffect(() => {
    if (onFilteredChange) onFilteredChange(filtered);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered]);

  return (
    <div>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {searchKeys?.length ? (
          <div className="relative max-w-xs w-full">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1); }}
              placeholder="Cari data..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>
        ) : <div />}
        {toolbar && <div className="flex flex-wrap items-center gap-2">{toolbar}</div>}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={cn("px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-slate-500 whitespace-nowrap", c.className)}>
                  {c.sortValue ? (
                    <button
                      className="inline-flex items-center gap-1 hover:text-teal-700"
                      onClick={() => {
                        if (sortKey === c.key) setSortDir((d) => (d === 1 ? -1 : 1));
                        else { setSortKey(c.key); setSortDir(1); }
                      }}
                    >
                      {c.header} <ArrowUpDown className="h-3 w-3 opacity-50" />
                    </button>
                  ) : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {pageRows.length === 0 ? (
              <tr><td colSpan={columns.length} className="px-3 py-10 text-center text-sm text-slate-400">{emptyMessage}</td></tr>
            ) : (
              pageRows.map((row) => (
                <tr key={row[rowKey]} className="hover:bg-teal-50/40">
                  {columns.map((c) => (
                    <td key={c.key} className={cn("px-3 py-2.5 text-slate-700", c.className)}>
                      {c.render ? c.render(row) : String(row[c.key] ?? "-")}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > pageSize && (
        <div className="mt-3 flex items-center justify-between text-sm text-slate-500">
          <span>
            Menampilkan {((curPage - 1) * pageSize) + 1}-{Math.min(curPage * pageSize, filtered.length)} dari {filtered.length} data
          </span>
          <div className="flex items-center gap-1">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={curPage <= 1}
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 text-xs">Halaman {curPage}/{totalPages}</span>
            <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={curPage >= totalPages}
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
