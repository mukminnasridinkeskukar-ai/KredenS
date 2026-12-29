// Supabase Edge Function: admin-user-actions
// Operasi akun yang membutuhkan hak admin (service_role di server, BUKAN di frontend):
//   POST { action: "create" | "reset_password" | "set_password" | "ban" | "unban" | "delete", ... }
//
// Deploy:
//   supabase functions deploy admin-user-actions --no-verify-jwt=false
//
// Frontend memanggil dengan JWT pengguna.
// Kewenangan: Superadmin (seluruh role) dan Operator Dinkes (HANYA akun Asesor:
// buat, reset password, aktifkan/nonaktifkan, hapus).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*";
  let out = "";
  const rnd = crypto.getRandomValues(new Uint8Array(12));
  for (const r of rnd) out += chars[r % chars.length];
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Tidak terautentikasi." }, 401);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    // Verifikasi pemanggil adalah superadmin
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData.user) return json({ error: "Token tidak valid." }, 401);

    const callerRoles = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id)
      .eq("is_active", true);
    const ROLE_PRIORITY = ["superadmin", "operator", "kepala_puskesmas", "asesor", "asesi"] as const;
    const roles = (callerRoles.data ?? []).map((r: { role: string }) => r.role);
    const effectiveRole = ROLE_PRIORITY.find((p) => roles.includes(p));
    // Superadmin: seluruh aksi. Operator Dinkes: pengelolaan akun ASESOR saja
    // (sesuai kebijakan penugasan — 1 Asesi dinilai 3 Asesor yang ditetapkan
    // Operator Dinkes/Superadmin).
    if (effectiveRole !== "superadmin" && effectiveRole !== "operator") {
      return json({ error: "Hanya Superadmin atau Operator Dinkes yang berwenang." }, 403);
    }
    const isSuperadmin = effectiveRole === "superadmin";

    // Untuk Operator: target harus akun Asesor murni (bukan staff lain).
    async function assertAsesorTarget(target: string): Promise<Response | null> {
      if (isSuperadmin) return null;
      const { data: targetRoles } = await admin
        .from("user_roles")
        .select("role")
        .eq("user_id", target)
        .eq("is_active", true);
      const troles = (targetRoles ?? []).map((r: { role: string }) => r.role);
      const privileged = ["superadmin", "operator", "kepala_puskesmas"].filter((r) => troles.includes(r));
      if (privileged.length > 0 || !troles.includes("asesor")) {
        return json({ error: "Operator Dinkes hanya berwenang mengelola akun Asesor." }, 403);
      }
      return null;
    }

    const payload = await req.json();
    const action = payload.action as string;

    // Username -> email sintetis konsisten dengan skema login platform.
    // Domain dapat diganti via secret AUTH_EMAIL_DOMAIN (harus SAMA dengan
    // NEXT_PUBLIC_AUTH_EMAIL_DOMAIN di frontend + migration 008).
    const AUTH_DOMAIN = Deno.env.get("AUTH_EMAIL_DOMAIN") ?? "users.kredenskukar.id";
    const synthEmail = (username: string) => `${username.toLowerCase()}@${AUTH_DOMAIN}`;

    // Probe ketersediaan (dipakai halaman Manajemen Pengguna untuk cek
    // apakah fungsi sudah dideploy) — sehat tanpa efek samping.
    if (action === "ping") {
      return json({ ok: true, service: "admin-user-actions", version: 2 });
    }

    if (action === "create") {
      const username = String(payload.username || "").toLowerCase().trim();
      const VALID_ROLES = ["superadmin", "operator", "kepala_puskesmas", "asesor", "asesi"];
      const role = VALID_ROLES.includes(payload.role) ? payload.role : "asesi";
      // Operator Dinkes hanya dapat membuat akun Asesor
      if (!isSuperadmin && role !== "asesor") {
        return json({ error: "Operator Dinkes hanya dapat membuat akun Asesor." }, 403);
      }
      if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
        return json({ error: "Username harus 3-30 karakter (huruf kecil, angka, . _ -)." }, 400);
      }
      if (payload.password && String(payload.password).length < 8) {
        return json({ error: "Password minimal 8 karakter." }, 400);
      }
      // Cegah duplikasi username di profil
      const { data: dup } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
      if (dup) return json({ error: "Username sudah digunakan." }, 409);

      const tempPassword = payload.password || generateTempPassword();
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email: synthEmail(username),
        password: tempPassword,
        email_confirm: true,
        user_metadata: {
          username,
          full_name: payload.full_name || username,
          role,
          nik: payload.nik,
          phone: payload.phone,
          contact_email: payload.contact_email,
          facility_id: payload.facility_id || null,
          profession_id: payload.profession_id || null,
          employment_status: payload.employment_status || null,
          gender: payload.gender || null,
          place_of_birth: payload.place_of_birth || null,
          date_of_birth: payload.date_of_birth || null,
          address: payload.address || null,
          str_number: payload.str_number || null,
          str_expiry_date: payload.str_expiry_date || null,
        },
      });
      if (createErr) return json({ error: createErr.message }, 400);

      // KEAMANAN: trigger handle_new_user kini SELALU membuat role default 'asesi'
      // (metadata klien tidak dipercaya). Role final ditetapkan di sini oleh
      // service_role: hapus role bawaan, lalu sisipkan role yang dimaksud.
      await admin.from("user_roles").delete().eq("user_id", created.user.id);
      await admin.from("user_roles").insert({
        user_id: created.user.id,
        role,
        is_active: true,
        assigned_by: userData.user.id,
      });

      // Kepala puskesmas otomatis menjadi kepala fasilitasnya
      if (role === "kepala_puskesmas" && payload.facility_id) {
        await admin.from("facility_users").upsert(
          { facility_id: payload.facility_id, user_id: created.user.id, role_in_facility: "kepala", is_primary: true },
          { onConflict: "facility_id,user_id" }
        );
      }
      await admin.from("notifications").insert({
        user_id: created.user.id,
        type: "akun",
        title: "Akun Dibuat",
        body: `Akun Anda telah dibuat oleh ${isSuperadmin ? "Superadmin" : "Operator Dinkes"}. Gunakan username "${username}" untuk login.`,
        link: "/login",
      });
      await admin.from("audit_logs").insert({
        user_id: userData.user.id,
        action: "CREATE_ACCOUNT",
        entity_type: "auth_users",
        entity_id: created.user.id,
        changes: { username, role },
      });
      return json({ user_id: created.user.id, username, temp_password: tempPassword });
    }

    if (action === "reset_password" || action === "set_password") {
      const guard = await assertAsesorTarget(payload.user_id as string);
      if (guard) return guard;
      const target = payload.user_id as string;
      const newPassword = action === "set_password" ? String(payload.password) : generateTempPassword();
      if (newPassword.length < 8) return json({ error: "Password minimal 8 karakter." }, 400);
      const { error } = await admin.auth.admin.updateUserById(target, { password: newPassword });
      if (error) return json({ error: error.message }, 400);
      await admin.from("audit_logs").insert({
        user_id: userData.user.id,
        action: "RESET_PASSWORD",
        entity_type: "auth_users",
        entity_id: target,
      });
      await admin.from("notifications").insert({
        user_id: target,
        type: "akun",
        title: "Password Direset",
        body: `Password akun Anda telah direset oleh ${isSuperadmin ? "Superadmin" : "Operator Dinkes"}. Segera ganti password melalui halaman Profil.`,
        link: "/profil",
      });
      return json({ temp_password: newPassword });
    }

    if (action === "ban" || action === "unban") {
      const guard = await assertAsesorTarget(payload.user_id as string);
      if (guard) return guard;
      const target = payload.user_id as string;
      const { error } = await admin.auth.admin.updateUserById(target, {
        ban_duration: action === "ban" ? "876000h" : "none",
      });
      if (error) return json({ error: error.message }, 400);
      await admin
        .from("profiles")
        .update({ status: action === "ban" ? "nonaktif" : "aktif" })
        .eq("id", target);
      await admin.from("audit_logs").insert({
        user_id: userData.user.id,
        action: action.toUpperCase(),
        entity_type: "auth_users",
        entity_id: target,
      });
      return json({ ok: true });
    }

    if (action === "delete") {
      const guard = await assertAsesorTarget(payload.user_id as string);
      if (guard) return guard;
      const target = payload.user_id as string;
      const { error } = await admin.auth.admin.deleteUser(target);
      if (error) return json({ error: error.message }, 400);
      await admin.from("audit_logs").insert({
        user_id: userData.user.id,
        action: "DELETE_ACCOUNT",
        entity_type: "auth_users",
        entity_id: target,
      });
      return json({ ok: true });
    }

    return json({ error: "Aksi tidak dikenal." }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Kesalahan tidak terduga." }, 500);
  }
});
