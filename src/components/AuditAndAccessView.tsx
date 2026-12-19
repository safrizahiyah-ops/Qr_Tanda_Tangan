import React, { useRef, useState } from 'react';
import {
  History,
  Users,
  Building2,
  UserPlus,
  Trash2,
  Power,
  Save,
  AlertTriangle,
  ImagePlus,
} from 'lucide-react';
import { formatDateId, processInstitutionLogo } from '../lib/utils';
import {
  AUDIT_ACTION_LABELS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  FIELD_LIMITS,
  type AdminUser,
  type AppSettings,
  type AuditLog,
  type UserRole,
} from '../types';

interface AuditAndAccessViewProps {
  auditLogs: AuditLog[];
  admins: AdminUser[];
  userRole: UserRole;
  currentUserEmail: string;
  settings: Omit<AppSettings, 'updatedBy' | 'updatedAt'>;
  loading: boolean;
  onAddAdmin: (data: { email: string; displayName: string; role: UserRole }) => Promise<void>;
  onToggleAdminActive: (admin: AdminUser) => Promise<void>;
  onDeleteAdmin: (admin: AdminUser) => Promise<void>;
  onSaveSettings: (data: Omit<AppSettings, 'updatedBy' | 'updatedAt'>) => Promise<void>;
}

export function AuditAndAccessView({
  auditLogs,
  admins,
  userRole,
  currentUserEmail,
  settings,
  loading,
  onAddAdmin,
  onToggleAdminActive,
  onDeleteAdmin,
  onSaveSettings,
}: AuditAndAccessViewProps) {
  const [subTab, setSubTab] = useState<'audit' | 'access' | 'settings'>('audit');

  // Add admin form
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('operator');
  const [submittingAdmin, setSubmittingAdmin] = useState(false);
  const [deleteAdminTarget, setDeleteAdminTarget] = useState<AdminUser | null>(null);

  // Settings form
  const [settingsForm, setSettingsForm] = useState(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoFileRef = useRef<HTMLInputElement | null>(null);

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim();
    if (!FIELD_LIMITS.emailPattern.test(cleanEmail) || cleanName.length < 2) return;
    setSubmittingAdmin(true);
    try {
      await onAddAdmin({ email: cleanEmail, displayName: cleanName, role });
      setEmail('');
      setDisplayName('');
      setRole('operator');
    } finally {
      setSubmittingAdmin(false);
    }
  };

  const handleSaveSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (settingsForm.institutionName.trim().length < 2) return;
    setSavingSettings(true);
    try {
      await onSaveSettings({
        institutionName: settingsForm.institutionName.trim(),
        institutionSubtitle: settingsForm.institutionSubtitle.trim(),
        institutionAddress: settingsForm.institutionAddress.trim(),
        city: settingsForm.city.trim(),
        institutionLogoUrl: settingsForm.institutionLogoUrl || '',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSettingsLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError(null);
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setLogoError('Format file logo harus PNG, JPG, atau WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoError('Ukuran file maksimal 5 MB.');
      return;
    }
    try {
      const processed = await processInstitutionLogo(file);
      setSettingsForm((p) => ({ ...p, institutionLogoUrl: processed }));
    } catch {
      setLogoError('Gagal memproses file logo madrasah.');
    } finally {
      if (logoFileRef.current) logoFileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation segmented bar */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-white border border-[#DCE5DF] rounded-lg">
        <button
          type="button"
          onClick={() => setSubTab('audit')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            subTab === 'audit'
              ? 'bg-emerald-800 text-white'
              : 'text-slate-600 hover:text-emerald-900'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          Riwayat Aktivitas
        </button>
        {userRole === 'super_admin' && (
          <>
            <button
              type="button"
              onClick={() => setSubTab('access')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                subTab === 'access'
                  ? 'bg-emerald-800 text-white'
                  : 'text-slate-600 hover:text-emerald-900'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Hak Akses Pengguna
            </button>
            <button
              type="button"
              onClick={() => {
                setSettingsForm(settings);
                setSubTab('settings');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                subTab === 'settings'
                  ? 'bg-emerald-800 text-white'
                  : 'text-slate-600 hover:text-emerald-900'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Profil Instansi
            </button>
          </>
        )}
      </div>

      {/* Tab 1: Audit History */}
      {subTab === 'audit' && (
        <div className="bg-white border border-[#DCE5DF] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E7EEE9]">
            <h2 className="text-base font-semibold text-[#111C16]">
              Riwayat Pembuatan &amp; Perubahan Data
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Catatan audit bersifat permanen dan tidak dapat diubah atau dihapus demi keamanan.
            </p>
          </div>
          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500">
              Belum ada catatan aktivitas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8E4] bg-[#F8FAF9] text-xs font-semibold text-slate-600 whitespace-nowrap">
                    <th className="px-5 py-3">Waktu</th>
                    <th className="px-4 py-3">Aktivitas</th>
                    <th className="px-4 py-3">Objek</th>
                    <th className="px-4 py-3">Keterangan</th>
                    <th className="px-5 py-3">Operator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EF]">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#F7FAF8]">
                      <td className="px-5 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateId(log.createdAt, true)}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-emerald-900 whitespace-nowrap">
                        {AUDIT_ACTION_LABELS[log.action] || log.action}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#111C16] whitespace-nowrap">
                        {log.targetLabel}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-md">
                        {log.details}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {log.actorName || log.actorEmail}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: RBAC User Access Management (Super Admin only) */}
      {subTab === 'access' && userRole === 'super_admin' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateAdmin}
            className="lg:col-span-5 bg-white border border-[#DCE5DF] rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-[#111C16]">
                Tambah Hak Akses Operator
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftarkan email Google operator agar dapat login dan mengelola tanda tangan.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Lengkap Operator
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.displayNameMax}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Contoh: Siti Nurhaliza, S.Kom"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Alamat Email Google
              </label>
              <input
                type="email"
                required
                maxLength={FIELD_LIMITS.emailMax}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@madrasah.sch.id"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Peran Akses
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm bg-white outline-none focus:border-emerald-700"
              >
                <option value="operator">Operator (Buat, Edit, Verifikasi, Ekspor)</option>
                <option value="super_admin">Super Admin (Akses Penuh &amp; Hapus Permanen)</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={submittingAdmin}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="h-4 w-4 text-[#E7D5A3]" />
              {submittingAdmin ? 'Menyimpan...' : 'Daftarkan Operator'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#DCE5DF] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E7EEE9]">
              <h2 className="text-base font-semibold text-[#111C16]">
                Daftar Akun Berwenang
              </h2>
            </div>
            <ul className="divide-y divide-[#EEF2EF]">
              {admins.map((adm) => {
                const isProtected =
                  adm.email === BOOTSTRAPPED_ADMIN_EMAIL || adm.email === currentUserEmail;
                return (
                  <li
                    key={adm.email}
                    className="px-6 py-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111C16]">
                        {adm.displayName}
                      </p>
                      <p className="text-xs text-slate-500 font-mono truncate">{adm.email}</p>
                      <p className="mt-1 text-[11px] text-slate-600">
                        {adm.role === 'super_admin' ? 'Super Admin' : 'Operator'} ·{' '}
                        <span className={adm.isActive ? 'text-emerald-700 font-semibold' : 'text-slate-400 font-semibold'}>
                          {adm.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </p>
                    </div>
                    {!isProtected && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleAdminActive(adm)}
                          className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                          title={adm.isActive ? 'Nonaktifkan akun' : 'Aktifkan akun'}
                        >
                          <Power className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteAdminTarget(adm)}
                          className="p-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                          title="Hapus hak akses"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
              {admins.length === 0 && (
                <li className="px-6 py-10 text-center text-xs text-slate-500">
                  Hanya akun Super Admin utama yang terdaftar saat ini.
                </li>
              )}
            </ul>
          </div>
        </div>
      )}

      {/* Tab 3: Institution Settings */}
      {subTab === 'settings' && userRole === 'super_admin' && (
        <form
          onSubmit={handleSaveSettingsSubmit}
          className="max-w-2xl bg-white border border-[#DCE5DF] rounded-xl p-6 space-y-4"
        >
          <div>
            <h2 className="text-base font-semibold text-[#111C16]">
              Profil Default Instansi / Madrasah
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Digunakan sebagai informasi bawaan pada formulir tanda tangan dan kartu PDF.
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nama Sekolah / Madrasah / Instansi
            </label>
            <input
              type="text"
              required
              maxLength={FIELD_LIMITS.institutionMax}
              value={settingsForm.institutionName}
              onChange={(e) =>
                setSettingsForm((p) => ({ ...p, institutionName: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-700"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Subjudul Kartu Identitas PDF
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.institutionMax}
              value={settingsForm.institutionSubtitle}
              onChange={(e) =>
                setSettingsForm((p) => ({ ...p, institutionSubtitle: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-700"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Alamat Instansi
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.addressMax}
                value={settingsForm.institutionAddress}
                onChange={(e) =>
                  setSettingsForm((p) => ({ ...p, institutionAddress: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Kota / Kabupaten
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.cityMax}
                value={settingsForm.city}
                onChange={(e) =>
                  setSettingsForm((p) => ({ ...p, city: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-700"
              />
            </div>
          </div>
          <div className="pt-2 border-t border-[#E7EEE9] space-y-2.5">
            <label className="block text-xs font-medium text-slate-700">
              Logo Madrasah (Ditampilkan di Tengah QR Code)
            </label>
            <div className="flex flex-wrap items-center gap-4">
              <div className="h-20 w-20 rounded-xl border border-[#DCE5DF] bg-[#F8FAF9] flex items-center justify-center overflow-hidden shrink-0">
                {settingsForm.institutionLogoUrl ? (
                  <img
                    src={settingsForm.institutionLogoUrl}
                    alt="Preview Logo Madrasah"
                    className="h-16 w-16 object-contain"
                  />
                ) : (
                  <ImagePlus className="h-6 w-6 text-slate-300" />
                )}
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={logoFileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleSettingsLogoChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => logoFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3.5 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-50 cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    {settingsForm.institutionLogoUrl ? 'Ganti Logo' : 'Unggah Logo'}
                  </button>
                  {settingsForm.institutionLogoUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setSettingsForm((p) => ({ ...p, institutionLogoUrl: '' }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  Disarankan PNG transparan berbentuk persegi atau lingkaran.
                </p>
                {logoError && (
                  <p className="text-[11px] text-red-700">{logoError}</p>
                )}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-4 w-4 text-[#E7D5A3]" />
            {savingSettings ? 'Menyimpan...' : 'Simpan Profil Instansi'}
          </button>
        </form>
      )}

      {/* Delete Admin Confirmation Modal */}
      {deleteAdminTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-emerald-950/50 p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-[#DCE5DF] p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 border border-red-200 text-red-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#111C16]">
                  Konfirmasi Cabut Hak Akses
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  Hapus akses operator untuk{' '}
                  <span className="font-semibold text-[#111C16]">{deleteAdminTarget.email}</span>?
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteAdminTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteAdmin(deleteAdminTarget);
                  setDeleteAdminTarget(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 cursor-pointer"
              >
                Ya, Hapus Akses
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
