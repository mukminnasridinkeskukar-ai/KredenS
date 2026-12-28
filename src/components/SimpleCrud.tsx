"use client";
import { useCallback, useEffect, useState } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { DataTable, type Column } from "./DataTable";
import { PageHeader, Button, Modal, Field, Input, Select, Textarea, ConfirmDialog, useToast, Spinner, Card } from "./ui";
import { getSupabase, dbErrorMessage } from "@/lib/supabase";

export type CrudFieldType = "text" | "number" | "date" | "datetime" | "textarea" | "select" | "checkbox";

export interface CrudField {
  key: string;
  label: string;
  type: CrudFieldType;
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
  colSpan?: boolean;
}

export interface SimpleCrudProps<T extends Record<string, any>> {
  title: string;
  subtitle?: string;
  table: string;
  orderBy?: string;
  columns: Column<T>[];
  fields: CrudField[];
  defaults: Record<string, unknown>;
  searchKeys?: string[];
  labelFn?: (row: T) => string;
  allowEdit?: boolean;
  allowDelete?: boolean;
  onDeleteMessage?: string;
  importable?: boolean;
  importFields?: { csv: string; key: string; label?: string; required?: boolean }[];
  importSample?: Record<string, string>;
  extraToolbar?: React.ReactNode;
  filterFn?: (rows: T[]) => T[];
}

