"use client";
/**
 * PENUGASAN ASESOR — konsep final: 1 ASESI → 3 ASESOR.
 * Pengelolaan dilakukan Operator Dinkes dan Superadmin:
 *  1. Penugasan Tim Asesor per pengajuan (tepat 3, anti ganda — dijaga trigger DB).
 *  2. Ringkasan per Asesor (daftar Asesi + progres penilaian).
 *  3. Kelola Akun Asesor (buat / aktifkan / nonaktifkan / reset password).
 * Riwayat perubahan penugasan tersimpan permanen (baris is_active=false).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { UserPlus, UserMinus, Users, Download, FileSpreadsheet, Printer, History, ShieldCheck, KeyRound, Ban, RotateCcw } from "lucide-react";
import { PageHeader, Card, Badge, Button, Modal, Field, Select, Input, ConfirmDialog, useToast, Spinner, EmptyState } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { getSupabase, dbErrorMessage, envConfigured } from "@/lib/supabase";
import { APPLICATION_STATUS_LABEL, APPLICATION_TYPE_LABEL } from "@/lib/constants";
import { fetchApplications, APP_SELECT_LIGHT } from "@/lib/queries";
import type { AssessorAssignment, CredentialingApplication, Profile } from "@/lib/types";
import { fmtDate, fmtDateTime, downloadCsv, exportExcel, exportFilename, printTable } from "@/lib/utils";

interface StaffUser { id: string; full_name: string; username: string }
const TEAM_SIZE = 3;

type Tab = "tim" | "ringkasan" | "akun";

export function AssignmentManager({ forSuperadmin }: { forSuperadmin?: boolean }) {
  const { user } = useAuth();
  const { push } = useToast();
  const [tab, setTab] = useState<Tab>("tim");
  const [apps, setApps] = useState<CredentialingApplication[] | null>(null);
  const [asesorMap, setAsesorMap] = useState<Record<string, AssessorAssignment[]>>({});
  const [assessors, setAssessors] = useState<StaffUser[]>([]);
  const [modal, setModal] = useState<{ appId: string } | null>(null);
  const [pick, setPick] = useState("");
  const [pickDue, setPickDue] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; name: string } | null>(null);
  const [historyOpen, setHistoryOpen] = useState<string | null>(null);

  // Kelola akun asesor
  const [accounts, setAccounts] = useState<(StaffUser & { status?: string })[]>([]);
  const [accModal, setAccModal] = useState(false);
  const [accForm, setAccForm] = useState<Record<string, string>>({});
  const [fnBusy, setFnBusy] = useState(false);
  const [newPw, setNewPw] = useState<string | null>(null);
  const [busyAcc, setBusyAcc] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user || !envConfigured) return;
    const sb = getSupabase()!;
    // Operator Dinkes & Superadmin: seluruh pengajuan (RLS administratif)
    const list = await fetchApplications(sb, { select: APP_SELECT_LIGHT, limit: 1000 }).catch(() => []);
    setApps(list);
    const ids = list.map((a) => a.id);
    if (ids.length) {
      const { data } = await sb.from("assessor_assignments")
        .select("*, profiles:profiles!assessor_assignments_assessor_id_fkey(id, full_name, username)")
        .in("application_id", ids);
      const am: Record<string, AssessorAssignment[]> = {};
      for (const r of (data as AssessorAssignment[]) ?? []) (am[r.application_id] ??= []).push(r);
      setAsesorMap(am);
    }
    // Daftar akun Asesor aktif
    const [{ data: roles }, { data: profiles }] = await Promise.all([
      sb.from("user_roles").select("user_id, role").eq("is_active", true),
      sb.from("profiles").select("id, full_name, username, status"),
    ]);
    const pmap: Record<string, Profile> = {};
    for (const p of (profiles as Profile[]) ?? []) pmap[p.id] = p;
    const asList: StaffUser[] = [];
    for (const r of (roles as { user_id: string; role: string }[]) ?? []) {
      const p = pmap[r.user_id];
      if (p && r.role === "asesor") asList.push({ id: p.id, full_name: p.full_name, username: p.username });
    }
    setAssessors(asList);
    setAccounts(asList.map((a) => ({ ...a, status: (pmap[a.id] as Profile & { status?: string })?.status ?? "aktif" })));
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const activeApps = useMemo(() => (apps ?? []).filter((a) =>
    ["diajukan", "menunggu_verifikasi", "dalam_pemeriksaan", "perlu_perbaikan", "terverifikasi", "menunggu_penilaian", "dalam_penilaian"].includes(a.status)
  ), [apps]);

  const staffName = (id: string) => assessors.find((s) => s.id === id)?.full_name ?? "-";

  async function assignAssessor() {
    if (!modal || !pick) { push("Pilih asesor.", "error"); return; }
    setBusy(true);
    try {
      const sb = getSupabase()!;
      const current = (asesorMap[modal.appId] ?? []).filter((x) => x.is_active);
      if (current.length >= TEAM_SIZE) { push("Tim asesor sudah lengkap (3 asesor).", "error"); return; }
      if (current.some((x) => x.assessor_id === pick)) { push("Asesor tersebut sudah ditugaskan pada asesi ini.", "error"); return; }
      const { error } = await sb.from("assessor_assignments").insert({
        application_id: modal.appId, assessor_id: pick, assigned_by: user!.id,
        due_date: pickDue || null,
      });
      if (error) { push(error.message.includes("sudah lengkap") ? error.message : dbErrorMessage(error), "error"); return; }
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
      push("Penugasan asesor dinonaktifkan — riwayat tetap tercatat. Gunakan Tugaskan untuk penugasan ulang.");
      await load();
    } finally {
      setBusyRow(null);
    }
  }

  /* --------------------- Kelola akun Asesor (Edge Function) --------------------- */
  async function invokeAdmin(body: Record<string, unknown>): Promise<{ ok: boolean; data?: Record<string, unknown>; msg?: string }> {
    const sb = getSupabase()!;
    const invoker = (sb.functions as unknown as { invoke: (n: string, o: { body: unknown }) => Promise<{ data: unknown; error: { message: string } | null }> });
    const { data, error } = await invoker.invoke("admin-user-actions", { body });
    if (error) {
      const m = error.message ?? "";
      if (m.includes("not found") || m.includes("Failed to fetch") || m.includes("non-2xx")) {
        return { ok: false, msg: "Edge Function belum dideploy: jalankan `supabase functions deploy admin-user-actions` setelah pembaruan ini." };
      }
      return { ok: false, msg: m };
    }
    const res = data as Record<string, unknown>;
    if (res?.error) return { ok: false, msg: String(res.error) };
    return { ok: true, data: res };
  }

  async function createAsesorAccount() {
    if (!/^[a-z0-9._-]{3,30}$/.test((accForm.username ?? "").trim())) { push("Username wajib 3-30 karakter (huruf kecil, angka, . _ -).", "error"); return; }
    if (!accForm.full_name?.trim()) { push("Nama lengkap wajib diisi.", "error"); return; }
    setFnBusy(true);
    try {
      const res = await invokeAdmin({ action: "create", role: "asesor",
        username: accForm.username.trim(), full_name: accForm.full_name.trim(),
        nik: accForm.nik || null, phone: accForm.phone || null, contact_email: accForm.contact_email || null });
      if (!res.ok) { push(res.msg ?? "Gagal membuat akun asesor.", "error"); return; }
      setNewPw(String(res.data?.temp_password ?? ""));
      push(`Akun Asesor ${accForm.username} berhasil dibuat.`);
      setAccForm({});
      await load();
    } finally { setFnBusy(false); }
  }

  async function accAction(row: StaffUser, action: "reset_password" | "ban" | "unban" | "delete") {
    setBusyAcc(row.id);
    try {
      const res = await invokeAdmin({ action, user_id: row.id });
      if (!res.ok) { push(res.msg ?? "Gagal.", "error"); return; }
      if (action === "reset_password") setNewPw(String(res.data?.temp_password ?? ""));
      push(action === "reset_password" ? `Password ${row.username} direset.`
        : action === "ban" ? `Akun ${row.username} dinonaktifkan.`
        : action === "unban" ? `Akun ${row.username} diaktifkan kembali.`
        : `Akun ${row.username} dihapus.`);
      await load();
    } finally { setBusyAcc(null); }
  }

  /* ------------------------------ Ekspor ------------------------------ */
  function assignmentRows(): { headers: string[]; rows: string[][] } {
    const rows = activeApps.map((a) => {
      const as = (asesorMap[a.id] ?? []).filter((x) => x.is_active);
      return [
        a.application_number, a.profiles?.full_name ?? "-",
        APPLICATION_TYPE_LABEL[a.type] ?? a.type, a.professions?.name ?? "-",
        `${as.length}/${TEAM_SIZE} (${as.map((x) => x.profiles?.full_name ?? "-").join(", ") || "belum ada"})`,
        as.length >= TEAM_SIZE ? "Penugasan Lengkap" : "Belum Lengkap Penugasan Asesor",
        APPLICATION_STATUS_LABEL[a.status] ?? a.status, fmtDate(a.submitted_at),
      ];
    });
    return {
      headers: ["No. Pengajuan", "Asesi", "Jenis", "Profesi", "Tim Asesor", "Status Penugasan", "Status Pengajuan", "Dikirim"],
      rows,
    };
  }
  function doExportCsv() {
    const { headers, rows } = assignmentRows();
    downloadCsv(exportFilename("penugasan-asesor", "csv"), headers, rows);
    push(`Export CSV: ${rows.length} baris.`);
  }
  function doExportExcel() {
    const { headers, rows } = assignmentRows();
    exportExcel(exportFilename("penugasan-asesor", "xls"), "Penugasan Asesor", headers, rows);
    push(`Export Excel: ${rows.length} baris.`);
  }
  function doPrint() {
    const { headers, rows } = assignmentRows();
    const okp = printTable({ title: "Penugasan Asesor", subtitle: "1 Asesi — 3 Asesor • KREDENS Kukar", headers, rows, landscape: true });
    if (!okp) push("Popup diblokir browser — izinkan popup untuk mencetak.", "error");
  }

  if (apps === null) return <Spinner label="Memuat penugasan asesor..." />;

  const TABS: { key: Tab; label: string }[] = [
    { key: "tim", label: "Penugasan Tim Asesor" },
    { key: "ringkasan", label: "Ringkasan per Asesor" },
    { key: "akun", label: "Kelola Akun Asesor" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title={forSuperadmin ? "Penugasan Asesor (Seluruh Pengajuan)" : "Penugasan Asesor"}
        subtitle={`Konsep final: 1 Asesi dinilai oleh tepat ${TEAM_SIZE} Asesor — ditetapkan oleh Operator Dinkes dan Superadmin. Riwayat penugasan tersimpan permanen.`}
        actions={tab === "tim" ? (
          <>
            <Button variant="outline" onClick={doExportCsv}><Download className="h-4 w-4" /> CSV</Button>
            <Button variant="outline" onClick={doExportExcel}><FileSpreadsheet className="h-4 w-4" /> Excel</Button>
            <Button variant="outline" onClick={doPrint}><Printer className="h-4 w-4" /> Cetak</Button>
          </>
        ) : undefined} />

      <div className="flex gap-1.5 overflow-x-auto">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-bold transition ${tab === t.key ? "bg-teal-700 text-white shadow-sm" : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ================= TAB 1: PENUGASAN TIM PER PENGAJUAN ================= */}
      {tab === "tim" && (
        activeApps.length === 0 ? (
          <EmptyState title="Tidak ada pengajuan aktif" message="Penugasan dilakukan pada pengajuan yang sedang diproses." />
        ) : (
          <div className="space-y-4">
            {activeApps.map((a) => {
              const as = (asesorMap[a.id] ?? []).filter((x) => x.is_active);
              const history = (asesorMap[a.id] ?? []).filter((x) => !x.is_active);
              const complete = as.length >= TEAM_SIZE;
              return (
                <Card key={a.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-[#0F2E4C]">{a.application_number} — {a.profiles?.full_name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {APPLICATION_TYPE_LABEL[a.type]} • {a.professions?.name ?? "-"} • {a.facilities?.name ?? "-"} • {APPLICATION_STATUS_LABEL[a.status]}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={complete ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}>
                        {complete ? "Penugasan Lengkap" : "Belum Lengkap Penugasan Asesor"}
                      </Badge>
                      <Badge tone="bg-slate-100 text-slate-600 border-slate-200">{as.length}/{TEAM_SIZE} Asesor</Badge>
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl border border-slate-200 p-4">
                    <div className="mb-2.5 flex items-center justify-between">
                      <p className="flex items-center gap-1.5 text-sm font-bold text-[#0F2E4C]"><Users className="h-4 w-4 text-teal-700" /> Tim Asesor Penilai</p>
                      {as.length < TEAM_SIZE && (
                        <Button size="sm" variant="outline" onClick={() => { setModal({ appId: a.id }); setPick(""); setPickDue(""); }}>
                          <UserPlus className="h-3.5 w-3.5" /> Tugaskan Asesor
                        </Button>
                      )}
                    </div>
                    {/* 3 slot tetap */}
                    <div className="grid gap-2 sm:grid-cols-3">
                      {[0, 1, 2].map((slot) => {
                        const x = as[slot];
                        return (
                          <div key={slot} className={`rounded-lg p-2.5 text-xs ${x ? "bg-teal-50/60 border border-teal-200" : "border border-dashed border-slate-300 bg-slate-50/60"}`}>
                            {x ? (
                              <>
                                <p className="font-bold text-[#0F2E4C]">{slot + 1}. {x.profiles?.full_name}</p>
                                <p className="text-slate-500">{x.profiles?.username} • {fmtDate(x.assigned_at)}</p>
                                <div className="mt-1.5 flex items-center justify-between">
                                  <span className="text-[10px] text-slate-400">Batas: {x.due_date ? fmtDate(x.due_date) : "-"}</span>
                                  <Button size="sm" variant="ghost" loading={busyRow === x.id}
                                    onClick={() => setConfirm({ id: x.id, name: x.profiles?.full_name ?? "asesor" })} title="Nonaktifkan (penugasan ulang)">
                                    <UserMinus className="h-3.5 w-3.5 text-rose-500" />
                                  </Button>
                                </div>
                              </>
                            ) : (
                              <p className="text-slate-400">Slot {slot + 1} — kosong</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {!complete && (
                      <p className="mt-2 text-[10px] text-orange-600">
                        Belum lengkap ({TEAM_SIZE - as.length} asesor lagi) — lengkapi sebelum proses penilaian dimulai.
                      </p>
                    )}
                    {history.length > 0 && (
                      <div className="mt-3 border-t border-slate-100 pt-2">
                        <button className="flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline"
                          onClick={() => setHistoryOpen(historyOpen === a.id ? null : a.id)}>
                          <History className="h-3.5 w-3.5" /> Riwayat perubahan penugasan ({history.length})
                        </button>
                        {historyOpen === a.id && (
                          <div className="mt-2 space-y-1">
                            {history.map((h) => (
                              <p key={h.id} className="rounded bg-slate-50 p-2 text-[11px] text-slate-500">
                                {h.profiles?.full_name ?? "-"} • ditugaskan {fmtDate(h.assigned_at)} • dinonaktifkan (penugasan ulang)
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )
      )}

      {/* ================= TAB 2: RINGKASAN PER ASESOR ================= */}
      {tab === "ringkasan" && (
        assessors.length === 0 ? (
          <EmptyState title="Belum ada akun Asesor" message="Buat akun Asesor pada tab Kelola Akun Asesor."
            action={<Button size="sm" onClick={() => setTab("akun")}>Kelola Akun Asesor</Button>} />
        ) : (
          <div className="space-y-3">
            {assessors.map((s) => {
              const rows = activeApps
                .map((a) => ({ a, as: (asesorMap[a.id] ?? []).filter((x) => x.is_active && x.assessor_id === s.id) }))
                .filter((r) => r.as.length > 0);
              const done = rows.filter((r) => ["dalam_penilaian", "menunggu_rekomendasi", "menunggu_persetujuan", "disetujui", "selesai"].includes(r.a.status)).length;
              return (
                <Card key={s.id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-[#0F2E4C]"><ShieldCheck className="mr-1.5 inline h-4 w-4 text-teal-700" /> {s.full_name} <span className="text-xs font-normal text-slate-400">({s.username})</span></p>
                    <Badge tone="bg-teal-50 text-teal-700 border-teal-200">{rows.length} Asesi ditangani</Badge>
                  </div>
                  {rows.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-400">Belum ada Asesi yang ditugaskan kepadanya.</p>
                  ) : (
                    <div className="mt-2.5 space-y-1.5">
                      <div className="h-1.5 w-full rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-teal-600" style={{ width: `${rows.length ? (done / rows.length) * 100 : 0}%` }} />
                      </div>
                      <p className="text-[10px] text-slate-400">Progres penilaian: {done}/{rows.length} tahap lanjut</p>
                      {rows.slice(0, 6).map(({ a }) => (
                        <p key={a.id} className="truncate text-xs text-slate-600">
                          • {a.application_number} — {a.profiles?.full_name} <span className="text-slate-400">({APPLICATION_STATUS_LABEL[a.status]})</span>
                        </p>
                      ))}
                      {rows.length > 6 && <p className="text-[10px] text-slate-400">+{rows.length - 6} lainnya...</p>}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )
      )}

      {/* ================= TAB 3: KELOLA AKUN ASESOR ================= */}
      {tab === "akun" && (
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-[#0F2E4C]">Akun Asesor</h3>
              <p className="text-[11px] text-slate-400">Buat, aktifkan/nonaktifkan, dan reset password akun Asesor — oleh {forSuperadmin ? "Superadmin" : "Operator Dinkes"}.</p>
            </div>
            <Button onClick={() => { setAccModal(true); setNewPw(null); setAccForm({}); }}><UserPlus className="h-4 w-4" /> Buat Akun Asesor</Button>
          </div>
          {accounts.length === 0 ? (
            <EmptyState title="Belum ada akun Asesor" message="Buat akun Asesor terlebih dahulu sebelum melakukan penugasan." />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    {["Nama", "Username", "Status", "Aksi"].map((h) => (
                      <th key={h} className="px-3 py-2 text-left text-xs font-bold uppercase tracking-wide text-slate-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {accounts.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 text-xs font-bold text-[#0F2E4C]">{r.full_name}</td>
                      <td className="px-3 py-2 text-xs text-slate-600">{r.username}</td>
                      <td className="px-3 py-2">
                        <Badge tone={r.status === "aktif" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200"}>{r.status}</Badge>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex gap-1">
                          <Button size="sm" variant="ghost" title="Reset password" loading={busyAcc === r.id}
                            onClick={() => accAction(r, "reset_password")}><KeyRound className="h-3.5 w-3.5 text-teal-600" /></Button>
                          {r.status === "aktif" ? (
                            <Button size="sm" variant="ghost" title="Nonaktifkan akun" loading={busyAcc === r.id}
                              onClick={() => accAction(r, "ban")}><Ban className="h-3.5 w-3.5 text-orange-500" /></Button>
                          ) : (
                            <Button size="sm" variant="ghost" title="Aktifkan akun" loading={busyAcc === r.id}
                              onClick={() => accAction(r, "unban")}><RotateCcw className="h-3.5 w-3.5 text-teal-600" /></Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {newPw && (
            <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50 p-4">
              <p className="text-xs font-bold text-teal-800">Password sementara (tampil sekali — salin sekarang):</p>
              <p className="mt-1 font-mono text-lg font-bold text-teal-900">{newPw}</p>
            </div>
          )}
        </Card>
      )}

      {/* Modal tugaskan asesor */}
      <Modal open={!!modal} onClose={() => setModal(null)} title="Tugaskan Asesor">
        <div className="space-y-4">
          <Field label="Asesor" required hint="Tim terdiri atas tepat 3 Asesor aktif — sistem menolak penugasan ganda dan asesor ke-4">
            <Select value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">- Pilih Asesor -</option>
              {(modal ? assessors.filter((s) => !(asesorMap[modal.appId] ?? []).some((x) => x.is_active && x.assessor_id === s.id)) : assessors)
                .map((o) => {
                  const prior = modal ? (asesorMap[modal.appId] ?? []).some((x) => x.assessor_id === o.id && !x.is_active) : false;
                  return <option key={o.id} value={o.id}>{o.full_name} ({o.username}){prior ? " — penugasan ulang" : ""}</option>;
                })}
            </Select>
          </Field>
          <Field label="Batas Waktu Penilaian">
            <Input type="date" value={pickDue} onChange={(e) => setPickDue(e.target.value)} />
          </Field>
          <Button className="w-full" loading={busy} onClick={assignAssessor}>Tugaskan Asesor</Button>
        </div>
      </Modal>

      {/* Modal buat akun asesor */}
      <Modal open={accModal} onClose={() => setAccModal(false)} title="Buat Akun Asesor" wide>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Username" required hint="3-30 karakter huruf kecil/angka. Digunakan untuk login.">
            <Input value={accForm.username ?? ""} onChange={(e) => setAccForm((f) => ({ ...f, username: e.target.value }))} autoCapitalize="none" />
          </Field>
          <Field label="Nama Lengkap" required><Input value={accForm.full_name ?? ""} onChange={(e) => setAccForm((f) => ({ ...f, full_name: e.target.value }))} /></Field>
          <Field label="NIK"><Input value={accForm.nik ?? ""} onChange={(e) => setAccForm((f) => ({ ...f, nik: e.target.value }))} /></Field>
          <Field label="Telepon"><Input value={accForm.phone ?? ""} onChange={(e) => setAccForm((f) => ({ ...f, phone: e.target.value }))} /></Field>
          <Field label="Email Kontak"><Input type="email" value={accForm.contact_email ?? ""} onChange={(e) => setAccForm((f) => ({ ...f, contact_email: e.target.value }))} /></Field>
        </div>
        <p className="mt-3 rounded-lg bg-slate-50 p-3 text-[11px] text-slate-500">
          Akun dibuat dengan role <b>Asesor</b>. Sistem menerbitkan password sementara yang tampil sekali.
        </p>
        <Button className="mt-4 w-full" loading={fnBusy} onClick={createAsesorAccount}>Buat Akun Asesor</Button>
      </Modal>

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return;
          const row = Object.values(asesorMap).flat().find((x) => x.id === confirm.id) as AssessorAssignment | undefined;
          if (row) removeAssessor(row);
          setConfirm(null);
        }}
        title="Nonaktifkan Penugasan Asesor"
        message={`Nonaktifkan penugasan ${confirm?.name ?? ""}? Riwayat penugasan tetap tercatat dan dapat ditugaskan ulang kapan saja.`}
        confirmLabel="Ya, Nonaktifkan" danger
      />
    </div>
  );
}
