"use client";
import { useEffect, useState } from "react";
import { ReportsView } from "@/components/ReportsView";
import { PageHeader, Spinner } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { fetchMyFacility } from "@/lib/queries";

export default function KepalaPuskesmasLaporanPage() {
  const { user } = useAuth();
  const [facilityId, setFacilityId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const sb = getSupabase()!;
    // Kepala Puskesmas hanya dapat melihat fasilitasnya (RLS + facility_users) —
    // memakai helper yang konsisten dengan seluruh menu kepala unit.
    fetchMyFacility(sb, user.id).then((fid) => {
      setFacilityId(fid);
      setLoading(false);
    });
  }, [user]);

  if (loading) return <Spinner label="Memuat laporan unit..." />;
  if (!facilityId) {
    return (
      <div>
        <PageHeader title="Laporan Unit" />
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Anda belum ditautkan ke fasilitas kesehatan. Hubungi Superadmin untuk penetapan fasilitas unit Anda.
        </p>
      </div>
    );
  }
  return (
    <ReportsView
      title="Laporan Unit"
      subtitle="Laporan kredensial fasilitas Anda — data Puskesmas lain tidak dapat diakses"
      facilityScope={facilityId}
    />
  );
}
