"use client";
import { useEffect, useState } from "react";

/**
 * Splash screen: hanya logo KREDENS, durasi 1,2 detik (performa:
 * sebelumnya 3 detik menutupi halaman — memperlambat persepsi muat awal),
 * ditampilkan sekali per sesi saat aplikasi pertama kali dibuka.
 */
export function SplashScreen() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (sessionStorage.getItem("kredens_splash_shown")) {
      setVisible(false);
      return;
    }
    const t = setTimeout(() => {
      sessionStorage.setItem("kredens_splash_shown", "1");
      setVisible(false);
    }, 1200);
    return () => clearTimeout(t);
  }, []);

  if (!visible) return null;

  return (
    <div className="hero-gradient hero-pattern fixed inset-0 z-[200] flex items-center justify-center" aria-label="Splash screen KREDENS">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="Logo KREDENS Kukar" width={148} height={148}
        className="splash-logo drop-shadow-[0_18px_40px_rgba(0,0,0,0.45)]" />
    </div>
  );
}
