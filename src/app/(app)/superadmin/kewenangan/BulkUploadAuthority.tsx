"use client";
/**
 * Upload Massal Kewenangan Klinis (Excel).
 * Menerima template resmi "RINCIAN KEWENANGAN KLINIS" (4 sheet: DOKTER,
 * DOKTER GIGI, PERAWAT, BIDAN) maupun file serupa, menguraikan tiap sheet
 * sesuai formatnya, memetakan ke profesi, menampilkan pratinjau, lalu
 * menyimpan bertahap (100 baris/batch) dengan mode tambah atau perbarui.
 *
 * Library xlsx (SheetJS) dimuat dinamis hanya saat file dipilih —
 * tidak membebani bundle halaman lain.
 */
import { useCallback, useMemo, useRef, useState } from "react";
import { UploadCloud, FileSpreadsheet, FileDown, Loader2 } from "lucide-react";
import { Modal, Button, Select, Field, Card, useToast } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";

const TEMPLATE_URL = "/templates/RINCIAN-KEWENANGAN-KLINIS-TEMPLATE.xlsx";
const BATCH = 100;

interface ParsedItem {
  professionId: string;
  code: string;
  name: string;
  category: string | null;
  description: string | null;
  is_active: boolean;
}

interface SheetParseResult {
  sheet: string;
  professionId: string;
  items: ParsedItem[];
  skipped: number;
  notes: string[];
}

interface ParseState {
  fileName: string;
  sheets: SheetParseResult[];
}

const norm = (v: unknown): string => (v === null || v === undefined ? "" : String(v)).replace(/\s+/g, " ").trim();

/** Petakan nama sheet → kata kunci profesi (urutan penting: gigi sebelum dokter). */
function sheetToProfessionKey(sheet: string): string {
  const s = sheet.toLowerCase();
  if (s.includes("gigi")) return "dokter gigi";
  if (s.includes("perawat")) return "perawat";
  if (s.includes("bidan")) return "bidan";
  if (s.includes("dokter")) return "dokter";
  return s;
}

function matchProfession(sheet: string, professions: { id: string; name: string }[]): string {
  const key = sheetToProfessionKey(sheet);
  const found = professions.find((p) => p.name.toLowerCase().includes(key));
  return found?.id ?? "";
}

/** Baris kop/penutup resmi yang bukan data. */
function isNoiseRow(cells: string[]): boolean {
  const joined = norm(cells.join(" ")).toLowerCase();
  return (
    joined.includes("lampiran keputusan") ||
    joined.includes("daftar kewenangan klinis") ||
    joined.includes("ditetapkan di") ||
    (joined.includes("tenggarong") && !/^(td|q)\./i.test(joined))
  );
}

interface SheetCols {
  codeCol: number;
  nameCol: number;
  categoryCols: number[];
  tierCols: { idx: number; label: string }[];
  variabelCols: { idx: number; label: string }[];
  infoCols: { idx: number; label: string }[];
  firstDataRow: number;
}

function detectColumns(rows: string[][]): SheetCols | null {
  const headerIdx = rows.findIndex((r) => r.some((c) => c.toLowerCase() === "kode"));
  if (headerIdx < 0) return null;
  const header = rows[headerIdx];
  const sub = rows[headerIdx + 1] ?? [];

  const codeCol = header.findIndex((c) => c.toLowerCase() === "kode");
  const nameCol = header.findIndex((c) =>
    /daftar jenis|daftar tindakan|daftar diagnosis|kompetensi|nama kewenangan|^nama/i.test(c)
  );
  if (codeCol < 0 || nameCol < 0) return null;

  // Baris sub-header (cth: Vokasi/Ners, 1..4) — kolom kode & nama kosong di baris bawah header.
  const hasSub = !sub[codeCol] && !sub[nameCol] && sub.some((c) => c);
  const labelOf = (c: number): string => (hasSub && sub[c]) || header[c];

  const categoryCols: number[] = [];
  const tierCols: { idx: number; label: string }[] = [];
  const variabelCols: { idx: number; label: string }[] = [];
  const infoCols: { idx: number; label: string }[] = [];

  for (let c = 0; c < header.length; c++) {
    if (c === codeCol || c === nameCol) continue;
    const own = header[c];
    // Kolom gabungan (merge): warisi label grup terdekat di kiri bila kolom sendiri kosong
    let inherited = "";
    if (!own) {
      for (let k = c - 1; k >= 0; k--) {
        if (k === codeCol || k === nameCol) break;
        if (header[k]) { inherited = header[k]; break; }
      }
    }
    const label = labelOf(c) || inherited;
    if (!label || label.toLowerCase() === "no") continue;
    const l = label.toLowerCase();
    if (l.includes("tingkatan")) categoryCols.push(c);
    else if (l.includes("variabel")) variabelCols.push({ idx: c, label });
    else if (l === "vokasi" || l === "ners" || l.includes("tingkat kemampuan")) tierCols.push({ idx: c, label });
    else if (inherited && /variabel/i.test(inherited)) variabelCols.push({ idx: c, label: `${inherited} — ${label}` });
    else if (inherited && /tingkat/i.test(inherited)) tierCols.push({ idx: c, label: `${inherited} — ${label}` });
    else infoCols.push({ idx: c, label });
  }
  return { codeCol, nameCol, categoryCols, tierCols, variabelCols, infoCols, firstDataRow: hasSub ? headerIdx + 2 : headerIdx + 1 };
}

