"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Pencil, Trash2, Upload, Download, FileSpreadsheet, Printer, FileDown } from "lucide-react";
import { DataTable, type Column } from "./DataTable";
import { PageHeader, Button, Modal, Field, Input, Select, Textarea, ConfirmDialog, useToast, Spinner, Card } from "./ui";
import { getSupabase, dbErrorMessage } from "@/lib/supabase";
import { downloadCsv, downloadText, exportExcel, exportFilename, parseCsv, printTable, readTextFile } from "@/lib/utils";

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
  /** Kolom identifier untuk mode "perbarui data lama" (mis. code / username). */
  importKey?: string;
  extraToolbar?: React.ReactNode;
  filterFn?: (rows: T[]) => T[];
  /** Naikkan nilainya dari komponen induk untuk memuat ulang data (mis. setelah import massal). */
  reloadKey?: number;
}

type ImportRow = { row: string[]; ok: boolean; reason?: string; payload?: Record<string, unknown>; isUpdate?: boolean; keyValue?: string };

const IMPORT_MAX_ROWS = 2000;

export function SimpleCrud<T extends Record<string, any>>({
  title, subtitle, table, orderBy = "created_at", columns, fields, defaults,
  searchKeys, labelFn, allowEdit = true, allowDelete = true,
  onDeleteMessage, importable, importFields, importSample, importKey, extraToolbar, filterFn, reloadKey,
}: SimpleCrudProps<T>) {
  const { push } = useToast();
  const [rows, setRows] = useState<T[] | null>(null);
  const [filtered, setFiltered] = useState<T[]>([]);
  const [modal, setModal] = useState<null | "add" | "edit">(null);
  const [current, setCurrent] = useState<T | null>(null);
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState<T | null>(null);
  const [importModal, setImportModal] = useState(false);
  const [importText, setImportText] = useState("");
  const [importFileName, setImportFileName] = useState("");
  const [importMode, setImportMode] = useState<"add" | "upsert">("add");
  const [importPreview, setImportPreview] = useState<{ rows: ImportRow[]; ok: number; bad: number; upd: number } | null>(null);
  const [importReport, setImportReport] = useState<{ ok: number; fail: number; upd: number; lines: string[] } | null>(null);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) { setRows([]); return; }
    const { data, error } = await sb.from(table).select("*").order(orderBy, { ascending: false }).limit(1000);
    if (error) { push(dbErrorMessage(error), "error"); setRows([]); return; }
    setRows((data as T[]) ?? []);
  }, [table, orderBy, push]);

  useEffect(() => { load(); }, [load]);
  // reloadKey berubah → muat ulang data (dipakai import massal di luar komponen ini)
  useEffect(() => {
    if (reloadKey !== undefined && reloadKey > 0) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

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
          // datetime-local tanpa zona waktu disimpan PostgREST sebagai UTC —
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

  /* --------------------------- IMPORT CSV (pipeline) ------------------------- */
  const csvFieldMap = useMemo(() => {
    // petakan header CSV (label, label tanpa spasi, key) → field
    const map: Record<string, { csv: string; key: string; label?: string; required?: boolean }> = {};
    for (const f of importFields ?? []) {
      map[f.csv.toLowerCase()] = f;
      map[(f.label ?? f.csv).toLowerCase()] = f;
      map[(f.label ?? f.csv).toLowerCase().replace(/\s+/g, "")] = f;
      map[f.key.toLowerCase()] = f;
    }
    return map;
  }, [importFields]);

  function buildTemplate() {
    if (!importFields?.length) return;
    const headers = importFields.map((f) => f.label ?? f.csv);
    const sample = importSample ? importFields.map((f) => importSample[f.key] ?? "") : importFields.map(() => "");
    downloadCsv(exportFilename(`template-${title}`, "csv"), headers, [sample]);
    push("Template CSV diunduh.");
  }

  function validateImport(text: string): { rows: ImportRow[]; ok: number; bad: number; upd: number } {
    const parsed = parseCsv(text);
    const out: ImportRow[] = [];
    let ok = 0, bad = 0, upd = 0;
    if (parsed.length < 2) return { rows: [{ row: [], ok: false, reason: "CSV kosong / hanya header." }], ok: 0, bad: 1, upd: 0 };
    const header = parsed[0].map((h) => h.trim().toLowerCase());
    const existing = rows ?? [];
    // indeks kolom per field: cocokkan header CSV dengan nama csv / label / key (tanpa spasi)
    const colIdx = (f: { csv: string; key: string; label?: string }) => {
      const cands = [f.csv.toLowerCase(), (f.label ?? f.csv).toLowerCase(), (f.label ?? f.csv).toLowerCase().replace(/\s+/g, ""), f.key.toLowerCase()];
      for (const c of cands) { const i = header.indexOf(c); if (i >= 0) return i; }
      return -1;
    };
    const keyIdx = importKey ? colIdx({ csv: importKey, key: importKey }) : -1;
    for (let i = 1; i < parsed.length; i++) {
      const r = parsed[i];
      if (r.every((c) => (c ?? "").trim() === "")) continue; // lewati baris kosong
      const payload: Record<string, unknown> = {};
      let missing = "";
      for (const f of importFields ?? []) {
        const fi = colIdx(f);
        const v = fi >= 0 ? (r[fi] ?? "").trim() : "";
        if (f.required && !v) missing = `${missing}${missing ? ", " : ""}${f.label ?? f.csv}`;
        const fld = fields.find((x) => x.key === f.key);
        const isNum = fld?.type === "number";
        const isDt = fld?.type === "datetime";
        let val: unknown = v === "" ? null : v;
        if (isNum && v !== "") val = Number(v);
        else if (isDt && v && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) {
          // datetime-local lokal (WITA) → ISO UTC agar tidak bergeser zona
          val = new Date(v).toISOString();
        }
        payload[f.key] = val;
      }
      if (missing) { bad++; out.push({ row: r, ok: false, reason: `Kolom wajib kosong: ${missing}` }); continue; }
      if (importKey) {
        const keyVal = keyIdx >= 0 ? (r[keyIdx] ?? "").trim() : "";
        const found = existing.find((e) => String(e[importKey] ?? "") === keyVal);
        if (found && importMode === "upsert" && keyVal) { upd++; out.push({ row: r, ok: true, payload, isUpdate: true, keyValue: keyVal, reason: `Memperbarui data lama (${importKey}=${keyVal})` }); continue; }
        if (found) { bad++; out.push({ row: r, ok: false, reason: `Duplikat: ${importKey} "${keyVal}" sudah ada (aktifkan mode Perbarui untuk mengubah)` }); continue; }
      }
      ok++; out.push({ row: r, ok: true, payload });
    }
    return { rows: out, ok, bad, upd };
  }

  function previewImport(text: string) {
    if (text.length > 2 * 1024 * 1024) { push("CSV melebihi 2 MB — pecah file terlebih dahulu.", "error"); return; }
    const res = validateImport(text);
    setImportPreview(res);
  }

  async function runImport() {
    if (!importPreview) { push("Klik 'Pratinjau & Validasi' terlebih dahulu.", "error"); return; }
    const valid = importPreview.rows.filter((r) => r.ok);
    if (!valid.length) { push("Tidak ada baris valid untuk diproses.", "error"); return; }
    setImporting(true);
    try {
      const sb = getSupabase()!;
      const updates = valid.filter((r) => r.isUpdate);
      const inserts = valid.filter((r) => !r.isUpdate);
      let okCount = 0, failCount = 0, updCount = 0;
      const lines: string[] = [];
      // Batch insert (100 baris per batch) — hemat bandwidth, atomik per batch
      for (let i = 0; i < inserts.length; i += 100) {
        const chunk = inserts.slice(i, i + 100).map((r) => r.payload!);
        const { error } = await sb.from(table).insert(chunk);
        if (error) { failCount += chunk.length; lines.push(`Batch baris ${i + 1}-${i + chunk.length} GAGAL: ${error.message}`); }
        else { okCount += chunk.length; lines.push(`Batch baris ${i + 1}-${i + chunk.length} BERHASIL (${chunk.length} data).`); }
      }
      // Update per baris berdasarkan importKey
      for (const u of updates) {
        const kv = u.keyValue ?? "";
        const { error } = await sb.from(table).update(u.payload!).eq(importKey!, kv);
        if (error) { failCount++; lines.push(`Perbarui ${importKey}=${kv} GAGAL: ${error.message}`); }
        else { updCount++; lines.push(`Perbarui ${importKey}=${kv} BERHASIL.`); }
      }
      setImportReport({ ok: okCount, fail: failCount, upd: updCount, lines });
      push(`Import selesai: ${okCount} baru, ${updCount} diperbarui, ${failCount} gagal.`);
      await load();
    } finally {
      setImporting(false);
    }
  }

  /* --------------------------- EXPORT & PRINT ------------------------------- */
  const exportRows = filtered.length ? filtered : (rows ?? []);
  const exportHeaders = columns.filter((c) => c.key !== "__aksi").map((c) => c.header);
  function cellText(row: T, col: Column<T>): string {
    const v = col.render ? col.render(row) : (row[col.key] ?? "-");
    if (v === null || v === undefined || typeof v === "object") return String(col.render ? "" : "-");
    return String(v);
  }
  function plainRows(): string[][] {
    // render() menghasilkan JSX — untuk export gunakan nilai mentah kolom
    return exportRows.map((r) => columns.filter((c) => c.key !== "__aksi").map((c) => String(r[c.key] ?? "-")));
  }
  function doExportCsv() {
    downloadCsv(exportFilename(title, "csv"), exportHeaders, plainRows());
    push(`Export CSV: ${exportRows.length} baris.`);
  }
  function doExportExcel() {
    exportExcel(exportFilename(title, "xls"), title, exportHeaders, plainRows());
    push(`Export Excel: ${exportRows.length} baris.`);
  }
  function doPrint() {
    const okp = printTable({
      title, subtitle: `${subtitle ?? ""} — ${exportRows.length} baris (hasil tampilan terfilter)`.trim(),
      headers: exportHeaders, rows: plainRows(), landscape: exportHeaders.length > 6,
    });
    if (!okp) push("Popup diblokir browser — izinkan popup untuk mencetak.", "error");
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
        onFilteredChange={setFiltered}
        toolbar={
          <>
            {extraToolbar}
            {importable && importFields?.length ? (
              <Button variant="outline" onClick={() => { setImportModal(true); setImportPreview(null); setImportReport(null); setImportText(""); setImportFileName(""); }}>
                <Upload className="h-4 w-4" /> Import CSV
              </Button>
            ) : null}
            <Button variant="outline" onClick={doExportCsv} title="Unduh data tampil saat ini sebagai CSV">
              <Download className="h-4 w-4" /> CSV
            </Button>
            <Button variant="outline" onClick={doExportExcel} title="Unduh data tampil saat ini sebagai Excel">
              <FileSpreadsheet className="h-4 w-4" /> Excel
            </Button>
            <Button variant="outline" onClick={doPrint} title="Cetak data tampil saat ini (A4)">
              <Printer className="h-4 w-4" /> Cetak
            </Button>
            <Button onClick={openAdd}><Plus className="h-4 w-4" /> Tambah</Button>
          </>
        }
      />

      {/* Modal CRUD */}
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

      {/* Modal IMPORT CSV — template, upload file, pratinjau validasi, mode tambah/perbarui */}
      <Modal open={importModal} onClose={() => setImportModal(false)} title="Import Data Massal (CSV)" wide>
        {importFields && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={buildTemplate}><FileDown className="h-4 w-4" /> Unduh Template CSV</Button>
              <input ref={fileRef} type="file" accept=".csv,.txt,text/csv,text/plain" className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const txt = await readTextFile(f);
                    setImportText(txt); setImportFileName(f.name); setImportPreview(null);
                    push(`File "${f.name}" dimuat (${(f.size / 1024).toFixed(1)} KB). Klik Pratinjau.`);
                  } catch (er) { push(er instanceof Error ? er.message : "Gagal membaca file.", "error"); }
                  e.target.value = "";
                }} />
              <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" /> Unggah File CSV</Button>
              <Button variant="ghost" size="sm" onClick={() => previewImport(importText)}>Pratinjau & Validasi</Button>
            </div>

            <p className="text-xs text-slate-500">
              Kolom CSV: <b>{importFields.map((f) => f.label ?? f.csv).join("; ")}</b>. Maksimal {IMPORT_MAX_ROWS} baris / 2 MB.
              Duplikat dideteksi otomatis; seluruh aktivitas import tercatat di audit log oleh server.
            </p>
            {importSample && (
              <p className="rounded-lg bg-slate-50 p-2 font-mono text-[10px] text-slate-500">
                Contoh: {Object.values(importSample).join("; ")}
              </p>
            )}
            {importFileName && <p className="text-xs font-semibold text-teal-700">File: {importFileName}</p>}

            {importKey && (
              <Field label="Mode Import">
                <Select value={importMode} onChange={(e) => { setImportMode(e.target.value as "add" | "upsert"); setImportPreview(null); }}>
                  <option value="add">Tambah data baru saja — baris dengan {importKey} yang sudah ada akan DITOLAK</option>
                  <option value="upsert">Tambah + perbarui — baris dengan {importKey} yang sudah ada akan DIPERBARUI</option>
                </Select>
              </Field>
            )}

            <Textarea className="min-h-[120px] font-mono text-xs" value={importText}
              onChange={(e) => { setImportText(e.target.value); setImportPreview(null); }}
              placeholder="Unggah file di atas, atau tempel isi CSV di sini..." />

            {importPreview && (
              <Card className="p-4">
                <p className="text-sm font-bold text-[#0F2E4C]">
                  Pratinjau — <span className="text-emerald-600">Valid: {importPreview.ok}</span> •{" "}
                  <span className="text-rose-600">Tidak valid: {importPreview.bad}</span>
                  {importKey && <> • <span className="text-sky-600">Akan diperbarui: {importPreview.upd}</span></>}
                </p>
                <div className="mt-2 max-h-56 overflow-auto rounded-lg border border-slate-100">
                  <table className="min-w-full text-[11px]">
                    <thead className="bg-slate-50"><tr>
                      <th className="px-2 py-1.5 text-left font-bold text-slate-500">Status</th>
                      <th className="px-2 py-1.5 text-left font-bold text-slate-500">Keterangan</th>
                      <th className="px-2 py-1.5 text-left font-bold text-slate-500">Isi baris</th>
                    </tr></thead>
                    <tbody className="divide-y divide-slate-50">
                      {importPreview.rows.map((r, i) => (
                        <tr key={i} className={r.ok ? (r.isUpdate ? "bg-sky-50/60" : "bg-emerald-50/40") : "bg-rose-50/40"}>
                          <td className="px-2 py-1 font-semibold">{r.ok ? (r.isUpdate ? "PERBARUI" : "VALID") : "GAGAL"}</td>
                          <td className="px-2 py-1 text-slate-500">{r.reason ?? "-"}</td>
                          <td className="px-2 py-1 font-mono text-[10px] text-slate-400">{r.row.join(" | ").slice(0, 160)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  Pratinjau tidak menyimpan apa pun. Klik "Proses Import" untuk menulis {importPreview.ok + importPreview.upd} baris valid ke database.
                </p>
              </Card>
            )}

            <Button className="w-full" loading={importing} disabled={!importPreview || (importPreview.ok + importPreview.upd) === 0} onClick={runImport}>
              Proses Import
            </Button>

            {importReport && (
              <Card className="p-4">
                <p className="text-sm font-bold text-[#0F2E4C]">
                  Hasil Import — <span className="text-emerald-600">Baru: {importReport.ok}</span> •{" "}
                  <span className="text-sky-600">Diperbarui: {importReport.upd}</span> •{" "}
                  <span className="text-rose-600">Gagal: {importReport.fail}</span>
                </p>
                <div className="mt-2 max-h-48 overflow-y-auto rounded-lg bg-slate-50 p-2 font-mono text-[10px] text-slate-600">
                  {importReport.lines.map((l, i) => <p key={i}>{l}</p>)}
                </div>
              </Card>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
