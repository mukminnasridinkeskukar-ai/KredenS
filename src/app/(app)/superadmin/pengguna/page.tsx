"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ShieldCheck, FileText, Ban, RotateCcw, Trash2, KeyRound, UserPlus, Upload, Download } from "lucide-react";
import { PageHeader, Badge, Button, Modal, Field, Input, Select, Textarea, ConfirmDialog, useToast, Spinner, Card } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { FileUpload } from "@/components/FileUpload";
import { getSupabase, dbErrorMessage } from "@/lib/supabase";
import { ROLE_LABEL } from "@/lib/constants";
import { parseCsv } from "@/lib/utils";
import type { Profile, UserRole } from "@/lib/types";

interface Row {
  id: string;
  username: string;
  name: string;
  role: string;
  roleLabel: string;
  email: string;
  phone: string;
  facility: string;
  status: string;
}

interface Invoker {
  invoke: (name: string, opts: { body: unknown }) => Promise<{ data: unknown; error: { message: string } | null }>;
}

const EDGE_FN = "admin-user-actions";

export default function SuperadminPenggunaPage() {
  const { push } = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [modal, setModal] = useState<null | "add">(null);
  const [form, setForm] = useState<Record<string, string>>({ role: "asesi" });
  const [busy, setBusy] = useState(false);
  const [fnReady, setFnReady] = useState<boolean | null>(null);
  const [confirmDel, setConfirmDel] = useState<Row | null>(null);
  const [resetModal, setResetModal] = useState<Row | null>(null);
  const [newPw, setNewPw] = useState<string | null>(null);
  const [importModal, setImportModal] = useState(false);
  const [importText, setImportText] = useState("");
  const [importing, setImporting] = useState(false);
  const [importReport, setImportReport] = useState<{ ok: number; fail: number; dup: number; lines: string[] } | null>(null);
  const [busyRow, setBusyRow] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = getSupabase()!;
    const [{ data: profiles }, { data: roles }, { data: fmaps }, { data: facilities }] = await Promise.all([
      sb.from("profiles").select("*").order("created_at", { ascending: false }).limit(1000),
      sb.from("user_roles").select("user_id, role").eq("is_active", true),
      sb.from("facility_users").select("user_id, facility_id"),
      sb.from("facilities").select("id, name"),
    ]);
    const roleMap: Record<string, string> = {};
    for (const r of (roles as { user_id: string; role: string }[]) ?? []) roleMap[r.user_id] ??= r.role;
    const facMap: Record<string, string> = {};
    for (const f of (facilities as { id: string; name: string }[]) ?? []) facMap[f.id] = f.name;
    const facOf: Record<string, string> = {};
    for (const f of (fmaps as { user_id: string; facility_id: string }[]) ?? []) facOf[f.user_id] ??= facMap[f.facility_id] ?? f.facility_id;
    setRows(((profiles as Profile[]) ?? []).map((p) => ({
      id: p.id,
      username: p.username,
      name: p.full_name,
      role: roleMap[p.id] ?? "asesi",
      roleLabel: ROLE_LABEL[(roleMap[p.id] ?? "asesi") as UserRole] ?? "Asesi",
      email: p.email ?? "-",
      phone: p.phone ?? "-",
      facility: facOf[p.id] ?? "-",
      status: p.status,
    })));
  }, []);

  useEffect(() => { load(); }, [load]);

  // Probe ketersediaan edge function sekali
  useEffect(() => {
    (async () => {
      const sb = getSupabase();
      if (!sb) return;
      try {
        const { error } = await (sb.functions as unknown as Invoker).invoke(EDGE_FN, { body: { action: "ping" } });
        setFnReady(!error || !error.message?.includes("not found"));
      } catch {
        setFnReady(false);
      }
    })();
  }, []);

  async function invokeAdmin(body: Record<string, unknown>): Promise<{ ok: boolean; data?: Record<string, unknown>; msg?: string }> {
    const sb = getSupabase()!;
    const { data, error } = await (sb.functions as unknown as Invoker).invoke(EDGE_FN, { body });
    if (error) {
      const m = error.message ?? "";
      if (m.includes("not found") || m.includes("Failed to fetch") || m.includes("non-2xx")) {
        return { ok: false, msg: "Edge Function belum dideploy. Jalankan: supabase functions deploy admin-user-actions (lihat PANDUAN_DEPLOYMENT.md)." };
      }
      return { ok: false, msg: m };
    }
    const res = data as Record<string, unknown>;
    if (res?.error) return { ok: false, msg: String(res.error) };
    return { ok: true, data: res };
  }

  async function createUser() {
    if (!/^[a-z0-9._-]{3,30}$/.test((form.username ?? "").trim())) {
      push("Username wajib 3-30 karakter (huruf kecil, angka, . _ -).", "error"); return;
    }
    if (!form.full_name) { push("Nama lengkap wajib.", "error"); return; }
    setBusy(true);
    try {
      const res = await invokeAdmin({
        action: "create",
        username: form.username.trim(), full_name: form.full_name, role: form.role,
        facility_id: form.facility_id || null, profession_id: form.profession_id || null,
        nik: form.nik || null, phone: form.phone || null, contact_email: form.contact_email || null,
        employment_status: form.employment_status || null,
      });
      if (!res.ok) { push(res.msg ?? "Gagal membuat akun.", "error"); return; }
      setNewPw(String(res.data?.temp_password ?? ""));
      push(`Akun ${form.username} berhasil dibuat.`);
      setForm({ role: "asesi" });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(row: Row) {
    setBusy(true);
    try {
      const res = await invokeAdmin({ action: "reset_password", user_id: row.id });
      if (!res.ok) { push(res.msg ?? "Gagal reset password.", "error"); return; }
      setNewPw(String(res.data?.temp_password ?? ""));
      push(`Password ${row.username} direset. Berikan password sementara secara aman.`);
    } finally {
      setBusy(false);
    }
  }

  async function toggleBan(row: Row) {
    const action = row.status === "nonaktif" ? "unban" : "ban";
    setBusyRow(row.id);
    try {
      const res = await invokeAdmin({ action, user_id: row.id });
      if (!res.ok) { push(res.msg ?? "Gagal.", "error"); return; }
      push(action === "ban" ? `Akun ${row.username} dinonaktifkan.` : `Akun ${row.username} diaktifkan kembali.`);
      await load();
    } finally {
      setBusyRow(null);
    }
  }

  async function deleteUser(row: Row) {
    setBusyRow(row.id);
    try {
      const res = await invokeAdmin({ action: "delete", user_id: row.id });
      if (!res.ok) { push(res.msg ?? "Gagal menghapus akun.", "error"); return; }
      push(`Akun ${row.username} dihapus permanen.`);
      await load();
    } finally {
      setBusyRow(null);
    }
  }

  async function changeRole(row: Row, newRole: string) {
    // Konfirmasi tambahan saat menurunkan/mengubah superadmin lain
    if (row.role === "superadmin" && newRole !== "superadmin") {
      const sure = window.confirm(`Ubah role superadmin "${row.username}" menjadi ${ROLE_LABEL[newRole as UserRole]}? Pastikan selalu ada minimal satu superadmin aktif.`);
      if (!sure) return;
    }
    setBusyRow(row.id);
    try {
      const sb = getSupabase()!;
      // Ubah HANYA baris role aktif — baris historis (is_active=false) tidak boleh terpengaruh.
      const { data, error, count } = await sb.from("user_roles")
        .update({ role: newRole as UserRole }, { count: "exact" })
        .eq("user_id", row.id)
        .eq("is_active", true)
        .select("id");
      if (error) { push(dbErrorMessage(error), "error"); return; }
      if (!count) {
        push(`${row.username} belum memiliki baris role aktif — buat role melalui Edge Function atau SQL Editor.`, "error");
        return;
      }
      push(`Role ${row.username} diubah menjadi ${ROLE_LABEL[newRole as UserRole]} (${count} baris).`);
      await load();
    } finally {
      setBusyRow(null);
    }
  }

  async function runImport() {
    setImportReport(null);
    const parsed = parseCsv(importText);
    if (parsed.length < 2) { setImportReport({ ok: 0, fail: 0, dup: 0, lines: ["CSV kosong / hanya header."] }); return; }
    const header = parsed[0].map((h) => h.trim().toLowerCase());
    const idx = (n: string) => header.indexOf(n);
    let ok = 0, fail = 0, dup = 0;
    const lines: string[] = [];
    setImporting(true);
    try {
      for (let i = 1; i < parsed.length; i++) {
        const r = parsed[i];
        const username = (r[idx("username")] ?? "").trim().toLowerCase();
        const fullName = (r[idx("nama")] ?? "").trim();
        const role = ((r[idx("role")] ?? "asesi").trim().toLowerCase()) || "asesi";
        if (!/^[a-z0-9._-]{3,30}$/.test(username) || !fullName) {
          fail++; lines.push(`Baris ${i + 1} GAGAL: username/nama tidak valid.`); continue;
        }
        if (!Object.keys(ROLE_LABEL).includes(role)) {
          fail++; lines.push(`Baris ${i + 1} GAGAL: role tidak dikenal (${role}).`); continue;
        }
        const existing = (rows ?? []).find((x) => x.username === username);
        if (existing) { dup++; lines.push(`Baris ${i + 1} DUPLIKAT: username ${username} sudah ada.`); continue; }
        const res = await invokeAdmin({
          action: "create", username, full_name: fullName, role,
          nik: (r[idx("nik")] ?? "").trim() || null,
          phone: (r[idx("telepon")] ?? "").trim() || null,
          contact_email: (r[idx("email")] ?? "").trim() || null,
          facility_id: (r[idx("fasilitas_id")] ?? "").trim() || null,
          profession_id: (r[idx("profesi_id")] ?? "").trim() || null,
        });
        // Password sementara WAJIB dilaporkan — tanpa ini akun tidak dapat dipakai.
        if (res.ok) {
          ok++;
          const pw = res.data?.temp_password ? String(res.data.temp_password) : "?";
          lines.push(`Baris ${i + 1} BERHASIL: ${username} — password sementara: ${pw}`);
        } else {
          fail++; lines.push(`Baris ${i + 1} GAGAL: ${res.msg}`);
        }
      }
      setImportReport({ ok, fail, dup, lines });
      await load();
    } finally {
      setImporting(false);
    }
  }

  if (rows === null) return <Spinner label="Memuat pengguna..." />;

  return (
    <div className="space-y-5">
      <PageHeader title="Manajemen Pengguna"
        subtitle="Buat akun Operator/Kepala Puskesmas/Asesor, reset password aman, nonaktifkan, hapus, dan import massal"
        actions={
          <>
            <Button variant="outline" onClick={() => { setImportModal(true); setImportReport(null); }}><Upload className="h-4 w-4" /> Import CSV</Button>
            <Button onClick={() => { setForm({ role: "asesi" }); setModal("add"); }}><UserPlus className="h-4 w-4" /> Buat Akun</Button>
          </>
        } />

      {fnReady === false && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
          <b>Edge Function belum dideploy:</b> fitur buat akun, reset password, nonaktifkan, dan hapus akun memerlukan
          fungsi <code>admin-user-actions</code> di sisi Supabase. Jalankan <code>supabase functions deploy admin-user-actions</code>
          (panduan di PANDUAN_DEPLOYMENT.md). Data pengguna tetap dapat dilihat dan diubah role-nya.
        </div>
      )}

      <DataTable<Row>
        columns={[
          { key: "username", header: "Username", sortValue: (r) => r.username },
          { key: "name", header: "Nama", sortValue: (r) => r.name },
          { key: "role", header: "Role", render: (r) => (
            <Select value={r.role} disabled={busyRow === r.id} onChange={(e) => changeRole(r, e.target.value)} className="w-40 text-xs">
              {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          ) },
          { key: "email", header: "Email Kontak" },
          { key: "phone", header: "Telepon" },
          { key: "facility", header: "Fasilitas" },
          { key: "status", header: "Status", render: (r) => (
            <Badge tone={r.status === "aktif" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200"}>{r.status}</Badge>
          ) },
          { key: "aksi", header: "Aksi", render: (r) => (
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" title="Reset password" onClick={() => { setResetModal(r); setNewPw(null); }}><KeyRound className="h-3.5 w-3.5 text-teal-600" /></Button>
              <Button size="sm" variant="ghost" title={r.status === "nonaktif" ? "Aktifkan" : "Nonaktifkan"} loading={busyRow === r.id}
                onClick={() => {
                  if (r.status === "nonaktif") { toggleBan(r); return; }
                  const sure = window.confirm(`Nonaktifkan akun "${r.username}"? Pengguna tidak dapat login sampai diaktifkan kembali.`);
                  if (sure) toggleBan(r);
                }}>
                {r.status === "nonaktif" ? <RotateCcw className="h-3.5 w-3.5 text-teal-600" /> : <Ban className="h-3.5 w-3.5 text-orange-500" />}
              </Button>
              <Button size="sm" variant="ghost" title="Hapus" onClick={() => setConfirmDel(r)}><Trash2 className="h-3.5 w-3.5 text-rose-500" /></Button>
            </div>
          ) },
        ]}
        rows={rows}
        searchKeys={["username", "name", "email"]}
      />

      <Modal open={modal === "add"} onClose={() => setModal(null)} title="Buat Akun Pengguna" wide>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Username" required hint="3-30 karakter huruf kecil/angka. Digunakan untuk login.">
            <Input value={form.username ?? ""} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} autoCapitalize="none" />
          </Field>
          <Field label="Role" required>
            <Select value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}>
              {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Nama Lengkap" required><Input value={form.full_name ?? ""} onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))} /></Field>
          <Field label="NIK"><Input value={form.nik ?? ""} onChange={(e) => setForm((f) => ({ ...f, nik: e.target.value }))} /></Field>
          <Field label="Telepon"><Input value={form.phone ?? ""} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} /></Field>
          <Field label="Email Kontak"><Input type="email" value={form.contact_email ?? ""} onChange={(e) => setForm((f) => ({ ...f, contact_email: e.target.value }))} /></Field>
          <Field label="Fasilitas Kesehatan" hint="Wajib untuk Kepala Puskesmas — otomatis menjadi kepala fasilitas">
            <FacilitySelect value={form.facility_id ?? ""} onChange={(v) => setForm((f) => ({ ...f, facility_id: v }))} />
          </Field>
          <Field label="Profesi" hint="Untuk role Asesi">
            <ProfessionSelect value={form.profession_id ?? ""} onChange={(v) => setForm((f) => ({ ...f, profession_id: v }))} />
          </Field>
          <Field label="Status Kepegawaian"><Input value={form.employment_status ?? ""} onChange={(e) => setForm((f) => ({ ...f, employment_status: e.target.value }))} /></Field>
        </div>
        <p className="mt-3 rounded-lg bg-slate-50 p-3 text-[11px] text-slate-500">
          Sistem menerbitkan <b>password sementara</b> yang ditampilkan sekali dan tidak disimpan plaintext.
          Akun menerima notifikasi setelah dibuat.
        </p>
        <Button className="mt-4 w-full" loading={busy} onClick={createUser}>Buat Akun</Button>
        {newPw && modal === "add" && (
          <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50 p-4">
            <p className="text-xs font-bold text-teal-800">Password sementara (tampil sekali — salin sekarang):</p>
            <p className="mt-1 font-mono text-lg font-bold text-teal-900">{newPw}</p>
          </div>
        )}
      </Modal>

      <Modal open={!!resetModal} onClose={() => setResetModal(null)} title={`Reset Password — ${resetModal?.username ?? ""}`}>
        <p className="text-sm text-slate-600">
          Sistem menerbitkan password sementara sekali pakai. Pengguna tidak dapat melihat password lama (tidak pernah
          disimpan plaintext). Pengguna wajib mengganti password setelah login.
        </p>
        {newPw ? (
          <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-4">
            <p className="text-xs font-bold text-teal-800">Password sementara (tampil sekali):</p>
            <p className="mt-1 font-mono text-lg font-bold text-teal-900">{newPw}</p>
          </div>
        ) : (
          <Button className="mt-4 w-full" loading={busy} onClick={() => resetModal && resetPassword(resetModal)}>
            <KeyRound className="h-4 w-4" /> Reset Password Sekarang
          </Button>
        )}
      </Modal>

      <ConfirmDialog
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        onConfirm={() => confirmDel && deleteUser(confirmDel)}
        title="Hapus Akun"
        message={`Akun ${confirmDel?.username ?? ""} beserta seluruh datanya akan dihapus permanen (cascade). Lanjutkan?`}
        danger
      />

      <Modal open={importModal} onClose={() => setImportModal(false)} title="Import Akun Massal (CSV)" wide>
        <p className="mb-2 text-xs text-slate-500">
          Kolom CSV (header): <b>username; nama; role; nik; telepon; email; fasilitas_id; profesi_id</b>.
          Role: superadmin / operator / kepala_puskesmas / asesor / asesi. Duplikat username dilewati.
          Setiap baris menghasilkan password sementara.
        </p>
        <p className="mb-2 rounded-lg bg-slate-50 p-2 font-mono text-[10px] text-slate-500">
          username;nama;role;nik;telepon;email;fasilitas_id;profesi_id
        </p>
        <Textarea className="min-h-[160px] font-mono text-xs" value={importText}
          onChange={(e) => setImportText(e.target.value)} placeholder="Tempel isi CSV di sini..." />
        <Button className="mt-3 w-full" loading={importing} onClick={runImport}>Proses Import</Button>
        {importReport && (
          <Card className="mt-4 p-4">
            <p className="text-sm font-bold text-[#0F2E4C]">
              Laporan Import — <span className="text-emerald-600">Berhasil: {importReport.ok}</span> •{" "}
              <span className="text-rose-600">Gagal: {importReport.fail}</span> •{" "}
              <span className="text-amber-600">Duplikat: {importReport.dup}</span>
            </p>
            <div className="mt-2 max-h-48 overflow-y-auto rounded-lg bg-slate-50 p-2 font-mono text-[10px] text-slate-600">
              {importReport.lines.map((l, i) => <p key={i}>{l}</p>)}
            </div>
          </Card>
        )}
      </Modal>
    </div>
  );
}

function FacilitySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [opts, setOpts] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.from("facilities").select("id, name").eq("is_active", true).order("name").then(({ data }) => setOpts((data as { id: string; name: string }[]) ?? []));
  }, []);
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">- Pilih -</option>
      {opts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </Select>
  );
}

function ProfessionSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [opts, setOpts] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.from("professions").select("id, name").eq("is_active", true).order("name").then(({ data }) => setOpts((data as { id: string; name: string }[]) ?? []));
  }, []);
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">- Pilih -</option>
      {opts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </Select>
  );
}
