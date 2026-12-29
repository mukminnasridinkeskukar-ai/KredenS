"use client";
/**
 * Upload SATU-SATUNYA file dalam alur pengajuan: FOTO TERBARU FORMAL 4×6 cm.
 *  - Format JPG/JPEG/PNG; rasio wajib 2:3; kompresi optimal via util bersama
 *    (sisi terpanjang 1200 px, JPEG kualitas 0.85 — jauh di bawah batas
 *    bucket profile-photos 2 MB, kualitas cetak tetap jelas).
 *  - Coba-ulang otomatis 3× saat koneksi terputus (cth: ERR_CONNECTION_CLOSED)
 *    + tombol Coba Lagi. Status "tersimpan" HANYA setelah Supabase konfirmasi.
 *  - Preview dalam bingkai 4×6 cm dengan petunjuk posisi wajah.
 *  - Tersimpan di Supabase Storage bucket profile-photos (privat, akses baca
 *    sesuai RLS: pemohon, operator, asesor, kepala-puskesmas, superadmin).
 */
import { useEffect, useRef, useState } from "react";
import { ImageUp, CheckCircle2, AlertCircle, RotateCcw } from "lucide-react";
import { Button, useToast } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import { compressImage, uploadErrorMessage, isRetryableUploadError, sleep } from "@/lib/image";

const RATIO = 2 / 3; // lebar/tinggi
const RATIO_TOLERANCE = 0.05;
const MAX_INPUT_BYTES = 10 * 1024 * 1024; // sebelum kompresi
const RETRY_DELAYS = [1000, 2000, 3000];

interface Pending { dataUrl: string; blob: Blob }

export function PhotoUpload4x6({ uid, initialPath, onUploaded }: {
  uid: string;
  initialPath?: string | null;
  onUploaded: (path: string) => void;
}) {
  const { push } = useToast();
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [current, setCurrent] = useState<string | null>(initialPath ?? null);
  const [currentSigned, setCurrentSigned] = useState<string | null>(null);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // Muat foto tersimpan (signed URL privat) sekali / saat path berubah
  useEffect(() => {
    if (!current || currentSigned) return;
    const sb = getSupabase();
    if (!sb) return;
    sb.storage.from("profile-photos").createSignedUrl(current, 3600)
      .then(({ data }) => { if (data?.signedUrl) setCurrentSigned(data.signedUrl); })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  async function loadPhoto(file: File) {
    setError("");
    if (!["image/jpeg", "image/jpg", "image/png"].includes(file.type)) {
      setError("Format harus JPG, JPEG, atau PNG. Dokumen lain tidak dapat diunggah di sini.");
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      setError("Ukuran file melebihi 10 MB. Pilih foto yang lebih ringan.");
      return;
    }
    setBusy(true);
    try {
      const compressed = await compressImage(file, { maxSide: 1200, quality: 0.85 });
      const ratio = compressed.width / compressed.height;
      if (Math.abs(ratio - RATIO) > RATIO_TOLERANCE) {
        setError(`Rasio foto harus 2:3 (pas foto 4×6 cm). Foto Anda ${compressed.width}×${compressed.height} px — gunakan foto pas dengan rasio 2:3.`);
        return;
      }
      setPending({ dataUrl: compressed.dataUrl, blob: compressed.blob });
    } catch (e) {
      setError(uploadErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!pending) return;
    setBusy(true);
    setError("");
    try {
      const sb = getSupabase();
      if (!sb) { setError("Supabase belum terhubung."); return; }
      const totalAttempts = RETRY_DELAYS.length + 1;
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < totalAttempts; attempt++) {
        try {
          setProgress(attempt === 0 ? "Mengunggah..." : `Mengunggah (percobaan ${attempt + 1}/${totalAttempts})...`);
          const path = `${uid}/foto-4x6-${Date.now()}.jpg`;
          const { error: upErr } = await sb.storage.from("profile-photos")
            .upload(path, pending.blob, { upsert: false, contentType: "image/jpeg" });
          if (upErr) throw new Error(upErr.message);
          // Supabase mengonfirmasi — baru tandai tersimpan
          setCurrent(path);
          setCurrentSigned(pending.dataUrl);
          setPending(null);
          push("Foto 4×6 cm berhasil disimpan.");
          onUploaded(path);
          lastErr = null;
          break;
        } catch (e) {
          lastErr = e;
          if (!isRetryableUploadError(e)) break;
          if (attempt < RETRY_DELAYS.length) await sleep(RETRY_DELAYS[attempt]);
        }
      }
      if (lastErr !== null) setError(uploadErrorMessage(lastErr));
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row">
        {/* Bingkai 4×6 cm + petunjuk posisi wajah */}
        <div className="shrink-0">
          <div className="relative mx-auto w-[120px] border-2 border-dashed border-slate-300 bg-slate-50" style={{ aspectRatio: "2/3" }}>
            {pending ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pending.dataUrl} alt="Pratinjau foto" className="h-full w-full object-cover" />
            ) : currentSigned ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={currentSigned} alt="Foto tersimpan" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-300">
                <ImageUp className="h-6 w-6" />
                <span className="text-[10px] font-semibold">4 × 6 cm</span>
              </div>
            )}
            {/* Petunjuk posisi wajah (overlay) */}
            {!pending && !currentSigned && (
              <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                <div className="absolute left-1/2 top-[18%] h-[30%] w-[55%] -translate-x-1/2 rounded-[50%] border-2 border-teal-300/70" />
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-slate-700/70 px-1.5 py-0.5 text-[8px] font-semibold text-white">
                  Posisi wajah
                </div>
              </div>
            )}
          </div>
          <p className="mt-1.5 text-center text-[10px] leading-tight text-slate-400">
            Bingkai ukuran cetak 4×6 cm — wajah di tengah, latar polos, terbaru & jelas.
          </p>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png" className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) await loadPhoto(f);
                e.target.value = "";
              }} />
            <Button size="sm" variant={pending ? "outline" : "primary"} onClick={() => fileRef.current?.click()} disabled={busy}>
              {busy ? (progress || "Memproses...") : pending ? "Pilih Foto Lain" : current ? "Ganti Foto" : "Pilih Foto"}
            </Button>
            {pending && (
              <Button size="sm" onClick={save} loading={busy && !!pending}><CheckCircle2 className="h-3.5 w-3.5" /> {busy ? (progress || "Menyimpan...") : "Simpan Foto"}</Button>
            )}
            {current && !pending && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> Foto tersimpan
              </span>
            )}
          </div>
          <ul className="mt-3 space-y-1 text-[11px] leading-relaxed text-slate-500">
            <li>• Format <b>JPG/JPEG/PNG</b>, rasio <b>2:3</b> (ukuran cetak 4×6 cm) — sistem menolak rasio lain.</li>
            <li>• Foto <b>formal terbaru</b>: wajah menghadap kamera, latar polos, tanpa topi/kacamata gelap.</li>
            <li>• Foto dikompres otomatis agar unggah cepat tanpa menurunkan kualitas cetak.</li>
            <li>• Gagal koneksi? Sistem mencoba ulang otomatis — atau gunakan tombol <b>Coba Lagi</b>.</li>
            <li>• Ini <b>satu-satunya file</b> yang diunggah — seluruh persyaratan lain diisi sebagai data.</li>
          </ul>
          {error && (
            <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5">
              <p className="flex items-start gap-1.5 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
              </p>
              <button type="button" onClick={save} disabled={busy || !pending}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50">
                <RotateCcw className="h-3.5 w-3.5" /> Coba Lagi
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
