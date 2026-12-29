"use client";
/**
 * Komponen unggah berkas dengan:
 *  - Validasi format & ukuran sebelum kirim.
 *  - Kompresi otomatis untuk foto (bucket profile-photos) agar payload kecil
 *    dan upload stabil — mengatasi kegagalan jenis ERR_CONNECTION_CLOSED.
 *  - Coba-ulang otomatis (3 percobaan, jeda meningkat) untuk kegagalan jaringan.
 *  - Indikator proses, pesan keberhasilan/kegagalan yang jelas, dan tombol
 *    Coba Lagi. Status "berhasil" HANYA setelah Supabase mengonfirmasi.
 *  - Tombol dinonaktifkan saat proses (anti unggah ganda karena klik berkali-kali).
 */
import { useRef, useState } from "react";
import { UploadCloud, File as FileIcon, Loader2, RotateCcw, AlertCircle } from "lucide-react";
import { fmtFileSize, cn } from "@/lib/utils";
import { compressImage, isImageFile, uploadErrorMessage, isRetryableUploadError, sleep } from "@/lib/image";

export const ALLOWED_MIME = [
  "application/pdf", "image/jpeg", "image/png", "image/webp",
  "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
export const MAX_SIZE = 10 * 1024 * 1024; // 10 MB sesuai kebijakan bucket documents
// Batas per bucket selaras dengan kebijakan Supabase Storage (migration 001)
const BUCKET_MAX: Record<string, number> = {
  "profile-photos": 2 * 1024 * 1024, // 2 MB
  letters: 10 * 1024 * 1024,
  documents: 10 * 1024 * 1024,
};
const RETRY_DELAYS = [1000, 2000, 3000];

export function FileUpload({
  onUploaded, bucket = "documents", folder, label = "Unggah Dokumen", accept,
}: {
  onUploaded: (result: { path: string; name: string; size: number; mime: string }) => Promise<void>;
  bucket?: "documents" | "profile-photos" | "letters";
  folder: string; // mis: "<userId>/application_<id>" atau "<userId>"
  label?: string;
  accept?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const lastFileRef = useRef<File | null>(null);

  const uploadOnce = async (payload: Blob | File, mime: string): Promise<void> => {
    const { getSupabase } = await import("@/lib/supabase");
    const sb = getSupabase();
    if (!sb) { setError("Supabase belum terkonfigurasi."); return; }
    const safeName = (lastFileRef.current?.name ?? "file").replace(/[^\w.\-()]/g, "_").replace(/\s+/g, "_");
    const path = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`;
    const { error: upErr } = await sb.storage.from(bucket).upload(path, payload, {
      upsert: false,
      contentType: mime,
    });
    if (upErr) throw new Error(upErr.message);
    await onUploaded({ path, name: lastFileRef.current?.name ?? safeName, size: payload.size, mime });
  };

  async function handle(file: File) {
    setError("");
    if (!ALLOWED_MIME.includes(file.type)) {
      setError(`Jenis file tidak diizinkan (${file.type || "tidak dikenal"}). Gunakan PDF, JPG, PNG, WEBP, DOC, atau DOCX.`);
      return;
    }
    const max = BUCKET_MAX[bucket] ?? MAX_SIZE;
    if (file.size > Math.max(max, 10 * 1024 * 1024) && bucket !== "profile-photos") {
      setError(`Ukuran file melebihi batas ${fmtFileSize(max)} (${fmtFileSize(file.size)}).`);
      return;
    }
    lastFileRef.current = file;
    setBusy(true);
    try {
      // Foto profil: kompres dulu — payload kecil = upload stabil & cepat
      let payload: Blob | File = file;
      let mime = file.type;
      if (bucket === "profile-photos" && isImageFile(file)) {
        setProgress("Memproses foto...");
        const compressed = await compressImage(file, { maxSide: 1200, quality: 0.85, maxBytes: 1.5 * 1024 * 1024 });
        payload = compressed.blob;
        mime = "image/jpeg";
        if (payload.size > max) {
          setError(`Foto tetap melebihi ${fmtFileSize(max)} setelah kompresi. Gunakan foto lebih ringan.`);
          return;
        }
      }
      // Coba-ulang otomatis untuk kegagalan jaringan (cth: ERR_CONNECTION_CLOSED)
      let attempt = 0;
      const totalAttempts = RETRY_DELAYS.length + 1;
      // Percobaan pertama + 3 coba-ulang; kegagalan non-jaringan langsung berhenti
      let lastErr: unknown = null;
      for (attempt = 0; attempt < totalAttempts; attempt++) {
        try {
          setProgress(attempt === 0 ? "Mengunggah..." : `Mengunggah (percobaan ${attempt + 1}/${totalAttempts})...`);
          await uploadOnce(payload, mime);
          lastErr = null;
          break;
        } catch (e) {
          lastErr = e;
          if (!isRetryableUploadError(e)) break;
          if (attempt < RETRY_DELAYS.length) await sleep(RETRY_DELAYS[attempt]);
        }
      }
      if (lastErr !== null) {
        setError(uploadErrorMessage(lastErr));
        return;
      }
      setError("");
    } finally {
      setBusy(false);
      setProgress("");
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => ref.current?.click()}
        disabled={busy}
        className={cn(
          "flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-4 py-6 text-center transition hover:border-teal-500 hover:bg-teal-50/40",
          busy && "opacity-60"
        )}
      >
        {busy ? <Loader2 className="h-6 w-6 animate-spin text-teal-600" /> : <UploadCloud className="h-6 w-6 text-teal-600" />}
        <span className="text-sm font-semibold text-slate-700">
          {busy ? (progress || "Memproses...") : error ? "Coba Unggah Lagi" : label}
        </span>
        <span className="text-xs text-slate-400">
          {bucket === "profile-photos" ? "JPG/PNG/WEBP — dikompres otomatis (batas tampil 2 MB)" : `PDF, JPG, PNG, WEBP, DOC/DOCX — maks ${fmtFileSize(BUCKET_MAX[bucket] ?? MAX_SIZE)}`}
        </span>
      </button>
      {error && (
        <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5">
          <p className="flex items-start gap-1.5 text-xs text-rose-700">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
          </p>
          {lastFileRef.current && (
            <button type="button" onClick={() => ref.current?.click()} disabled={busy}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50">
              <RotateCcw className="h-3.5 w-3.5" /> Coba Lagi
            </button>
          )}
        </div>
      )}
      <input
        ref={ref} type="file" className="hidden" accept={accept ?? ALLOWED_MIME.join(",")}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handle(f); }}
      />
    </div>
  );
}

/** Pratinjau dokumen privat via signed URL. */
export async function openPrivateDocument(bucket: string, path: string) {
  const { getSupabase } = await import("@/lib/supabase");
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase belum dikonfigurasi");
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, 300, { download: false });
  if (error) throw error;
  window.open(data.signedUrl, "_blank", "noopener,noreferrer");
}

export function FileChip({ name, size, onPreview }: { name: string; size?: number | null; onPreview?: () => void }) {
  return (
    <button onClick={onPreview} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 hover:border-teal-500 hover:bg-teal-50">
      <FileIcon className="h-3.5 w-3.5 text-teal-600" />
      <span className="max-w-[220px] truncate">{name}</span>
      {size ? <span className="text-slate-400">({fmtFileSize(size)})</span> : null}
    </button>
  );
}
