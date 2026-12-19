import React, { useEffect, useState } from 'react';
import {
  Search,
  FileSpreadsheet,
  Eye,
  Pencil,
  Power,
  Trash2,
  QrCode,
  Download,
  FileDown,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  downloadQrPng,
  downloadQrSvg,
  downloadSignatureIdCardPdf,
  downloadSignaturePng,
  exportDatabaseToExcel,
  formatDateId,
  formatShortDateId,
  generateQrPngDataUrl,
} from '../lib/utils';
import {
  FIELD_LIMITS,
  METHOD_LABELS,
  type AppSettings,
  type SignatureRecord,
  type SignatureStatus,
  type UserRole,
} from '../types';

interface DatabaseViewProps {
  signatures: SignatureRecord[];
  loading: boolean;
  userRole: UserRole;
  currentUserId: string;
  settings: Omit<AppSettings, 'updatedBy' | 'updatedAt'>;
  onEdit: (
    record: SignatureRecord,
    updates: {
      signerName: string;
      signerTitle: string;
      institution: string;
      nip: string;
      documentTitle: string;
      documentNumber: string;
    }
  ) => Promise<void>;
  onToggleStatus: (record: SignatureRecord) => Promise<void>;
  onDelete: (record: SignatureRecord) => Promise<void>;
  onOpenQrView: (record: SignatureRecord) => void;
  onLogExport: (count: number) => Promise<void>;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

function QrThumb({
  token,
  name,
  logoUrl,
}: {
  token: string;
  name: string;
  logoUrl?: string;
}) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let cancelled = false;
    generateQrPngDataUrl(token, 128, logoUrl || undefined)
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token, logoUrl]);

  if (!src) {
    return (
      <div className="h-10 w-10 rounded border border-slate-200 bg-slate-50 flex items-center justify-center">
        <QrCode className="h-4 w-4 text-slate-300" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={`QR ${name}`}
      className="h-10 w-10 rounded border border-emerald-800/20 bg-white p-0.5 object-contain"
    />
  );
}

