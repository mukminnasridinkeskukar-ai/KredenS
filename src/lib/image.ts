"use client";
/**
 * Kompresi gambar sisi-klien untuk upload foto profil 4×6 cm.
 * - Output JPEG (format selalu diterima bucket profile-photos).
 * - Sisi terpanjang dibatasi agar file jauh di bawah batas bucket (2 MB)
 *   sehingga upload stabil (mengatasi kegagalan jenis ERR_CONNECTION_CLOSED
 *   akibat payload besar / koneksi tidak stabil).
 * - Kualitas diturunkan bertahap bila hasil masih melebihi target.
 */

export interface CompressResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

export function isImageFile(file: File): boolean {
  return ["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type);
}

/** Baca file menjadi ImageBitmap (browser modern). */
async function toBitmap(file: File | Blob): Promise<ImageBitmap> {
  return createImageBitmap(file);
}

export async function compressImage(file: File | Blob, opts?: {
  /** sisi terpanjang maksimum (default 1200 px — cukup untuk cetak 4×6 cm) */
  maxSide?: number;
  /** kualitas JPEG awal (default 0.85) */
  quality?: number;
  /** target ukuran maksimum hasil (default 1.5 MB) */
  maxBytes?: number;
}): Promise<CompressResult> {
  const maxSide = opts?.maxSide ?? 1200;
  const quality = opts?.quality ?? 0.85;
  const maxBytes = opts?.maxBytes ?? 1.5 * 1024 * 1024;

  const bitmap = await toBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Gagal memproses gambar di perangkat ini.");
  ctx.drawImage(bitmap, 0, 0, w, h);

  let q = quality;
  let blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", q));
  while (blob && blob.size > maxBytes && q > 0.5) {
    q -= 0.1;
    blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", q));
  }
  if (!blob) throw new Error("Gagal mengompres gambar.");

  return { blob, dataUrl: canvas.toDataURL("image/jpeg", 0.9), width: w, height: h };
}

/** Pesan ramah untuk kegagalan upload (termasuk kegagalan jaringan). */
export function uploadErrorMessage(err: unknown): string {
  const m = err instanceof Error ? err.message : String(err ?? "");
  const lower = m.toLowerCase();
  if (lower.includes("failed to fetch") || lower.includes("fetch failed") || lower.includes("networkerror") || lower.includes("err_") || lower.includes("load failed")) {
    return "Koneksi ke server penyimpanan terputus. Periksa koneksi internet Anda lalu coba lagi.";
  }
  if (lower.includes("row-level") || lower.includes("42501")) {
    return "Akses penyimpanan ditolak. Pastikan Anda login dengan akun Anda sendiri.";
  }
  if (lower.includes("payload") || lower.includes("too large") || lower.includes("413")) {
    return "Ukuran file terlalu besar untuk diunggah.";
  }
  if (lower.includes("duplicate") || lower.includes("409")) {
    return "File dengan nama yang sama sudah ada. Coba unggah ulang (nama diperbarui otomatis).";
  }
  return m || "Gagal mengunggah. Coba lagi.";
}

/** true bila kegagalan tampak sementara (layak dicoba ulang). */
export function isRetryableUploadError(err: unknown): boolean {
  const m = err instanceof Error ? err.message : String(err ?? "");
  const lower = m.toLowerCase();
  return (
    lower.includes("failed to fetch") || lower.includes("fetch failed") ||
    lower.includes("networkerror") || lower.includes("err_") || lower.includes("load failed") ||
    lower.includes("timeout") || lower.includes("aborted") || lower.includes("econn") ||
    lower.includes("500") || lower.includes("502") || lower.includes("503") || lower.includes("504") ||
    lower === "" // kegagalan tanpa pesan (mis. koneksi tertutup) — coba ulang
  );
}

/** Tunggu dengan jeda (backoff). */
export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
