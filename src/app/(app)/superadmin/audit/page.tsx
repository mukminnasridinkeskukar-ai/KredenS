"use client";
import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { PageHeader, Button, Spinner } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { getSupabase } from "@/lib/supabase";
import { downloadCsv } from "@/lib/utils";
import type { AuditLog } from "@/lib/types";
import { fmtDateTime } from "@/lib/utils";

interface Row {
  id: number;
  time: string;
  user: string;
  action: string;
  entity: string;
  entityId: string;
  changes: string;
}

export default function SuperadminAuditPage() {
  const [rows, setRows] = useState<Row[] | null>(null);

  const load = useCallback(async () => {
    const sb = getSupabase()!;
    const { data } = await sb.from("audit_logs").select("id, created_at, user_label, user_id, action, entity_type, entity_id, changes").order("created_at", { ascending: false }).limit(500);
    const logs = (data as AuditLog[]) ?? [];
    setRows(logs.map((l) => ({
      id: l.id,
      time: l.created_at,
      user: l.user_label ?? l.user_id ?? "sistem",
      action: l.action,
      entity: l.entity_type,
      entityId: l.entity_id ?? "-",
      changes: l.changes ? JSON.stringify(l.changes).slice(0, 120) : "-",
    })));
  }, []);

  useEffect(() => { load(); }, [load]);

  if (rows === null) return <Spinner label="Memuat audit log..." />;

  return (
    <div className="space-y-4">
      <PageHeader title="Audit Log"
        subtitle="Jejak aktivitas penting: pengguna, aktivitas, waktu, objek, dan perubahan — tidak dapat dimanipulasi pengguna biasa. Menampilkan 500 entri terbaru; export CSV mencakup entri yang ditampilkan."
        actions={
          <Button variant="outline" onClick={() => downloadCsv(
            `audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
            ["Waktu", "Pengguna", "Aksi", "Entitas", "ID Entitas", "Perubahan"],
            (rows ?? []).map((r) => [fmtDateTime(r.time), r.user, r.action, r.entity, r.entityId, r.changes])
          )}><Download className="h-4 w-4" /> Export CSV</Button>
        } />
      <DataTable<Row>
        columns={[
          { key: "time", header: "Waktu", sortValue: (r) => r.time, render: (r) => fmtDateTime(r.time) },
          { key: "user", header: "Pengguna" },
          { key: "action", header: "Aksi" },
          { key: "entity", header: "Entitas" },
          { key: "entityId", header: "ID" },
          { key: "changes", header: "Perubahan" },
        ]}
        rows={rows}
        pageSize={25}
        searchKeys={["user", "action", "entity"]}
        emptyMessage="Belum ada aktivitas tercatat."
      />
    </div>
  );
}
