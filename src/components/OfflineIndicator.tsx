"use client";
import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/** Indikator koneksi internet terputus. */
export function OfflineIndicator() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;
  return (
    <div className="flex items-center gap-2 bg-amber-500 px-4 py-1.5 text-center text-xs font-semibold text-white">
      <WifiOff className="h-3.5 w-3.5" />
      Koneksi internet terputus — data tidak dapat disimpan sebelum koneksi kembali.
    </div>
  );
}