export function DatabaseView({
  signatures,
  loading,
  userRole,
  currentUserId,
  settings,
  onEdit,
  onToggleStatus,
  onDelete,
  onOpenQrView,
  onLogExport,
  onNotify,
}: DatabaseViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SignatureStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modals state
  const [viewRecord, setViewRecord] = useState<SignatureRecord | null>(null);
  const [viewQrUrl, setViewQrUrl] = useState('');
  const [editRecord, setEditRecord] = useState<SignatureRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SignatureRecord | null>(null);

  // Edit form fields
  const [editForm, setEditForm] = useState({
    signerName: '',
    signerTitle: '',
    institution: '',
    nip: '',
    documentTitle: '',
    documentNumber: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (!viewRecord) {
      setViewQrUrl('');
      return;
    }
    let cancelled = false;
    generateQrPngDataUrl(
      viewRecord.token,
      400,
      settings.institutionLogoUrl || undefined
    )
      .then((url) => {
        if (!cancelled) setViewQrUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [viewRecord?.token, settings.institutionLogoUrl]);

  const filtered = signatures.filter((s) => {
    if (statusFilter !== 'all' && s.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.signerName.toLowerCase().includes(q) ||
      s.signerTitle.toLowerCase().includes(q) ||
      s.institution.toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q) ||
      s.registrationNumber.toLowerCase().includes(q) ||
      s.token.toLowerCase().includes(q)
    );
  });

  const openEditModal = (rec: SignatureRecord) => {
    setEditRecord(rec);
    setEditForm({
      signerName: rec.signerName,
      signerTitle: rec.signerTitle,
      institution: rec.institution,
      nip: rec.nip,
      documentTitle: rec.documentTitle,
      documentNumber: rec.documentNumber,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRecord) return;
    if (editForm.signerName.trim().length < 2 || editForm.signerTitle.trim().length < 2 || editForm.institution.trim().length < 2) {
      onNotify('error', 'Nama, jabatan, dan instansi wajib diisi minimal 2 karakter.');
      return;
    }
    setSavingEdit(true);
    try {
      await onEdit(editRecord, {
        signerName: editForm.signerName.trim(),
        signerTitle: editForm.signerTitle.trim(),
        institution: editForm.institution.trim(),
        nip: editForm.nip.trim(),
        documentTitle: editForm.documentTitle.trim(),
        documentNumber: editForm.documentNumber.trim(),
      });
      setEditRecord(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggle = async (rec: SignatureRecord) => {
    setBusyId(rec.id);
    try {
      await onToggleStatus(rec);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await onDelete(deleteTarget);
      setDeleteTarget(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = async () => {
    if (filtered.length === 0) {
      onNotify('error', 'Tidak ada data tanda tangan untuk diekspor.');
      return;
    }
    exportDatabaseToExcel(filtered);
    await onLogExport(filtered.length);
    onNotify('success', `${filtered.length} baris data berhasil diekspor ke Excel (.xlsx).`);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-[#DCE5DF] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, jabatan, instansi, atau ID tanda tangan..."
              className="w-full rounded-lg border border-slate-200 bg-[#F8FAF9] pl-9 pr-3 py-2 text-sm focus:border-emerald-700 focus:bg-white outline-none"
            />
          </div>

          {/* Segmented Status Filter */}
          <div className="inline-flex items-center gap-1 p-1 bg-[#EFF4F1] rounded-lg self-start">
            {(
              [
                { key: 'all', label: 'Semua' },
                { key: 'active', label: 'Aktif' },
                { key: 'inactive', label: 'Nonaktif' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === opt.key
                    ? 'bg-white text-emerald-900 shadow-sm'
                    : 'text-slate-600 hover:text-emerald-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {filtered.length} data
          </span>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#E7D5A3]" />
            Ekspor Excel
          </button>
        </div>
      </div>

      {/* Main Database Table */}
      <div className="bg-white border border-[#DCE5DF] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-700">
              {signatures.length === 0
                ? 'Database tanda tangan masih kosong.'
                : 'Tidak ada data yang cocok dengan filter pencarian.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {signatures.length === 0
                ? 'Buat tanda tangan baru untuk mengisi tabel ini.'
                : 'Ubah kata kunci pencarian atau pilih filter Semua.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8E4] bg-[#F8FAF9] text-xs font-semibold text-slate-600 whitespace-nowrap">
                  <th className="px-4 py-3 text-center w-12">No</th>
                  <th className="px-4 py-3">Nama</th>
                  <th className="px-4 py-3">Jabatan</th>
                  <th className="px-4 py-3">Instansi</th>
                  <th className="px-4 py-3">ID Tanda Tangan</th>
                  <th className="px-4 py-3 text-center">QR Code</th>
                  <th className="px-4 py-3">Tanggal Dibuat</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF]">
                {filtered.map((sig, idx) => (
                  <tr
                    key={sig.id}
                    className="hover:bg-[#F7FAF8] transition-colors"
                  >
                    <td className="px-4 py-3 text-center font-mono text-xs text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#111C16] whitespace-nowrap">
                        {sig.signerName}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {sig.registrationNumber}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                      {sig.signerTitle}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 max-w-[200px] truncate">
                      {sig.institution}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {sig.id}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenQrView(sig)}
                        title="Buka halaman cetak QR Code"
                        className="mx-auto block hover:opacity-80 transition-opacity cursor-pointer"
                      >
                        <QrThumb
                          token={sig.token}
                          name={sig.signerName}
                          logoUrl={settings.institutionLogoUrl}
                        />
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatShortDateId(sig.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          sig.status === 'active'
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {sig.status === 'active' ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewRecord(sig)}
                          title="Lihat detail"
                          aria-label="Lihat detail"
                          className="p-2 rounded-lg text-slate-600 hover:bg-emerald-50 hover:text-emerald-800 cursor-pointer"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(sig)}
                          title="Edit data"
                          aria-label="Edit data"
                          className="p-2 rounded-lg text-slate-600 hover:bg-emerald-50 hover:text-emerald-800 cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(sig)}
                          disabled={busyId === sig.id}
                          title={sig.status === 'active' ? 'Nonaktifkan QR' : 'Aktifkan QR'}
                          aria-label={sig.status === 'active' ? 'Nonaktifkan QR' : 'Aktifkan QR'}
                          className={`p-2 rounded-lg cursor-pointer disabled:opacity-40 ${
                            sig.status === 'active'
                              ? 'text-amber-700 hover:bg-amber-50'
                              : 'text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          <Power className="h-4 w-4" />
                        </button>
                        {(userRole === 'super_admin' || sig.ownerId === currentUserId) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(sig)}
                            disabled={busyId === sig.id}
                            title="Hapus permanen"
                            aria-label="Hapus permanen"
                            className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* View Detail Modal */}
      {viewRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-emerald-950/50 p-4">
          <div className="w-full max-w-2xl bg-white rounded-xl border border-[#DCE5DF] overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 bg-[#064E3B] text-white flex items-center justify-between gap-4 border-b-2 border-[#B48A2C]">
              <div>
                <h3 className="text-base font-bold">Detail Tanda Tangan &amp; QR Code</h3>
                <p className="text-xs text-[#E7D5A3] font-mono">{viewRecord.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewRecord(null)}
                aria-label="Tutup modal"
                className="p-1.5 rounded-lg text-emerald-100 hover:bg-emerald-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
                <div className="sm:col-span-5 flex flex-col items-center p-4 bg-[#F8FAF9] border border-[#DCE5DF] rounded-xl">
                  {viewQrUrl && (
                    <img
                      src={viewQrUrl}
                      alt="QR Code"
                      className="w-36 h-36 bg-white p-1.5 rounded border border-emerald-800/20"
                    />
                  )}
                  <p className="mt-2 font-mono text-[11px] font-semibold text-emerald-950">
                    {viewRecord.token}
                  </p>
                </div>

                <dl className="sm:col-span-7 space-y-2.5 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Nama Penandatangan</dt>
                    <dd className="font-semibold text-[#111C16]">{viewRecord.signerName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Jabatan · Instansi</dt>
                    <dd className="text-xs text-slate-700">
                      {viewRecord.signerTitle} · {viewRecord.institution}
                    </dd>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-xs text-slate-500">No. Registrasi</dt>
                      <dd className="font-mono text-xs text-emerald-900">{viewRecord.registrationNumber}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Status</dt>
                      <dd className={`text-xs font-semibold ${viewRecord.status === 'active' ? 'text-emerald-700' : 'text-slate-500'}`}>
                        {viewRecord.status === 'active' ? 'Aktif' : 'Nonaktif'}
                      </dd>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-xs text-slate-500">Metode</dt>
                      <dd className="text-xs text-slate-700">{METHOD_LABELS[viewRecord.method]}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Diverifikasi</dt>
                      <dd className="text-xs font-mono text-slate-700 tabular-nums">{viewRecord.verificationCount} kali</dd>
                    </div>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Tanggal Dibuat</dt>
                    <dd className="text-xs text-slate-700 tabular-nums">{formatDateId(viewRecord.createdAt, true)}</dd>
                  </div>
                </dl>
              </div>

              <div>
                <p className="text-xs text-slate-500 mb-2">Gambar Tanda Tangan (PNG Transparan)</p>
                <div className="signature-checkerboard border border-[#DCE5DF] rounded-lg p-4 h-28 flex items-center justify-center">
                  <img
                    src={viewRecord.signatureDataUrl}
                    alt={`TTD ${viewRecord.signerName}`}
                    className="max-h-20 object-contain"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => downloadSignaturePng(viewRecord)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  TTD PNG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadQrPng(viewRecord, settings.institutionLogoUrl || undefined)
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 cursor-pointer"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  QR PNG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadQrSvg(viewRecord, settings.institutionLogoUrl || undefined)
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 cursor-pointer"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  QR SVG
                </button>
                <button
                  type="button"
                  onClick={() => downloadSignatureIdCardPdf(viewRecord, settings)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5 text-[#E7D5A3]" />
                  Kartu PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-emerald-950/50 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg bg-white rounded-xl border border-[#DCE5DF] overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E7EEE9] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111C16]">
                Edit Data Penandatangan
              </h3>
              <button
                type="button"
                onClick={() => setEditRecord(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.signerNameMax}
                  value={editForm.signerName}
                  onChange={(e) => setEditForm((p) => ({ ...p, signerName: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Jabatan
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.signerTitleMax}
                  value={editForm.signerTitle}
                  onChange={(e) => setEditForm((p) => ({ ...p, signerTitle: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Instansi
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.institutionMax}
                  value={editForm.institution}
                  onChange={(e) => setEditForm((p) => ({ ...p, institution: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  NIP / NUPTK
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.nipMax}
                  value={editForm.nip}
                  onChange={(e) => setEditForm((p) => ({ ...p, nip: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-emerald-700"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Perihal Dokumen
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.docTitleMax}
                    value={editForm.documentTitle}
                    onChange={(e) => setEditForm((p) => ({ ...p, documentTitle: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nomor Dokumen
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.docNumberMax}
                    value={editForm.documentNumber}
                    onChange={(e) => setEditForm((p) => ({ ...p, documentNumber: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-emerald-700"
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#F8FAF9] border-t border-[#E7EEE9] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditRecord(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
              >
                {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-emerald-950/50 p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-[#DCE5DF] p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 border border-red-200 text-red-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#111C16]">
                  Konfirmasi Hapus Data
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  Apakah Anda yakin ingin menghapus tanda tangan milik{' '}
                  <span className="font-semibold text-[#111C16]">{deleteTarget.signerName}</span>{' '}
                  ({deleteTarget.registrationNumber})? Token QR Code yang terhubung akan langsung menjadi tidak valid dan tidak dapat dipulihkan.
                </p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={busyId === deleteTarget.id}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-50 cursor-pointer"
              >
                {busyId === deleteTarget.id ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