function parseSheet(sheet: string, rawRows: unknown[][], professions: { id: string; name: string }[]): SheetParseResult {
  const rows: string[][] = rawRows.map((r) => ((r as unknown[]) ?? []).map((c) => norm(c)));
  const notes: string[] = [];
  const cols = detectColumns(rows);
  const items: ParsedItem[] = [];
  let skipped = 0;
  const professionId = matchProfession(sheet, professions);

  if (!cols) {
    return { sheet, professionId, items, skipped, notes: ["Baris header berisi 'Kode' tidak ditemukan — sheet dilewati."] };
  }
  notes.push(`Profesi terdeteksi: ${professions.find((p) => p.id === professionId)?.name ?? "TIDAK DITEMUKAN — pilih manual"}`);

  let katCtx = "";
  let subCtx = "";
  // Set judul seksi yang pernah terlihat + jenis seksi terakhir — template resmi
  // mengulang judul tanpa prefiks "Kategori:"/"Subkategori:" setelah page-break.
  const knownKat = new Set<string>();
  const knownSub = new Set<string>();
  let lastSection: "kategori" | "subkategori" | null = null;
  for (let i = cols.firstDataRow; i < rows.length; i++) {
    const row = rows[i];
    const code = row[cols.codeCol] ?? "";
    const name = row[cols.nameCol] ?? "";
    if (!code && !name) continue;
    if (isNoiseRow(row)) continue;

    // Baris seksi: label di KOLOM KODE (sheet Perawat), prefiks penuh atau ringkas.
    if (!name && code) {
      const hasDigit = /\d/.test(code);
      const mKat = /^kategori\s*:\s*(.+)$/i.exec(code);
      const mSub = /^subkategori\s*:\s*(.+)$/i.exec(code);
      if (mKat) { katCtx = mKat[1].trim(); subCtx = ""; knownKat.add(katCtx); lastSection = "kategori"; continue; }
      if (mSub) { subCtx = mSub[1].trim(); knownSub.add(subCtx); lastSection = "subkategori"; continue; }
      if (!hasDigit) {
        // Judul seksi tanpa prefiks (pengulangan page-break / variasi ejaan)
        if (knownKat.has(code)) { katCtx = code; subCtx = ""; lastSection = "kategori"; continue; }
        if (knownSub.has(code)) { subCtx = code; lastSection = "subkategori"; continue; }
        if (lastSection === "kategori") { subCtx = code; knownSub.add(code); lastSection = "subkategori"; continue; }
        if (lastSection === "subkategori") { katCtx = code; subCtx = ""; knownKat.add(code); lastSection = "kategori"; continue; }
      }
    }
    if (!code && name) { skipped++; continue; }
    if (code && !name) { skipped++; continue; }

    const descParts: string[] = [];
    let category = katCtx;
    for (const c of cols.categoryCols) { const v = row[c]; if (v) category = v; }
    const tiers = cols.tierCols.map(({ idx, label }) => (row[idx] ? `${label}: ${row[idx]}` : "")).filter(Boolean);
    if (tiers.length) descParts.push(`Tingkat Kemampuan — ${tiers.join(" • ")}`);
    const vars = cols.variabelCols.map(({ idx, label }) => (row[idx] ? `${label}: ${row[idx]}` : "")).filter(Boolean);
    if (vars.length) descParts.push(vars.join(", "));
    for (const { idx, label } of cols.infoCols) { const v = row[idx]; if (v) descParts.push(`${label}: ${v}`); }
    if (subCtx) descParts.unshift(`Subkategori: ${subCtx}`);

    items.push({
      professionId,
      code,
      name,
      category: category || null,
      description: descParts.length ? descParts.join(" • ").slice(0, 500) : null,
      is_active: true,
    });
  }
  return { sheet, professionId, items, skipped, notes };
}