export function SimpleCrud<T extends Record<string, any>>({
  title, subtitle, table, orderBy = "created_at", columns, fields, defaults,
  searchKeys, labelFn, allowEdit = true, allowDelete = true,
  onDeleteMessage, importable, importFields, importSample, extraToolbar, filterFn,
}: SimpleCrudProps<T>) {
  const { push } = useToast();
  const [rows, setRows] = useState<T[] | null>(null);
  const [modal, setModal] = useState<null | "add" | "edit">(null);
  const [current, setCurrent] = useState<T | null>(null);
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState<T | null>(null);
  const [importModal, setImportModal] = useState(false);
  const [importReport, setImportReport] = useState<{ ok: number; fail: number; dup: number; lines: string[] } | null>(null);
  const [importText, setImportText] = useState("");

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) { setRows([]); return; }
    const { data, error } = await sb.from(table).select("*").order(orderBy, { ascending: false }).limit(1000);
    if (error) { push(dbErrorMessage(error), "error"); setRows([]); return; }
    setRows((data as T[]) ?? []);
  }, [table, orderBy, push]);

  useEffect(() => { load(); }, [load]);

  function openAdd() { setCurrent(null); setForm({ ...defaults }); setModal("add"); }
  function openEdit(row: T) {
    const f: Record<string, unknown> = { ...(row as Record<string, unknown>) };
    // Konversi timestamptz (ISO UTC) → format lokal untuk input datetime-local
    for (const fd of fields) {
      if (fd.type === "datetime" && typeof f[fd.key] === "string" && f[fd.key]) {
        const d = new Date(f[fd.key] as string);
        const pad = (n: number) => String(n).padStart(2, "0");
        f[fd.key] = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      }
    }
    setCurrent(row);
    setForm(f as Record<string, string | boolean>);
    setModal("edit");
  }

  async function save() {
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const payload: Record<string, unknown> = {};
      for (const f of fields) {
        let v = form[f.key];
        if (f.type === "number") v = v === "" || v === null ? null : Number(v);
        if (f.type === "checkbox") v = !!v;
        if (f.type === "datetime" && typeof v === "string" && v) {
          // datetime-local tanpa zona waktu akan disimpan PostgREST sebagai UTC —
          // konversi eksplisit ke ISO dengan offset lokal (WITA +08:00) agar
          // jadwal tidak bergeser 8 jam.
          v = new Date(v).toISOString();
        }
        if ((v === "" || v === undefined) && f.type !== "checkbox") v = null;
        payload[f.key] = v;
      }
      if (modal === "add") {
        const { error } = await sb.from(table).insert(payload);
        if (error) { push(dbErrorMessage(error), "error"); return; }
        push("Data berhasil ditambahkan.");
      } else if (current) {
        const { error } = await sb.from(table).update(payload).eq("id", current.id);
        if (error) { push(dbErrorMessage(error), "error"); return; }
        push("Perubahan tersimpan (tercatat pada audit log).");
      }
      setModal(null);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function doDelete(row: T) {
    const sb = getSupabase()!;
    const { error } = await sb.from(table).delete().eq("id", row.id);
    if (error) { push(dbErrorMessage(error), "error"); return; }
    push("Data dihapus.");
    await load();
  }

  async function runImport() {
    if (!importFields) return;
    setImportReport(null);
    const { parseCsv } = await import("@/lib/utils");
    const parsed = parseCsv(importText);
    if (parsed.length < 2) { setImportReport({ ok: 0, fail: 0, dup: 0, lines: ["CSV kosong / hanya header."]}); return; }
    const header = parsed[0].map((h) => h.trim().toLowerCase());
    const colIdx: Record<string, number> = {};
    for (const f of importFields) colIdx[f.key] = header.indexOf(f.csv.toLowerCase());
    const sb = getSupabase()!;
    let ok = 0, fail = 0, dup = 0;
    const lines: string[] = [];
    // Ambil data existing SEKALI sebelum loop (sebelumnya: 1 query penuh per baris → O(n²))
    const { data: existingRows, error: dupErr } = await sb.from(table).select("*");
    if (dupErr) { setImportReport({ ok: 0, fail: 0, dup: 0, lines: [`GAGAL memuat data existing: ${dupErr.message}`] }); return; }
    const existing = (existingRows as Record<string, unknown>[]) ?? [];
    for (let i = 1; i < parsed.length; i++) {
      const row = parsed[i];
      const payload: Record<string, unknown> = {};
      let missing = "";
      for (const f of importFields) {
        const v = colIdx[f.key] >= 0 ? (row[colIdx[f.key]] ?? "").trim() : "";
        if (f.required && !v) missing = f.label ?? f.csv;
        payload[f.key] = v || null;
      }
      if (missing) { fail++; lines.push(`Baris ${i + 1} GAGAL: kolom ${missing} wajib diisi.`); continue; }
      const isDup = existing.some((e) =>
        importFields.every((f) => !payload[f.key] || String(e[f.key] ?? "") === String(payload[f.key])));
      if (isDup) { dup++; lines.push(`Baris ${i + 1} DUPLIKAT: sudah ada data serupa, dilewati.`); continue; }
      const { error } = await sb.from(table).insert(payload);
      if (error) { fail++; lines.push(`Baris ${i + 1} GAGAL: ${error.message}`); }
      else { ok++; existing.push(payload); lines.push(`Baris ${i + 1} BERHASIL.`); }
    }
    setImportReport({ ok, fail, dup, lines });
    await load();
  }

  if (rows === null) return <Spinner label="Memuat data..." />;

  const displayRows = filterFn ? filterFn(rows) : rows;
  const allCols: Column<T>[] = [...columns];
  if (allowEdit || allowDelete) {
    allCols.push({
      key: "__aksi", header: "Aksi",
      render: (row) => (
        <div className="flex gap-1">
          {allowEdit && <Button size="sm" variant="ghost" onClick={() => openEdit(row)} title="Ubah"><Pencil className="h-3.5 w-3.5" /></Button>}
          {allowDelete && <Button size="sm" variant="ghost" onClick={() => setConfirmDel(row)} title="Hapus"><Trash2 className="h-3.5 w-3.5 text-rose-500" /></Button>}
        </div>
      ),
    });
  }

  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} />
      <DataTable<T>
        columns={allCols}
        rows={displayRows}
        searchKeys={searchKeys}
        rowKey="id"
        emptyMessage="Belum ada data."
        toolbar={
          <>
            {extraToolbar}
            {importable && (
              <Button variant="outline" onClick={() => { setImportModal(true); setImportReport(null); setImportText(""); }}>
                Import CSV
              </Button>
            )}
            <Button onClick={openAdd}><Plus className="h-4 w-4" /> Tambah</Button>
          </>
        }
      />

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal === "add" ? `Tambah ${title}` : `Ubah — ${current && labelFn ? labelFn(current) : ""}`} wide>
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((f) => (
            <div key={f.key} className={f.colSpan || f.type === "textarea" ? "sm:col-span-2" : ""}>
              <Field label={f.label} required={f.required} hint={f.hint}>
                {f.type === "textarea" ? (
                  <Textarea value={String(form[f.key] ?? "")} onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))} />
                ) : f.type === "select" ? (
                  <Select value={String(form[f.key] ?? "")} onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}>
                    <option value="">- Pilih -</option>
                    {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </Select>
                ) : f.type === "checkbox" ? (
                  <label className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2">
                    <input type="checkbox" checked={!!form[f.key]} onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.checked }))} className="h-4 w-4 accent-teal-700" />
                    <span className="text-sm text-slate-600">Aktif</span>
                  </label>
                ) : (
                  <Input
                    type={f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "datetime" ? "datetime-local" : "text"}
                    value={String(form[f.key] ?? "")}
                    onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                  />
                )}
              </Field>
            </div>
          ))}
        </div>
        <Button className="mt-5 w-full" loading={busy} onClick={save}>Simpan</Button>
      </Modal>

      <ConfirmDialog
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        onConfirm={() => confirmDel && doDelete(confirmDel)}
        title="Hapus Data"
        message={onDeleteMessage ?? "Data akan dihapus permanen. Lanjutkan?"}
        danger
      />

      <Modal open={importModal} onClose={() => setImportModal(false)} title="Import Data Massal (CSV)" wide>
        {importFields && (
          <>
            <p className="mb-2 text-xs text-slate-500">
              Kolom CSV (header baris pertama, pemisah <b>;</b> atau <b>,</b>):{" "}
              <b>{importFields.map((f) => f.csv).join("; ")}</b>. Validasi duplikat otomatis; laporan berhasil/gagal/duplikat ditampilkan.
            </p>
            {importSample && (
              <p className="mb-2 rounded-lg bg-slate-50 p-2 font-mono text-[10px] text-slate-500">
                Contoh: {Object.values(importSample).join("; ")}
              </p>
            )}
            <Textarea className="min-h-[160px] font-mono text-xs" value={importText} onChange={(e) => setImportText(e.target.value)}
              placeholder="Tempel isi CSV di sini..." />
            <Button className="mt-3 w-full" onClick={runImport} loading={busy}>Proses Import</Button>
            {importReport && (
              <Card className="mt-4 p-4">
                <p className="text-sm font-bold text-[#0F2E4C]">
                  Laporan Import — <span className="text-emerald-600">Berhasil: {importReport.ok}</span> •{" "}
                  <span className="text-rose-600">Gagal: {importReport.fail}</span> •{" "}
                  <span className="text-amber-600">Duplikat: {importReport.dup}</span>
                </p>
                <div className="mt-2 max-h-48 overflow-y-auto rounded-lg bg-slate-50 p-2 font-mono text-[10px] text-slate-600">
                  {importReport.lines.map((l, i) => <p key={i}>{l}</p>)}
                </div>
              </Card>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
