import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'super_admin' | 'operator';
export type SignatureMethod = 'draw' | 'upload' | 'type';
export type SignatureStatus = 'active' | 'inactive';

export type AuditAction =
  | 'CREATE_SIGNATURE'
  | 'UPDATE_SIGNATURE'
  | 'TOGGLE_STATUS'
  | 'DELETE_SIGNATURE'
  | 'VERIFY_QR'
  | 'CREATE_ADMIN'
  | 'UPDATE_ADMIN'
  | 'DELETE_ADMIN'
  | 'EXPORT_DATA'
  | 'UPDATE_SETTINGS';

export type NavTab =
  | 'dashboard'
  | 'create'
  | 'qr'
  | 'verify'
  | 'database'
  | 'audit';

export interface AdminUser {
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface SignatureRecord {
  id: string;
  registrationNumber: string;
  token: string;
  signerName: string;
  signerTitle: string;
  institution: string;
  nip: string;
  documentTitle: string;
  documentNumber: string;
  method: SignatureMethod;
  inkColor: string;
  lineWidth: number;
  fontFamily: string;
  signatureDataUrl: string;
  status: SignatureStatus;
  verificationCount: number;
  ownerId: string;
  createdByName: string;
  createdByEmail: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface VerificationToken {
  token: string;
  registrationNumber: string;
  signerName: string;
  signerTitle: string;
  institution: string;
  documentTitle: string;
  documentNumber: string;
  status: SignatureStatus;
  ownerId: string;
  issuedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AuditLog {
  id: string;
  action: AuditAction;
  targetId: string;
  targetLabel: string;
  details: string;
  actorId: string;
  actorName: string;
  actorEmail: string;
  createdAt: Timestamp | null;
}

export interface AppSettings {
  institutionName: string;
  institutionSubtitle: string;
  institutionAddress: string;
  city: string;
  institutionLogoUrl: string;
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'dmkepegasuhanasrama@gmail.com';

export const FIELD_LIMITS = {
  idMin: 4,
  idMax: 80,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  regMin: 3,
  regMax: 64,
  tokenMin: 8,
  tokenMax: 64,
  signerNameMin: 2,
  signerNameMax: 120,
  signerTitleMin: 2,
  signerTitleMax: 120,
  institutionMin: 2,
  institutionMax: 160,
  nipMax: 60,
  docTitleMax: 200,
  docNumberMax: 80,
  inkColorMax: 20,
  fontFamilyMax: 60,
  signatureDataUrlMax: 200000,
  logoDataUrlMax: 200000,
  displayNameMax: 120,
  emailMax: 150,
  emailPattern: /^[^/\s@]+@[^/\s@]+\.[^/\s@]+$/,
  addressMax: 240,
  cityMax: 80,
  auditDetailsMax: 400,
  auditTargetLabelMax: 160,
} as const;

export const DEFAULT_SETTINGS: Omit<AppSettings, 'updatedBy' | 'updatedAt'> = {
  institutionName: 'Madrasah Aliyah Negeri Unggulan',
  institutionSubtitle: 'Sistem Verifikasi Tanda Tangan & Dokumen Resmi',
  institutionAddress: 'Jl. Pendidikan No. 01',
  city: 'Indonesia',
  institutionLogoUrl: '',
};

export const INK_COLORS = [
  { label: 'Hitam Pekat', value: '#0F172A' },
  { label: 'Biru Tua Resmi', value: '#1E3A8A' },
  { label: 'Hijau Emerald', value: '#065F46' },
  { label: 'Biru Tinta', value: '#1D4ED8' },
  { label: 'Emas Tua', value: '#7C5A10' },
] as const;

export const SIGNATURE_FONTS = [
  { label: 'Great Vibes', value: 'Great Vibes' },
  { label: 'Dancing Script', value: 'Dancing Script' },
  { label: 'Alex Brush', value: 'Alex Brush' },
  { label: 'Sacramento', value: 'Sacramento' },
  { label: 'Caveat', value: 'Caveat' },
  { label: 'Satisfy', value: 'Satisfy' },
] as const;

export const METHOD_LABELS: Record<SignatureMethod, string> = {
  draw: 'Gambar Langsung',
  upload: 'Unggah Gambar',
  type: 'Ketik Nama',
};

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  CREATE_SIGNATURE: 'Buat Tanda Tangan',
  UPDATE_SIGNATURE: 'Ubah Data Tanda Tangan',
  TOGGLE_STATUS: 'Ubah Status QR',
  DELETE_SIGNATURE: 'Hapus Tanda Tangan',
  VERIFY_QR: 'Verifikasi QR Code',
  CREATE_ADMIN: 'Tambah Hak Akses',
  UPDATE_ADMIN: 'Ubah Hak Akses',
  DELETE_ADMIN: 'Hapus Hak Akses',
  EXPORT_DATA: 'Ekspor Database Excel',
  UPDATE_SETTINGS: 'Perbarui Profil Instansi',
};
