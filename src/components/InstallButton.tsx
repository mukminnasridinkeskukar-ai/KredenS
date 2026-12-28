"use client";
import { useEffect, useState } from "react";
import { Download, Share, PlusSquare, MonitorSmartphone } from "lucide-react";
import { Button, Modal } from "./ui";

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * Tombol "Install KREDENS" — hanya tampil bila browser mendukung
 * mekanisme instalasi (beforeinstallprompt). Untuk iOS ditampilkan
 * panduan Add to Home Screen Safari.
 */
export function InstallButton({ variant = "primary", label = "Install KREDENS" }: {
  variant?: "primary" | "gold" | "outline"; label?: string;
}) {
  const [bip, setBip] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showIos, setShowIos] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua);
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsIos(ios);
    if (standalone) { setInstalled(true); return; }

    const onBip = (e: Event) => {
      e.preventDefault();
      setBip(e as BIPEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function handleInstall() {
    if (bip) {
      try {
        await bip.prompt();
        const choice = await bip.userChoice;
        if (choice.outcome === "accepted") setInstalled(true);
      } catch {
        // prompt bisa ditolak browser (di luar gesture / sudah dipakai)
      }
      setBip(null);
    } else if (isIos) {
      setShowIos(true);
    }
  }

  if (installed) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
        <MonitorSmartphone className="h-4 w-4" /> Aplikasi terinstal
      </span>
    );
  }

  return (
    <>
      {bip || isIos ? (
        <Button variant={variant} onClick={handleInstall}>
          <Download className="h-4 w-4" /> {label}
        </Button>
      ) : null}
      <Modal open={showIos} onClose={() => setShowIos(false)} title="Install di iPhone / iPad">
        <ol className="list-decimal space-y-3 pl-5 text-sm text-slate-700">
          <li>Buka KREDENS Kukar menggunakan <b>Safari</b>.</li>
          <li>Ketuk ikon <b>Share</b> <Share className="inline h-4 w-4 text-teal-600" /> di bilah bawah Safari.</li>
          <li>Gulir ke bawah lalu pilih <b>“Add to Home Screen”</b> <PlusSquare className="inline h-4 w-4 text-teal-600" />.</li>
          <li>Ketuk <b>Add / Tambahkan</b>. Ikon KREDENS akan muncul di layar utama.</li>
          <li>Buka aplikasi dari layar utama untuk tampilan penuh (standalone).</li>
        </ol>
        <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
          Di Windows dan macOS, gunakan Chrome/Edge (menu ikon instal di address bar) atau
          Firefox/Safari — ikuti opsi “Install Application” / “Tambahkan ke Dock” yang tersedia di browser.
        </p>
      </Modal>
    </>
  );
}
