"use client";
import { useRef, useState } from "react";
import { UploadCloud, File as FileIcon, Loader2 } from "lucide-react";
import { fmtFileSize, cn } from "@/lib/utils";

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
  const [error, setError] = useState("");

  async function handle(file: File) {
    setError("");
    if (!ALLOWED_MIME.includes(file.type)) {
      setError(`Jenis file tidak diizinkan (${file.type || "tidak dikenal"}). Gunakan PDF, JPG, PNG, WEBP, DOC, atau DOCX.`);
      return;
    }
    const max = BUCKET_MAX[bucket] ?? MAX_SIZE;
    if (file.size > max) {
      setError(`Ukuran file melebihi batas ${fmtFileSize(max)} (${fmtFileSize(file.size)}).`);
      return;
    }
    setBusy(true);
    try {
      const { getSupabase } = await import("@/lib/supabase");
      const sb = getSupabase();
      if (!sb) { setError("Supabase belum dikonfigurasi."); return; }
      const safeName = file.name.replace(/[^\w.\-()]/g, "_").replace(/\s+/g, "_");
      const path = `${folder}/${Date.now()}_${safeName}`;
      const { error: upErr } = await sb.storage.from(bucket).upload(path, file, { upsert: false });
      if (upErr) {
        setError(upErr.message.includes("row-level") ? "Akses penyimpanan ditolak. Pastikan Anda login." : upErr.message);
        return;
      }
      await onUploaded({ path, name: file.name, size: file.size, mime: file.type });
    } finally {
      setBusy(false);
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
        <span className="text-sm font-semibold text-slate-700">{busy ? "Mengunggah..." : label}</span>
        <span className="text-xs text-slate-400">PDF, JPG, PNG, WEBP, DOC/DOCX — maks {fmtFileSize(BUCKET_MAX[bucket] ?? MAX_SIZE)}</span>
      </button>
      {error && <p className="mt-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-700 border border-rose-200">{error}</p>}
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
