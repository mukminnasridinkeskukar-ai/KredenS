// Tipe data sesuai skema Supabase (migration 001)
export type UserRole = "superadmin" | "operator" | "kepala_puskesmas" | "asesor" | "asesi";
export type ApplicationType = "kredensial_awal" | "rekredensial" | "penambahan_kewenangan";
export type ApplicationStatus =
  | "draft" | "diajukan" | "menunggu_verifikasi" | "dalam_pemeriksaan" | "perlu_perbaikan"
  | "terverifikasi" | "menunggu_penilaian" | "dalam_penilaian" | "menunggu_rekomendasi"
  | "menunggu_persetujuan" | "disetujui" | "ditolak" | "selesai" | "rekredensial";
export type DocStatus = "menunggu" | "terverifikasi" | "perlu_perbaikan" | "ditolak";
export type EvaluationStatus = "draft" | "dikirim" | "dikoreksi";
export type Recommendation = "setuju" | "setuju_dengan_catatan" | "tidak_setuju";
export type LogbookStatus = "draft" | "dikirim" | "terverifikasi" | "revisi" | "ditolak";

export interface Profile {
  id: string;
  username: string;
  full_name: string;
  nik: string | null;
  place_of_birth: string | null;
  date_of_birth: string | null;
  gender: "L" | "P" | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  photo_url: string | null;
  profession_id: string | null;
  facility_id: string | null;
  education_level: string | null;
  employment_status: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface UserRoleRow {
  id: string;
  user_id: string;
  role: UserRole;
  is_active: boolean;
  assigned_by: string | null;
  created_at: string;
}

export interface Facility {
  id: string;
  code: string;
  name: string;
  type: string;
  sub_district: string | null;
  address: string | null;
  phone: string | null;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface FacilityUser {
  id: string;
  facility_id: string;
  user_id: string;
  role_in_facility: string;
  is_primary: boolean;
  created_at: string;
}

export interface Profession {
  id: string;
  code: string;
  name: string;
  category: "tenaga_medis" | "tenaga_kesehatan";
  is_active: boolean;
}

export interface EducationRecord {
  id: string;
  user_id: string;
  degree: string;
  institution: string;
  major: string | null;
  start_year: number | null;
  end_year: number | null;
  certificate_url: string | null;
  diploma_number?: string | null;
  diploma_date?: string | null;
  gpa?: number | null;
}

export interface EmploymentRecord {
  id: string;
  user_id: string;
  facility_id: string | null;
  position: string | null;
  employment_status: string | null;
  start_date: string | null;
  end_date: string | null;
  sk_number: string | null;
  facility_name?: string | null;
  unit?: string | null;
}

/** Riwayat kompetensi & pelatihan (isian berulang formulir pengajuan). */
export interface TrainingRecord {
  id: string;
  user_id: string;
  application_id: string | null;
  name: string;
  training_type: string | null;
  organizer: string | null;
  certificate_number: string | null;
  issue_date: string | null;
  expiry_date: string | null;
}

/**
 * Snapshot data formulir pengajuan terstruktur — tersimpan pada
 * credentialing_applications.form_data agar data yang diperiksa Operator
 * identik dengan yang dikirim pemohon (riwayat per pengajuan).
 */
export interface ApplicationFormData {
  identitas: {
    full_name: string; nik: string; place_of_birth: string; date_of_birth: string;
    gender: string; address: string; phone: string; email: string;
  };
  pendidikan: Array<{
    degree: string; institution: string; major: string; start_year: string; end_year: string;
    diploma_number: string; diploma_date: string; gpa: string;
  }>;
  lisensi: {
    str: { number: string; issue_date: string; expiry_date: string; authority: string };
    sip: { number: string; issue_date: string; expiry_date: string; authority: string };
  };
  pelatihan: Array<{ name: string; training_type: string; organizer: string; certificate_number: string; issue_date: string; expiry_date: string }>;
  pengalaman: Array<{ facility_name: string; position: string; unit: string; start_date: string; end_date: string; employment_status: string }>;
  foto_path: string | null;
  pernyataan: boolean;
}

export interface ProfessionalLicense {
  id: string;
  user_id: string;
  license_type: "str" | "sip";
  license_number: string;
  profession_id: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  issuing_authority: string | null;
  file_url: string | null;
  verification_status: string;
}

export interface CredentialingPeriod {
  id: string;
  code: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  status: string;
  description: string | null;
}

export interface CredentialingApplication {
  id: string;
  application_number: string;
  applicant_id: string;
  period_id: string | null;
  type: ApplicationType;
  status: ApplicationStatus;
  profession_id: string | null;
  facility_id: string | null;
  current_stage: string | null;
  motivation: string | null;
  notes: string | null;
  revision_request: string | null;
  rejection_reason: string | null;
  submitted_at: string | null;
  verified_at: string | null;
  assessed_at: string | null;
  decided_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  /** Snapshot formulir data terstruktur (migration 010) */
  form_data?: ApplicationFormData | null;
  // relasi tergabung saat query
  profiles?: Profile;
  professions?: Profession;
  facilities?: Facility;
  credentialing_periods?: CredentialingPeriod;
}

export interface ApplicantDocument {
  id: string;
  application_id: string;
  user_id: string;
  document_type: string;
  title: string;
  file_path: string;
  file_name: string | null;
  mime_type: string | null;
  file_size: number | null;
  version: number;
  is_current: boolean;
  status: DocStatus;
  verification_note: string | null;
  verified_by: string | null;
  verified_at: string | null;
  uploaded_at: string;
}

export interface OperatorAssignment {
  id: string;
  application_id: string;
  operator_id: string;
  role_in_team: string;
  is_active: boolean;
  assigned_by: string | null;
  assigned_at: string;
  profiles?: Profile;
}

export interface AssessorAssignment {
  id: string;
  application_id: string;
  assessor_id: string;
  scope: string | null;
  due_date: string | null;
  is_active: boolean;
  assigned_by: string | null;
  assigned_at: string;
  profiles?: Profile;
}

export interface InstrumentComponent {
  key: string;
  title: string;
  items: { key: string; name: string; max_score: number }[];
}

export interface AssessmentInstrument {
  id: string;
  code: string;
  name: string;
  profession_id: string | null;
  category: string;
  description: string | null;
  components: InstrumentComponent[];
  version: number;
  is_active: boolean;
  professions?: Profession;
}

export interface AssessorEvaluation {
  id: string;
  application_id: string;
  assignment_id: string;
  assessor_id: string;
  instrument_id: string | null;
  status: EvaluationStatus;
  total_score: number | null;
  summary: string | null;
  recommendations: string | null;
  correction_note: string | null;
  corrected_by: string | null;
  corrected_at: string | null;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
  assessment_instruments?: AssessmentInstrument;
  profiles?: Profile;
}

export interface AssessmentDetail {
  id: string;
  evaluation_id: string;
  item_key: string;
  item_name: string;
  category: string | null;
  max_score: number;
  score: number | null;
  notes: string | null;
}

export interface AssessmentRecommendation {
  id: string;
  application_id: string;
  assessor_id: string;
  recommendation: Recommendation;
  recommendation_summary: string;
  recommended_authorities: { item_id: string; note?: string }[] | null;
  status: string;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
  updated_at: string;
  profiles?: Profile;
}

export interface ClinicalAuthorityItem {
  id: string;
  profession_id: string | null;
  code: string;
  name: string;
  description: string | null;
  category: string | null;
  risk_level: string;
  is_active: boolean;
  professions?: Profession;
}

export interface ClinicalAuthorityDecision {
  id: string;
  decision_number: string;
  application_id: string;
  decision_type: string;
  decision_date: string;
  effective_date: string | null;
  expiry_date: string | null;
  decided_by: string | null;
  approved_by_name: string | null;
  approved_by_position: string | null;
  status: string;
  notes: string | null;
}

export interface ClinicalAuthorityDetail {
  id: string;
  decision_id: string;
  application_id: string;
  user_id: string;
  authority_item_id: string;
  scope_description: string | null;
  status: string;
  start_date: string | null;
  end_date: string | null;
  clinical_authority_items?: ClinicalAuthorityItem;
  clinical_authority_decisions?: ClinicalAuthorityDecision;
}

export interface Schedule {
  id: string;
  title: string;
  type: string;
  audience: string;
  application_id: string | null;
  start_time: string;
  end_time: string | null;
  location: string | null;
  description: string | null;
  status: string;
}

export interface AppointmentLetter {
  id: string;
  letter_number: string;
  user_id: string;
  application_id: string | null;
  decision_id: string | null;
  letter_type: string;
  issued_date: string;
  effective_date: string | null;
  expiry_date: string | null;
  signatory_name: string | null;
  signatory_position: string | null;
  practice_location: string | null;
  status: string;
  issued_by: string | null;
  profiles?: Profile;
  clinical_authority_decisions?: ClinicalAuthorityDecision;
}

export interface Logbook {
  id: string;
  user_id: string;
  authority_detail_id: string | null;
  application_id: string | null;
  activity_date: string;
  activity_title: string;
  quantity: number;
  description: string | null;
  evidence_url: string | null;
  status: LogbookStatus;
  submitted_at: string | null;
  verified_by: string | null;
  verified_at: string | null;
  verification_note: string | null;
  clinical_authority_details?: { clinical_authority_items?: ClinicalAuthorityItem };
}

export interface LogbookVerification {
  id: string;
  logbook_id: string;
  verifier_id: string;
  action: string;
  note: string | null;
  verified_at: string;
  profiles?: Profile;
}

export interface Notification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: string;
  is_pinned: boolean;
  is_published: boolean;
  publish_at: string;
  expires_at: string | null;
  created_at: string;
}

export interface Regulation {
  id: string;
  number: string;
  title: string;
  year: number;
  category: string;
  status: string;
  summary: string | null;
  relevance: string | null;
  source_url: string | null;
  official_source: string | null;
  notes: string | null;
  is_featured: boolean;
}

export interface AuditLog {
  id: number;
  user_id: string | null;
  user_label: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  changes: Record<string, unknown> | null;
  user_agent: string | null;
  created_at: string;
}

export interface SystemSetting {
  key: string;
  value: Record<string, unknown>;
  description: string | null;
  updated_at: string;
}