export function BulkUploadAuthority({ open, onClose, professions, onDone }: {
  open: boolean;
  onClose: () => void;
  professions: { id: string; name: string }[];
  onDone: () => void;
}) {
  const { push } = useToast();
  const [state, setState] = useState<ParseState | null>(null);
  const [mode, setMode] = useState<"add" | "upsert">("upsert");
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [report, setReport] = useState<string[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(async (file: File) => {
    setBusy(true); setReport(null);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheets: SheetParseResult[] = [];
      for (const name of wb.SheetNames) {
        const raw = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: false, defval: "" }) as unknown[][];
        if (!raw.length) continue;
        sheets.push(parseSheet(name, raw, professions));
      }
      if (!sheets.some((s) => s.items.length)) {
        push("Tidak ada baris data terbaca. Pastikan file memakai format template (ada kolom Kode dan Nama).", "error");
        setState(null);
        return;
      }
      setState({ fileName: file.name, sheets });
    } catch (e) {
      push(e instanceof Error ? e.message : "Gagal membaca file Excel.", "error");
    } finally {
      setBusy(false);
    }
  }, [professions, push]);

  const total = useMemo(() => (state?.sheets ?? []).reduce((a, s) => a + s.items.length, 0), [state]);

  function setSheetProfession(sheetIdx: number, pid: string) {
    setState((st) => {
      if (!st) return st;
      const sheets = [...st.sheets];
      sheets[sheetIdx] = {
        ...sheets[sheetIdx],
        professionId: pid,
        items: sheets[sheetIdx].items.map((it) => ({ ...it, professionId: pid })),
        notes: sheets[sheetIdx].notes.map((n) => n.startsWith("Profesi terdeteksi") ? `Profesi dipilih manual: ${professions.find((p) => p.id === pid)?.name ?? ""}` : n),
      };
      return { ...st, sheets };
    });
  }

  async function runImport() {
    if (!state) return;
    const missing = state.sheets.filter((s) => s.items.length && !s.professionId);
    if (missing.length) {
      push(`Pilih profesi untuk sheet: ${missing.map((s) => s.sheet).join(", ")}.`, "error");
      return;
    }
    setImporting(true);
    try {
      const sb = getSupabase()!;
      const lines: string[] = [];
      let ok = 0, fail = 0, skippedDup = 0, toUpdate = 0;

      for (const sheet of state.sheets) {
        if (!sheet.items.length) continue;
        // Kode yang sudah ada pada profesi sama (untuk dedup / mode perbarui)
        const codes = Array.from(new Set(sheet.items.map((i) => i.code)));
        const existing = new Set<string>();
        for (let i = 0; i < codes.length; i += 200) {
          const { data } = await sb.from("clinical_authority_items").select("code")
            .eq("profession_id", sheet.professionId).in("code", codes.slice(i, i + 200));
          for (const r of (data as { code: string }[]) ?? []) existing.add(r.code);
        }
        const updatedInSheet = sheet.items.filter((i) => existing.has(i.code)).length;

        const payload = mode === "upsert"
          ? sheet.items
          : sheet.items.filter((i) => { if (existing.has(i.code)) { skippedDup++; return false; } return true; });
        if (mode === "upsert") toUpdate += updatedInSheet;

        const rows = payload.map((it) => ({
          profession_id: it.professionId, code: it.code, name: it.name,
          category: it.category, description: it.description, is_active: it.is_active,
        }));
        let okSheet = 0, failSheet = 0;
        for (let i = 0; i < rows.length; i += BATCH) {
          const chunk = rows.slice(i, i + BATCH);
          const req = mode === "upsert"
            ? sb.from("clinical_authority_items").upsert(chunk, { onConflict: "profession_id,code" })
            : sb.from("clinical_authority_items").insert(chunk);
          const { error } = await req;
          if (error) { failSheet += chunk.length; lines.push(`${sheet.sheet}: batch ${i + 1} GAGAL — ${error.message}`); }
          else okSheet += chunk.length;
        }
        ok += okSheet; fail += failSheet;
        lines.push(
          mode === "upsert"
            ? `${sheet.sheet}: ${okSheet} tersimpan (${updatedInSheet} diperbarui, ${payload.length - updatedInSheet} baru)${failSheet ? `, ${failSheet} GAGAL` : ""}.`
            : `${sheet.sheet}: ${okSheet} baru disimpan${failSheet ? `, ${failSheet} GAGAL` : ""}.`
        );
      }

      lines.unshift(
        mode === "upsert"
          ? `Mode PERBARUI: ${ok} baris tersimpan (termasuk ${toUpdate} diperbarui), ${fail} gagal.`
          : `Mode TAMBAH: ${ok} baris baru disimpan, ${skippedDup} duplikat dilewati, ${fail} gagal.`
      );
      setReport(lines);
      push(fail ? `Import selesai dengan ${fail} kegagalan.` : `Import selesai: ${ok} baris diproses.`, fail ? "error" : "success");
      if (!fail && ok > 0) onDone();
    } catch (e) {
      push(e instanceof Error ? e.message : "Import gagal.", "error");
    } finally {
      setImporting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Upload Massal Kewenangan Klinis (Excel)" wide>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <a href={TEMPLATE_URL} download>
            <Button variant="outline" size="sm" type="button"><FileDown className="h-4 w-4" /> Unduh Template Excel</Button>
          </a>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) await handleFile(f);
            e.target.value = "";
          }} />
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />} Pilih File Excel
          </Button>
          {state && <span className="text-xs font-semibold text-teal-700">File: {state.fileName}</span>}
        </div>

        <p className="text-xs text-slate-500">
          Template resmi berisi 4 sheet (<b>DOKTER, DOKTER GIGI, PERAWAT, BIDAN</b>) — tiap sheet dipetakan ke profesinya secara
          otomatis dari nama sheet, baris Kategori/Subkategori pada sheet Perawat ikut tersimpan sebagai keterangan. Kode yang
          sudah ada pada profesi sama dapat diperbarui melalui mode di bawah.
        </p>

        {state && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {state.sheets.map((s, i) => (
                <Card key={s.sheet} className="p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[#0F2E4C]">{s.sheet}</p>
                    <span className="text-xs text-slate-500">{s.items.length} baris{s.skipped ? ` • ${s.skipped} dilewati` : ""}</span>
                  </div>
                  <div className="mt-2">
                    <Field label="Profesi">
                      <Select value={s.professionId} onChange={(e) => setSheetProfession(i, e.target.value)}>
                        <option value="">- Pilih profesi -</option>
                        {professions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </Select>
                    </Field>
                  </div>
                  {s.notes.map((n, j) => <p key={j} className="mt-1 text-[11px] text-slate-400">{n}</p>)}
                  {s.items.slice(0, 3).map((it) => (
                    <p key={it.code} className="mt-1 truncate font-mono text-[10px] text-slate-400">{it.code} — {it.name}</p>
                  ))}
                </Card>
              ))}
            </div>

            <Field label="Mode Import">
              <Select value={mode} onChange={(e) => { setMode(e.target.value as "add" | "upsert"); setReport(null); }}>
                <option value="upsert">Tambah + perbarui — kode yang sudah ada pada profesi sama DIPERBARUI</option>
                <option value="add">Tambah saja — kode yang sudah ada DILEWATI</option>
              </Select>
            </Field>

            <Button className="w-full" loading={importing} disabled={total === 0} onClick={runImport}>
              <FileSpreadsheet className="h-4 w-4" /> Proses Import ({total} baris)
            </Button>
          </>
        )}

        {report && (
          <Card className="p-4">
            <p className="text-sm font-bold text-[#0F2E4C]">Hasil Import</p>
            <div className="mt-2 max-h-48 overflow-y-auto rounded-lg bg-slate-50 p-2 font-mono text-[10px] text-slate-600">
              {report.map((l, i) => <p key={i}>{l}</p>)}
            </div>
          </Card>
        )}
      </div>
    </Modal>
  );
}
