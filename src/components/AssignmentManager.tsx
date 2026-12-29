"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { UserPlus, UserMinus, Users, Download, FileSpreadsheet, Printer } from "lucide-react";
import { PageHeader, Card, Badge, Button, Modal, Field, Select, Input, ConfirmDialog, useToast, Spinner, EmptyState } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, dbErrorMessage, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { fetchApplications, settingNumber } from "@/lib/queries";
import type { AssessorAssignment, CredentialingApplication, OperatorAssignment, Profile } from "@/lib/types";
import { fmtDate, downloadCsv, exportExcel, exportFilename, printTable } from "@/lib/utils";

interface StaffUser { id: string; full_name: string; username: string }

/** Komponen penugasan tim operator & asesor — dipakai Operator dan Superadmin. */
export function AssignmentManager({ forSuperadmin }: { forSuperadmin?: boolean }) {
  const { user } = useAuth();
  const { push } = useToast();
  const [apps, setApps] = useState<CredentialingApplication[] | null>(null);
  const [teamMap, setTeamMap] = useState<Record<string, OperatorAssignment[]>>({});
  const [asesorMap, setAsesorMap] = useState<Record<string, AssessorAssignment[]>>({});
  const [operators, setOperators] = useState<StaffUser[]>([]);
  const [assessors, setAssessors] = useState<StaffUser[]>([]);
  const [teamSize, setTeamSize] = useState(3);
  const [modal, setModal] = useState<{ type: "op" | "as"; appId: string } | null>(null);
  const [pick, setPick] = useState("");
  const [pickTeam, setPickTeam] = useState("anggota");
  const [pickDue, setPickDue] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "op" | "as"; id: string; name: string } | null>(null);

  const load = useCallback(async () => {
    if (!user || !envConfigured) return;
    const sb = getSupabase()!;
    const list = await fetchApplications(sb, {}).catch(() => []);
    setApps(list);
    const [teamSizeVal] = await Promise.all([settingNumber(sb, "operator_team_size", 3)]);
    setTeamSize(teamSizeVal);
    const ids = list.map((a) => a.id);
    if (ids.length) {
      const [t, a] = await Promise.all([
        sb.from("operator_assignments").select("*, profiles:profiles!operator_assignments_operator_id_fkey(id, full_name, username)").in("application_id", ids),
        sb.from("assessor_assignments").select("*, profiles:profiles!assessor_assignments_assessor_id_fkey(id, full_name, username)").in("application_id", ids),
      ]);
      const tm: Record<string, OperatorAssignment[]> = {};
      for (const r of (t.data as OperatorAssignment[]) ?? []) (tm[r.application_id] ??= []).push(r);
      setTeamMap(tm);
      const am: Record<string, AssessorAssignment[]> = {};
      for (const r of (a.data as AssessorAssignment[]) ?? []) (am[r.application_id] ??= []).push(r);
      setAsesorMap(am);
    }
    // Daftar operator & asesor (RLS: operator berhak membaca user_roles)
    const [{ data: roles }, { data: profiles }] = await Promise.all([
      sb.from("user_roles").select("user_id, role").eq("is_active", true),
      sb.from("profiles").select("id, full_name, username"),
    ]);
    const pmap: Record<string, Profile> = {};
    for (const p of (profiles as Profile[]) ?? []) pmap[p.id] = p;
    const opsList: StaffUser[] = [];
    const asList: StaffUser[] = [];
    for (const r of (roles as { user_id: string; role: string }[]) ?? []) {
      const p = pmap[r.user_id];
      if (!p) continue;
      if (r.role === "operator") opsList.push({ id: p.id, full_name: p.full_name, username: p.username });
      if (r.role === "asesor") asList.push({ id: p.id, full_name: p.full_name, username: p.username });
    }
    setOperators(opsList); setAssessors(asList);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const activeApps = useMemo(() => (apps ?? []).filter((a) =>
    ["diajukan", "menunggu_verifikasi", "dalam_pemeriksaan", "perlu_perbaikan", "terverifikasi", "menunggu_penilaian"].includes(a.status)
  ), [apps]);

  async function assignOperator() {
    if (!modal || !pick) { push("Pilih operator.", "error"); return; }
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("operator_assignments").insert({
        application_id: modal.appId, operator_id: pick, role_in_team: pickTeam, assigned_by: user!.id,
      });
      if (error) {
        push(error.message.includes("sudah lengkap")
          ? error.message
          : dbErrorMessage(error), "error");
        return;
      }
      push("Operator ditugaskan. Riwayat penugasan tercatat.");
      setModal(null); setPick("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function removeOperator(a: OperatorAssignment) {
    setBusyRow(a.id);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("operator_assignments").update({ is_active: false }).eq("id", a.id);
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Penugasan operator dinonaktifkan (riwayat tercatat).");
      await load();
    } finally {
      setBusyRow(null);
    }
  }

  async function assignAssessor() {
    if (!modal || !pick) { push("Pilih asesor.", "error"); return; }
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("assessor_assignments").insert({
        application_id: modal.appId, assessor_id: pick, assigned_by: user!.id,
        due_date: pickDue || null,
      });
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Asesor ditugaskan. Notifikasi dikirim ke asesor dan asesi.");
      setModal(null); setPick(""); setPickDue("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function removeAssessor(a: AssessorAssignment) {
    setBusyRow(a.id);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("assessor_assignments").update({ is_active: false }).eq("id", a.id);
      if (error) { push(dbErrorMessage(error), "error"); return; }
      push("Penugasan asesor dinonaktifkan.");
      await load();
    } finally {
      setBusyRow(null);
    }
  }

  function assignmentRows(): { headers: string[]; rows: string[][] } {
    const staffName = (list: StaffUser[], id: string) => list.find((s) => s.id === id)?.full_name ?? "-";
    const rows = activeApps.map((a) => {
      const ops = (teamMap[a.id] ?? []).filter((t) => t.is_active).map((t) => staffName(operators, t.operator_id));
      const asr = (asesorMap[a.id] ?? []).filter((t) => t.is_active).map((t) => staffName(assessors, t.assessor_id));
      return [
        a.application_number, a.profiles?.full_name ?? "-",
        APPLICATION_TYPE_LABEL[a.type] ?? a.type, a.professions?.name ?? "-", a.facilities?.name ?? "-",
        `${ops.length}/${teamSize} (${ops.join(", ") || "belum ada"})`,
        asr.length ? asr.join(", ") : "belum ditugaskan",
        APPLICATION_STATUS_LABEL[a.status] ?? a.status, fmtDate(a.submitted_at),
      ];
    });
    return {
      headers: ["No. Pengajuan", "Asesi", "Jenis", "Profesi", "Fasilitas", "Tim Operator", "Asesor Penilai", "Status", "Dikirim"],
      rows,
    };
  }
  function doExportCsv() {
    const { headers, rows } = assignmentRows();
    downloadCsv(exportFilename("penugasan-tim-asesor", "csv"), headers, rows);
    push(`Export CSV: ${rows.length} baris.`);
  }
  function doExportExcel() {
    const { headers, rows } = assignmentRows();
    exportExcel(exportFilename("penugasan-tim-asesor", "xls"), "Penugasan", headers, rows);
    push(`Export Excel: ${rows.length} baris.`);
  }
  function doPrint() {
    const { headers, rows } = assignmentRows();
    const okp = printTable({ title: "Penugasan Tim Operator & Asesor", subtitle: "KREDENS Kukar", headers, rows, landscape: true });
    if (!okp) push("Popup diblokir browser — izinkan popup untuk mencetak.", "error");
  }

  if (apps === null) return <Spinner label="Memuat penugasan..." />;

  return (
    <div className="space-y-5">
      <PageHeader title={forSuperadmin ? "Penugasan Tim & Asesor (Seluruh Pengajuan)" : "Penugasan Tim & Asesor"}
        subtitle={`Satu Asesi ditangani tepat ${teamSize} Operator — sistem mencegah penugasan ganda dan mencatat riwayat perubahan`}
        actions={
          <>
            <Button variant="outline" onClick={doExportCsv}><Download className="h-4 w-4" /> CSV</Button>
            <Button variant="outline" onClick={doExportExcel}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
            <Button variant="outline" onClick={doPrint}><Printer className="h-4 w-4" /> Cetak</Button>
          </>
        } />

      {activeApps.length === 0 ? (
        <EmptyState title="Tidak ada pengajuan aktif"
          message="Penugasan dilakukan pada pengajuan yang sedang diproses. Catatan: pengajuan hanya muncul di sini setelah Anda menjadi bagian tim penanganinya — penugasan awal dilakukan oleh Superadmin Dinkes, dan Anda akan menerima notifikasi saat ditugaskan." />
      ) : (
        <div className="space-y-4">
          {activeApps.map((a) => {
            const team = (teamMap[a.id] ?? []).filter((t) => t.is_active);
            const as = (asesorMap[a.id] ?? []).filter((x) => x.is_active);
            const complete = team.length >= teamSize;
            return (
              <Card key={a.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-bold text-[#0F2E4C]">{a.application_number} — {a.profiles?.full_name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {APPLICATION_TYPE_LABEL[a.type]} • {a.professions?.name ?? "-"} • {a.facilities?.name ?? "-"} • {APPLICATION_STATUS_LABEL[a.status]}
                    </p>
                  </div>
                  <Badge tone={complete ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}>
                    Tim Operator: {team.length}/{teamSize}
                  </Badge>
                </div>

                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 p-4">
                    <div className="mb-2.5 flex items-center justify-between">
                      <p className="flex items-center gap-1.5 text-sm font-bold text-[#0F2E4C]"><Users className="h-4 w-4 text-teal-700" /> Operator Penangan</p>
                      {!complete && (
                        <Button size="sm" variant="outline" onClick={() => { setModal({ type: "op", appId: a.id }); setPickTeam("anggota"); }}>
                          <UserPlus className="h-3.5 w-3.5" /> Tugaskan
                        </Button>
                      )}
                    </div>
                    {team.length === 0 ? (
                      <p className="text-xs text-slate-400">Belum ada operator ditugaskan.</p>
                    ) : (
                      <div className="space-y-2">
                        {team.map((t, i) => (
                          <div key={t.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-2.5 text-xs">
                            <div>
                              <p className="font-bold text-[#0F2E4C]">{i + 1}. {t.profiles?.full_name}</p>
                              <p className="text-slate-500">{t.role_in_team === "ketua" ? "Ketua Tim" : "Anggota"} • {fmtDate(t.assigned_at)}</p>
                            </div>
                            <Button size="sm" variant="ghost" loading={busyRow === t.id}
                              onClick={() => setConfirm({ kind: "op", id: t.id, name: t.profiles?.full_name ?? "operator" })} title="Nonaktifkan">
                              <UserMinus className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                    {!complete && (
                      <p className="mt-2 text-[10px] text-orange-600">
                        Tim belum lengkap ({teamSize - team.length} lagi) — status tidak dapat dilanjutkan ke penilaian sebelum lengkap.
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 p-4">
                    <div className="mb-2.5 flex items-center justify-between">
                      <p className="text-sm font-bold text-[#0F2E4C]">Asesor Penilai</p>
                      <Button size="sm" variant="outline" onClick={() => setModal({ type: "as", appId: a.id })}>
                        <UserPlus className="h-3.5 w-3.5" /> Tugaskan
                      </Button>
                    </div>
                    {as.length === 0 ? (
                      <p className="text-xs text-slate-400">Belum ada asesor — diperlukan sebelum status terverifikasi dilanjutkan.</p>
                    ) : (
                      <div className="space-y-2">
                        {as.map((x) => (
                          <div key={x.id} className="flex items-center justify-between rounded-lg bg-teal-50/60 p-2.5 text-xs">
                            <div>
                              <p className="font-bold text-[#0F2E4C]">{x.profiles?.full_name}</p>
                              <p className="text-slate-500">Batas: {x.due_date ? fmtDate(x.due_date) : "-"}</p>
                            </div>
                            <Button size="sm" variant="ghost" loading={busyRow === x.id}
                              onClick={() => setConfirm({ kind: "as", id: x.id, name: x.profiles?.full_name ?? "asesor" })} title="Nonaktifkan">
                              <UserMinus className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.type === "op" ? "Tugaskan Operator" : "Tugaskan Asesor"}>
        {modal?.type === "op" ? (
          <div className="space-y-4">
            <Field label="Operator" required>
              <Select value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">- Pilih Operator -</option>
                {operators.map((o) => <option key={o.id} value={o.id}>{o.full_name} ({o.username})</option>)}
              </Select>
            </Field>
            <Field label="Peran dalam Tim">
              <Select value={pickTeam} onChange={(e) => setPickTeam(e.target.value)}>
                <option value="anggota">Anggota</option>
                <option value="ketua">Ketua Tim</option>
              </Select>
            </Field>
            <Button className="w-full" loading={busy} onClick={assignOperator}>Tugaskan Operator</Button>
          </div>
        ) : (
          <div className="space-y-4">
            <Field label="Asesor" required hint="Asesor adalah anggota Tim Ad hoc Kredensial sesuai profesi">
              <Select value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">- Pilih Asesor -</option>
                {assessors.map((o) => <option key={o.id} value={o.id}>{o.full_name} ({o.username})</option>)}
              </Select>
            </Field>
            <Field label="Batas Waktu Penilaian">
              <Input type="date" value={pickDue} onChange={(e) => setPickDue(e.target.value)} />
            </Field>
            <Button className="w-full" loading={busy} onClick={assignAssessor}>Tugaskan Asesor</Button>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return;
          const row = confirm.kind === "op"
            ? (Object.values(teamMap).flat().find((t) => t.id === confirm.id) as OperatorAssignment | undefined)
            : (Object.values(asesorMap).flat().find((x) => x.id === confirm.id) as AssessorAssignment | undefined);
          if (row) (confirm.kind === "op" ? removeOperator(row as OperatorAssignment) : removeAssessor(row as AssessorAssignment));
          setConfirm(null);
        }}
        title="Nonaktifkan Penugasan"
        message={`Nonaktifkan penugasan ${confirm?.name ?? ""}? Riwayat penugasan tetap tercatat dan penugasan dapat diaktifkan kembali oleh Superadmin bila diperlukan.`}
        confirmLabel="Ya, Nonaktifkan" danger
      />
    </div>
  );
}
