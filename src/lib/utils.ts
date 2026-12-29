export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export function fmtDate(d?: string | null): string {
  if (!d) return "-";
  try {
    return new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return d;
  }
}

export function fmtDateTime(d?: string | null): string {
  if (!d) return "-";
  try {
    return new Date(d).toLocaleString("id-ID", {
      day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return d;
  }
}

export function fmtFileSize(bytes?: number | null): string {
  if (!bytes) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function daysUntil(d?: string | null): number | null {
  if (!d) return null;
  const ms = new Date(d).getTime() - Date.now();
  return Math.ceil(ms / 86400000);
}

export function csvEscape(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  // CSV injection guard (OWASP): formula diawali = + - @ / tab / CR diawali apostrof
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[";\n,]/.test(s) || s.includes('"')) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function downloadText(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob(["\uFEFF" + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const lines = [headers.map(csvEscape).join(";")];
  for (const row of rows) lines.push(row.map(csvEscape).join(";"));
  downloadText(filename, lines.join("\r\n"), "text/csv;charset=utf-8");
}

/** Nama file otomatis: kredens-<menu>-<tanggal>.<ext> */
export function exportFilename(menu: string, ext: string): string {
  const d = new Date();
  const t = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `kredens-${menu.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${t}.${ext}`;
}

type ExcelCell = string | number | Date | { v: string | number | Date; date?: boolean };

/**
 * Export Excel TANPA library tambahan: SpreadsheetML 2003 (.xls) — dibuka
 * native oleh Excel/LibreOffice/Google Sheets. Angka tetap bertipe Number,
 * tanggal berformat, nama sheet sesuai menu (maks 31 karakter), dan lebar
 * kolom mengikuti konten agar tidak terpotong.
 */
export function exportExcel(filename: string, sheetName: string, headers: string[], rows: ExcelCell[][]) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const cell = (c: ExcelCell) => {
    const isObj = typeof c === "object" && c !== null && !(c instanceof Date);
    const v = isObj ? (c as { v: string | number | Date }).v : (c as string | number | Date);
    const isDate = isObj && "date" in (c as { date?: boolean });
    if (typeof v === "number" && Number.isFinite(v)) {
      return `<Cell ss:StyleID="num"><Data ss:Type="Number">${v}</Data></Cell>`;
    }
    if (isDate) {
      return `<Cell ss:StyleID="date"><Data ss:Type="String">${esc(String(v))}</Data></Cell>`;
    }
    const width = Math.max(10, Math.min(60, String(v ?? "").length + 2));
    return `<Cell ss:StyleID="txt" ss:Width="${width * 7}"><Data ss:Type="String">${esc(String(v ?? ""))}</Data></Cell>`;
  };
  const head = headers.map((h) => `<Cell ss:StyleID="hdr"><Data ss:Type="String">${esc(h)}</Data></Cell>`).join("");
  const body = rows.map((r) => `<Row>${r.map((c) => cell(c)).join("")}</Row>`).join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="hdr"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0B3B5C" ss:Pattern="Solid"/></Style>
  <Style ss:ID="txt"><Alignment ss:Vertical="Top"/></Style>
  <Style ss:ID="num"><NumberFormat ss:Format="0"/></Style>
  <Style ss:ID="date"><NumberFormat ss:Format="yyyy-mm-dd"/></Style>
 </Styles>
 <Worksheet ss:Name="${esc(sheetName).slice(0, 31)}">
  <Table>
   <Row>${head}</Row>
   ${body}
  </Table>
 </Worksheet>
</Workbook>`;
  downloadText(filename, xml, "application/vnd.ms-excel;charset=utf-8");
}

/** Print rapi (A4, portrait/landscape) — tanpa sidebar/navbar/tombol, ada kop resmi. */
export function printTable(opts: {
  title: string; subtitle?: string; headers: string[]; rows: string[][]; landscape?: boolean;
}) {
  const { title, subtitle, headers, rows, landscape } = opts;
  const w = window.open("", "_blank", "width=1100,height=800");
  if (!w) return false;
  const esc = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const now = new Date().toLocaleString("id-ID", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  w.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${esc(title)} — KREDENS Kukar</title>
  <style>
    @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 14mm 12mm; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #1e293b; font-size: 11px; }
    .kop { display: flex; align-items: center; gap: 12px; border-bottom: 3px double #0B3B5C; padding-bottom: 10px; }
    .kop h1 { margin: 0; font-size: 15px; color: #0F2E4C; letter-spacing: .4px; }
    .kop p { margin: 2px 0 0; font-size: 10px; color: #64748b; }
    .judul { text-align: center; margin: 14px 0 2px; font-size: 13px; font-weight: 700; color: #0F2E4C; text-transform: uppercase; }
    .sub { text-align: center; font-size: 10px; color: #64748b; margin-bottom: 12px; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #0B3B5C; color: #fff; padding: 6px 7px; text-align: left; font-size: 10px; text-transform: uppercase; }
    td { border-bottom: 1px solid #e2e8f0; padding: 5px 7px; vertical-align: top; }
    tr:nth-child(even) td { background: #f6f9fb; }
    .ttd { margin-top: 28px; display: flex; justify-content: flex-end; }
    .ttd .box { text-align: center; font-size: 10px; color: #475569; }
    .dicetak { margin-top: 18px; font-size: 9px; color: #94a3b8; text-align: center; }
  </style></head><body>
  <div class="kop">
    <div style="width:52px;height:52px;border-radius:10px;background:#0B3B5C;display:flex;align-items:center;justify-content:center">
      <svg width="30" height="30" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path d="M24 12c-3.3 0-6 2.7-6 6v4h-3v10h18V22h-3v-4c0-3.3-2.7-6-6-6zm0 3c1.7 0 3 1.3 3 3v4h-6v-4c0-1.7 1.3-3 3-3z" fill="#fff"/><circle cx="24" cy="27" r="2.6" fill="#C9A227"/></svg>
    </div>
    <div><h1>KREDENS Kukar</h1><p>Kredensial Tenaga Medis dan Tenaga Kesehatan<br/>Dinas Kesehatan Kabupaten Kutai Kartanegara</p></div>
  </div>
  <div class="judul">${esc(title)}</div>
  ${subtitle ? `<div class="sub">${esc(subtitle)}</div>` : ""}
  <table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
  <tbody>${rows.length ? rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${headers.length}" style="text-align:center;color:#94a3b8">Tidak ada data</td></tr>`}</tbody></table>
  <div class="ttd"><div class="box">Ditetapkan di Tenggarong,<br/>Dinas Kesehatan Kabupaten Kutai Kartanegara</div></div>
  <p class="dicetak">Dicetak dari aplikasi KREDENS Kukar — ${now} — ${rows.length} baris data</p>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
  </body></html>`);
  w.document.close();
  return true;
}

/** Baca file teks (CSV) dengan batas ukuran aman (default 2 MB). */
export function readTextFile(file: File, maxBytes = 2 * 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) { reject(new Error(`Ukuran file ${(file.size / 1048576).toFixed(1)} MB melebihi batas 2 MB.`)); return; }
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ""));
    r.onerror = () => reject(new Error("Gagal membaca file."));
    r.readAsText(file);
  });
}

/** Parser CSV sederhana (delimiter ; atau ,) dengan dukungan tanda kutip. */
export function parseCsv(text: string): string[][] {
  const delim = (text.split("\n")[0]?.match(/;/g)?.length ?? 0) >= (text.split("\n")[0]?.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let cur: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === delim) {
      cur.push(field); field = "";
    } else if (c === "\n") {
      cur.push(field); field = "";
      if (cur.some((x) => x !== "")) rows.push(cur);
      cur = [];
    } else if (c !== "\r") {
      field += c;
    }
  }
  cur.push(field);
  if (cur.some((x) => x !== "")) rows.push(cur);
  return rows;
}

export function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
