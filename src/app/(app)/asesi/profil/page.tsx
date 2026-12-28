"use client";
import { useCallback, useEffect, useState } from "react";
import { Plus, Save, Trash2, GraduationCap, Briefcase, IdCard, Camera } from "lucide-react";
import { PageHeader, Card, Field, Input, Select, Button, Modal, ConfirmDialog, useToast, Spinner, Badge } from "@/components/ui";
import { FileUpload } from "@/components/FileUpload";
import { useAuth } from "@/lib/auth";
import { getSupabase, dbErrorMessage } from "@/lib/supabase";
import { EMPLOYMENT_STATUS_OPTIONS, EDUCATION_OPTIONS } from "@/lib/constants";
import { fetchFacilities, fetchProfessions } from "@/lib/queries";
import type { EducationRecord, EmploymentRecord, Facility, Profession, ProfessionalLicense } from "@/lib/types";
import { fmtDate } from "@/lib/utils";

export default function AsesiProfilPage() {
  const { user, profile, refreshProfile } = useAuth();
  const { push } = useToast();
  const [professions, setProfessions] = useState<Profession[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [edu, setEdu] = useState<EducationRecord[]>([]);
  const [emp, setEmp] = useState<EmploymentRecord[]>([]);
  const [licenses, setLicenses] = useState<ProfessionalLicense[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [subSaving, setSubSaving] = useState(false);
  const [modal, setModal] = useState<null | "edu" | "emp" | "lic">(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState<EducationRecord | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    const sb = getSupabase()!;
    const [p, f] = await Promise.all([fetchProfessions(sb), fetchFacilities(sb)]);
    setProfessions(p); setFacilities(f);
    const [e1, e2, e3] = await Promise.all([
      sb.from("education_records").select("*").eq("user_id", user.id).order("created_at"),
      sb.from("employment_records").select("*").eq("user_id", user.id).order("created_at"),
      sb.from("professional_licenses").select("*").eq("user_id", user.id).order("created_at"),
    ]);
    setEdu((e1.data as EducationRecord[]) ?? []);
    setEmp((e2.data as EmploymentRecord[]) ?? []);
    setLicenses((e3.data as ProfessionalLicense[]) ?? []);
    setLoaded(true);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  function upd(k: string, v: string) { setForm((f) => ({ ...f, [k]: v })); }

  async function saveProfile() {
    setSaving(true);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("profiles").update({
        full_name: form.full_name, nik: form.nik, place_of_birth: form.place_of_birth,
        date_of_birth: form.date_of_birth, gender: form.gender || null, address: form.address,
        phone: form.phone, email: form.email, profession_id: form.profession_id || null,
        facility_id: form.facility_id || null, employment_status: form.employment_status,
        education_level: form.education_level,
      }).eq("id", user!.id);
      if (error) { push(dbErrorMessage(error), "error"); return; }
      await refreshProfile();
      push("Profil berhasil disimpan.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadPhoto(res: { path: string }) {
    const sb = getSupabase()!;
    // Simpan referensi baru dulu; file lama dihapus HANYA setelah update sukses
    // (menghindari photo_url menunjuk file yang sudah terhapus).
    const { error } = await sb.from("profiles").update({ photo_url: res.path }).eq("id", user!.id);
    if (error) { push(dbErrorMessage(error), "error"); return; }
    if (profile?.photo_url && profile.photo_url !== res.path) {
      await sb.storage.from("profile-photos").remove([profile.photo_url]);
    }
    await refreshProfile();
    push("Foto profil diperbarui.");
  }

  async function addEdu() {
    if (!form.edu_degree || !form.edu_institution?.trim()) {
      push("Jenjang dan institusi wajib diisi.", "error"); return;
    }
    setSubSaving(true);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("education_records").insert({
        user_id: user!.id, degree: form.edu_degree, institution: form.edu_institution,
        major: form.edu_major || null, start_year: form.edu_start ? parseInt(form.edu_start) : null,
        end_year: form.edu_end ? parseInt(form.edu_end) : null,
      });
      if (error) { push(dbErrorMessage(error), "error"); return; }
      setModal(null); setForm({}); await load(); push("Riwayat pendidikan ditambahkan.");
    } finally {
      setSubSaving(false);
    }
  }

  async function addEmp() {
    if (!form.emp_position?.trim()) {
      push("Posisi / jabatan wajib diisi.", "error"); return;
    }
    setSubSaving(true);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("employment_records").insert({
        user_id: user!.id, facility_id: form.emp_facility || null, position: form.emp_position,
        employment_status: form.emp_status || null, start_date: form.emp_start || null,
        end_date: form.emp_end || null, sk_number: form.emp_sk || null,
      });
      if (error) { push(dbErrorMessage(error), "error"); return; }
      setModal(null); setForm({}); await load(); push("Riwayat pekerjaan ditambahkan.");
    } finally {
      setSubSaving(false);
    }
  }

  async function addLicense() {
    if (!form.lic_type || !form.lic_number?.trim()) {
      push("Jenis dan nomor STR/SIP wajib diisi.", "error"); return;
    }
    setSubSaving(true);
    try {
      const sb = getSupabase()!;
      const { error } = await sb.from("professional_licenses").insert({
        user_id: user!.id, license_type: form.lic_type, license_number: form.lic_number,
        issue_date: form.lic_issue || null, expiry_date: form.lic_expiry || null,
        issuing_authority: form.lic_authority || null,
      });
      if (error) { push(dbErrorMessage(error), "error"); return; }
      setModal(null); setForm({}); await load(); push("Dokumen izin praktik ditambahkan.");
    } finally {
      setSubSaving(false);
    }
  }

  async function removeEdu(id: string) {
    const sb = getSupabase()!;
    const { error } = await sb.from("education_records").delete().eq("id", id);
    if (error) { push(dbErrorMessage(error), "error"); return; }
    await load(); push("Riwayat pendidikan dihapus.");
  }

  if (!loaded || !profile) return <Spinner label="Memuat profil..." />;

  const pf: Record<string, string> = {
    full_name: profile.full_name ?? "", nik: profile.nik ?? "", place_of_birth: profile.place_of_birth ?? "",
    date_of_birth: profile.date_of_birth ?? "", gender: profile.gender ?? "", address: profile.address ?? "",
    phone: profile.phone ?? "", email: profile.email ?? "", profession_id: profile.profession_id ?? "",
    facility_id: profile.facility_id ?? "", employment_status: profile.employment_status ?? "",
    education_level: profile.education_level ?? "",
  };
  const merged = { ...pf, ...form };

  return (
    <div className="space-y-5">
      <PageHeader title="Profil" subtitle="Data diri, profesi, fasilitas kesehatan, dan dokumen keprofesian" />

      <div className="grid gap-5 lg:grid-cols-[1fr_2fr]">
        <div className="space-y-5">
          <Card className="p-5 text-center">
            <PhotoImg path={profile.photo_url} />
            <p className="mt-3 font-bold text-[#0F2E4C]">{profile.full_name}</p>
            <p className="text-xs text-slate-500">{profile.username}</p>
            <div className="mt-4">
              <FileUpload bucket="profile-photos" folder={user!.id} label={profile.photo_url ? "Ganti Foto Profil" : "Unggah Foto Profil"}
                accept="image/jpeg,image/png,image/webp" onUploaded={uploadPhoto} />
            </div>
            <p className="mt-2 text-[10px] text-slate-400">JPG/PNG/WEBP maks 2 MB — tersimpan pada bucket privat.</p>
          </Card>

          <Card className="p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#0F2E4C]"><IdCard className="h-4 w-4 text-teal-700" /> Izin Praktik (STR & SIP)</h3>
            <div className="mt-3 space-y-2">
              {licenses.length === 0 && <p className="text-xs text-slate-400">Belum ada STR/SIP tercatat.</p>}
              {licenses.map((l) => (
                <div key={l.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <Badge tone="bg-sky-50 text-sky-700 border-sky-200">{l.license_type.toUpperCase()}</Badge>
                    <span className={l.expiry_date && new Date(l.expiry_date) < new Date() ? "font-bold text-rose-600" : "text-slate-400"}>
                      {l.expiry_date ? `s.d. ${fmtDate(l.expiry_date)}` : "berlaku seumur hidup (STR WNI)"}
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono font-bold text-[#0F2E4C]">{l.license_number}</p>
                  <p className="text-slate-500">{l.issuing_authority ?? "-"}</p>
                </div>
              ))}
              <Button size="sm" variant="outline" onClick={() => setModal("lic")}><Plus className="h-3.5 w-3.5" /> Tambah STR / SIP</Button>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="mb-4 text-sm font-bold text-[#0F2E4C]">Data Diri & Profesi</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama Lengkap" required><Input value={merged.full_name} onChange={(e) => upd("full_name", e.target.value)} /></Field>
              <Field label="NIK" hint="16 digit"><Input value={merged.nik} onChange={(e) => upd("nik", e.target.value.replace(/\D/g, "").slice(0, 16))} inputMode="numeric" /></Field>
              <Field label="Tempat Lahir"><Input value={merged.place_of_birth} onChange={(e) => upd("place_of_birth", e.target.value)} /></Field>
              <Field label="Tanggal Lahir"><Input type="date" value={merged.date_of_birth} onChange={(e) => upd("date_of_birth", e.target.value)} /></Field>
              <Field label="Jenis Kelamin">
                <Select value={merged.gender} onChange={(e) => upd("gender", e.target.value)}>
                  <option value="">- Pilih -</option><option value="L">Laki-laki</option><option value="P">Perempuan</option>
                </Select>
              </Field>
              <Field label="Status Kepegawaian">
                <Select value={merged.employment_status} onChange={(e) => upd("employment_status", e.target.value)}>
                  <option value="">- Pilih -</option>
                  {EMPLOYMENT_STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                </Select>
              </Field>
              <Field label="Alamat"><Input value={merged.address} onChange={(e) => upd("address", e.target.value)} /></Field>
              <Field label="Nomor Telepon"><Input value={merged.phone} onChange={(e) => upd("phone", e.target.value)} /></Field>
              <Field label="Email"><Input type="email" value={merged.email} onChange={(e) => upd("email", e.target.value)} /></Field>
              <Field label="Jenjang Pendidikan Terakhir">
                <Select value={merged.education_level} onChange={(e) => upd("education_level", e.target.value)}>
                  <option value="">- Pilih -</option>
                  {EDUCATION_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                </Select>
              </Field>
              <Field label="Profesi">
                <Select value={merged.profession_id} onChange={(e) => upd("profession_id", e.target.value)}>
                  <option value="">- Pilih -</option>
                  {professions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
              <Field label="Fasilitas Kesehatan">
                <Select value={merged.facility_id} onChange={(e) => upd("facility_id", e.target.value)}>
                  <option value="">- Pilih -</option>
                  {facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </Select>
              </Field>
            </div>
            <Button className="mt-5" onClick={saveProfile} loading={saving}><Save className="h-4 w-4" /> Simpan Profil</Button>
            <p className="mt-2 text-[11px] text-slate-400">
              Perubahan data profil tercatat pada audit log sistem.
            </p>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#0F2E4C]"><GraduationCap className="h-4 w-4 text-teal-700" /> Riwayat Pendidikan</h3>
              <Button size="sm" variant="outline" onClick={() => { setForm({}); setModal("edu"); }}><Plus className="h-3.5 w-3.5" /> Tambah</Button>
            </div>
            <div className="space-y-2">
              {edu.length === 0 && <p className="text-xs text-slate-400">Belum ada data pendidikan.</p>}
              {edu.map((e) => (
                <div key={e.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs">
                  <div>
                    <p className="font-bold text-[#0F2E4C]">{e.degree} — {e.institution}</p>
                    <p className="text-slate-500">{e.major ?? "-"} • {e.start_year ?? "?"}-{e.end_year ?? "?"}</p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(e)} title="Hapus"><Trash2 className="h-3.5 w-3.5 text-rose-500" /></Button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#0F2E4C]"><Briefcase className="h-4 w-4 text-teal-700" /> Riwayat Pekerjaan</h3>
              <Button size="sm" variant="outline" onClick={() => { setForm({}); setModal("emp"); }}><Plus className="h-3.5 w-3.5" /> Tambah</Button>
            </div>
            <div className="space-y-2">
              {emp.length === 0 && <p className="text-xs text-slate-400">Belum ada data pekerjaan.</p>}
              {emp.map((e) => (
                <div key={e.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                  <p className="font-bold text-[#0F2E4C]">{e.position ?? "-"} — {facilities.find((f) => f.id === e.facility_id)?.name ?? "Fasilitas tidak tercantum"}</p>
                  <p className="text-slate-500">{e.employment_status ?? "-"} • {fmtDate(e.start_date)} s.d. {e.end_date ? fmtDate(e.end_date) : "sekarang"} {e.sk_number ? `• SK: ${e.sk_number}` : ""}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Modal open={modal === "edu"} onClose={() => setModal(null)} title="Tambah Riwayat Pendidikan">
        <div className="space-y-4">
          <Field label="Jenjang" required>
            <Select value={form.edu_degree ?? ""} onChange={(e) => upd("edu_degree", e.target.value)}>
              <option value="">- Pilih -</option>{EDUCATION_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </Field>
          <Field label="Institusi" required><Input value={form.edu_institution ?? ""} onChange={(e) => upd("edu_institution", e.target.value)} /></Field>
          <Field label="Jurusan / Program Studi"><Input value={form.edu_major ?? ""} onChange={(e) => upd("edu_major", e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Tahun Mulai"><Input type="number" value={form.edu_start ?? ""} onChange={(e) => upd("edu_start", e.target.value)} /></Field>
            <Field label="Tahun Selesai"><Input type="number" value={form.edu_end ?? ""} onChange={(e) => upd("edu_end", e.target.value)} /></Field>
          </div>
          <Button className="w-full" onClick={addEdu} loading={subSaving}>Simpan</Button>
        </div>
      </Modal>

      <Modal open={modal === "emp"} onClose={() => setModal(null)} title="Tambah Riwayat Pekerjaan">
        <div className="space-y-4">
          <Field label="Fasilitas Kesehatan">
            <Select value={form.emp_facility ?? ""} onChange={(e) => upd("emp_facility", e.target.value)}>
              <option value="">- Pilih -</option>
              {facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </Select>
          </Field>
          <Field label="Posisi / Jabatan" required><Input value={form.emp_position ?? ""} onChange={(e) => upd("emp_position", e.target.value)} /></Field>
          <Field label="Status Kepegawaian">
            <Select value={form.emp_status ?? ""} onChange={(e) => upd("emp_status", e.target.value)}>
              <option value="">- Pilih -</option>{EMPLOYMENT_STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Mulai"><Input type="date" value={form.emp_start ?? ""} onChange={(e) => upd("emp_start", e.target.value)} /></Field>
            <Field label="Selesai"><Input type="date" value={form.emp_end ?? ""} onChange={(e) => upd("emp_end", e.target.value)} /></Field>
          </div>
          <Field label="Nomor SK Penugasan"><Input value={form.emp_sk ?? ""} onChange={(e) => upd("emp_sk", e.target.value)} /></Field>
          <Button className="w-full" onClick={addEmp} loading={subSaving}>Simpan</Button>
        </div>
      </Modal>

      <Modal open={modal === "lic"} onClose={() => setModal(null)} title="Tambah STR / SIP">
        <div className="space-y-4">
          <Field label="Jenis" required>
            <Select value={form.lic_type ?? ""} onChange={(e) => upd("lic_type", e.target.value)}>
              <option value="">- Pilih -</option><option value="str">STR</option><option value="sip">SIP</option>
            </Select>
          </Field>
          <Field label="Nomor" required><Input value={form.lic_number ?? ""} onChange={(e) => upd("lic_number", e.target.value)} /></Field>
          <Field label="Penerbit"><Input value={form.lic_authority ?? ""} onChange={(e) => upd("lic_authority", e.target.value)} placeholder="cth: Konsil Kesehatan Indonesia / Dinkes" /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Tanggal Terbit"><Input type="date" value={form.lic_issue ?? ""} onChange={(e) => upd("lic_issue", e.target.value)} /></Field>
            <Field label="Tanggal Akhir"><Input type="date" value={form.lic_expiry ?? ""} onChange={(e) => upd("lic_expiry", e.target.value)} /></Field>
          </div>
          <Button className="w-full" onClick={addLicense} loading={subSaving}>Simpan</Button>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => { if (confirmDelete) removeEdu(confirmDelete.id); setConfirmDelete(null); }}
        title="Hapus Riwayat Pendidikan"
        message={`Hapus "${confirmDelete?.degree ?? ""} — ${confirmDelete?.institution ?? ""}" dari riwayat pendidikan Anda? Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Ya, Hapus" danger
      />
    </div>
  );
}

function PhotoImg({ path }: { path: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!path) return;
    const sb = getSupabase()!;
    sb.storage.from("profile-photos").createSignedUrl(path, 3600).then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [path]);
  if (!url) {
    return (
      <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-teal-700/10">
        <Camera className="h-8 w-8 text-teal-700" />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="Foto profil" className="mx-auto h-24 w-24 rounded-full object-cover" />;
}
