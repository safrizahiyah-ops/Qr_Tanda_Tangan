import React, { useEffect, useRef, useState } from 'react';
import {
  QrCode,
  Download,
  FileDown,
  Printer,
  Copy,
  Check,
  Power,
  ShieldCheck,
  ShieldOff,
  Search,
  ImagePlus,
  Trash2,
} from 'lucide-react';
import {
  downloadQrPng,
  downloadQrSvg,
  downloadSignatureIdCardPdf,
  downloadSignaturePng,
  formatDateId,
  formatShortDateId,
  generateQrPngDataUrl,
  getVerificationUrl,
  processInstitutionLogo,
} from '../lib/utils';
import type { AppSettings, SignatureRecord, UserRole } from '../types';

interface QrGeneratorViewProps {
  signatures: SignatureRecord[];
  selectedId: string | null;
  onSelectId: (id: string) => void;
  settings: Omit<AppSettings, 'updatedBy' | 'updatedAt'>;
  userRole: UserRole;
  onUpdateLogo: (logoDataUrl: string) => Promise<void>;
  onToggleStatus: (record: SignatureRecord) => Promise<void>;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

export function QrGeneratorView({
  signatures,
  selectedId,
  onSelectId,
  settings,
  userRole,
  onUpdateLogo,
  onToggleStatus,
  onNotify,
}: QrGeneratorViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = signatures.filter((s) => {
    const q = searchTerm.toLowerCase();
    return (
      s.signerName.toLowerCase().includes(q) ||
      s.signerTitle.toLowerCase().includes(q) ||
      s.registrationNumber.toLowerCase().includes(q) ||
      s.token.toLowerCase().includes(q)
    );
  });

  const activeRecord =
    signatures.find((s) => s.id === selectedId) || filtered[0] || signatures[0] || null;

  useEffect(() => {
    if (!activeRecord) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    generateQrPngDataUrl(
      activeRecord.token,
      512,
      settings.institutionLogoUrl || undefined
    )
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [activeRecord?.token, settings.institutionLogoUrl]);

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      onNotify('error', 'Format logo harus PNG, JPG, atau WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onNotify('error', 'Ukuran file logo maksimal 5 MB.');
      return;
    }
    setUploadingLogo(true);
    try {
      const processed = await processInstitutionLogo(file);
      await onUpdateLogo(processed);
    } catch {
      onNotify('error', 'Gagal memproses gambar logo madrasah.');
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    setUploadingLogo(true);
    try {
      await onUpdateLogo('');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleCopyLink = async () => {
    if (!activeRecord) return;
    try {
      await navigator.clipboard.writeText(getVerificationUrl(activeRecord.token));
      setCopied(true);
      onNotify('success', 'Tautan verifikasi QR Code disalin ke clipboard.');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('error', 'Gagal menyalin tautan.');
    }
  };

  const handleToggle = async () => {
    if (!activeRecord) return;
    setToggling(true);
    try {
      await onToggleStatus(activeRecord);
    } finally {
      setToggling(false);
    }
  };

  if (signatures.length === 0) {
    return (
      <div className="bg-white border border-[#DCE5DF] rounded-xl p-12 text-center">
        <QrCode className="h-10 w-10 mx-auto text-slate-300" />
        <h2 className="mt-4 text-base font-semibold text-[#111C16]">
          Belum Ada Tanda Tangan untuk Dibuatkan QR Code
        </h2>
        <p className="mt-1.5 text-sm text-slate-500">
          Simpan tanda tangan terlebih dahulu pada menu Buat Tanda Tangan untuk menghasilkan token QR Code unik.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left 4 columns: Selector List */}
      <div className="xl:col-span-4 bg-white border border-[#DCE5DF] rounded-xl overflow-hidden no-print">
        <div className="p-4 border-b border-[#E7EEE9]">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nama, jabatan, atau token..."
              className="w-full rounded-lg border border-slate-200 bg-[#F8FAF9] pl-9 pr-3 py-2 text-sm focus:border-emerald-700 focus:bg-white outline-none"
            />
          </div>
        </div>

        <ul className="divide-y divide-[#EEF2EF] max-h-[540px] overflow-y-auto">
          {filtered.map((sig) => {
            const isSelected = activeRecord?.id === sig.id;
            return (
              <li key={sig.id}>
                <button
                  type="button"
                  onClick={() => onSelectId(sig.id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50/80'
                      : 'hover:bg-[#F7FAF8]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={`text-sm font-semibold truncate ${
                        isSelected ? 'text-emerald-950' : 'text-[#111C16]'
                      }`}
                    >
                      {sig.signerName}
                    </p>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        sig.status === 'active' ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {sig.status === 'active' ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 truncate">
                    {sig.signerTitle}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-400 truncate tabular-nums">
                    {sig.registrationNumber}
                  </p>
                </button>
              </li>
            );
          })}
          {filtered.length === 0 && (
            <li className="px-4 py-8 text-center text-xs text-slate-500">
              Data tidak ditemukan.
            </li>
          )}
        </ul>
      </div>

      {/* Right 8 columns: Printable Card Preview & Export Controls */}
      {activeRecord && (
        <div className="xl:col-span-8 space-y-5">
          {/* Printable Kartu Identitas Tanda Tangan QR Code */}
          <div className="print-card-container bg-white border border-[#DCE5DF] rounded-xl overflow-hidden">
            {/* Emerald & Gold Header */}
            <div className="bg-[#064E3B] px-6 py-5 text-white border-b-4 border-[#B48A2C]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium tracking-wide text-[#E7D5A3]">
                    {settings.institutionSubtitle}
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-white">
                    {activeRecord.institution}
                  </h2>
                </div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                  {activeRecord.status === 'active' ? (
                    <>
                      <ShieldCheck className="h-4 w-4 text-[#E7D5A3]" />
                      <span>QR Code Aktif</span>
                    </>
                  ) : (
                    <>
                      <ShieldOff className="h-4 w-4 text-amber-300" />
                      <span className="text-amber-200">QR Code Nonaktif</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Body Grid */}
            <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
              <div className="md:col-span-7 space-y-4">
                <div>
                  <p className="text-xs text-slate-500">Nama Penandatangan</p>
                  <p className="text-xl font-bold text-[#111C16] mt-0.5">
                    {activeRecord.signerName}
                  </p>
                  <p className="text-sm font-medium text-emerald-800 mt-0.5">
                    {activeRecord.signerTitle}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E7EEE9] text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Nomor Registrasi</p>
                    <p className="font-mono text-xs font-semibold text-[#111C16] mt-1 tabular-nums">
                      {activeRecord.registrationNumber}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Tanggal Pembuatan</p>
                    <p className="text-xs font-medium text-[#111C16] mt-1 tabular-nums">
                      {formatDateId(activeRecord.createdAt)}
                    </p>
                  </div>
                  {activeRecord.documentTitle && (
                    <div className="sm:col-span-2">
                      <p className="text-xs text-slate-500">Dokumen Terkait</p>
                      <p className="text-xs font-medium text-[#111C16] mt-0.5">
                        {activeRecord.documentTitle}
                        {activeRecord.documentNumber ? ` · ${activeRecord.documentNumber}` : ''}
                      </p>
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  <p className="text-xs text-slate-500 mb-2">
                    Spesimen Tanda Tangan Digital (Hanya Admin)
                  </p>
                  <div className="signature-checkerboard border border-[#DCE5DF] rounded-lg px-4 py-3 h-24 flex items-center justify-center">
                    <img
                      src={activeRecord.signatureDataUrl}
                      alt={`Tanda tangan ${activeRecord.signerName}`}
                      className="max-h-18 object-contain"
                    />
                  </div>
                </div>
              </div>

              <div className="md:col-span-5 flex flex-col items-center text-center">
                <div className="p-3 bg-white border-2 border-[#064E3B] rounded-xl">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR Code verifikasi ${activeRecord.signerName}`}
                      className="w-44 h-44 object-contain"
                    />
                  ) : (
                    <div className="w-44 h-44 flex items-center justify-center bg-slate-50 text-xs text-slate-400">
                      Memuat QR...
                    </div>
                  )}
                </div>
                <p className="mt-3 font-mono text-xs font-semibold text-emerald-950 tabular-nums">
                  {activeRecord.token}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Pindai untuk memverifikasi keaslian · {formatShortDateId(activeRecord.createdAt)}
                </p>
              </div>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="bg-white border border-[#DCE5DF] rounded-xl p-5 space-y-4 no-print">
            <div>
              <p className="text-xs font-medium text-slate-600 mb-1.5">
                Tautan Halaman Verifikasi Unik (Tanpa Gambar Tanda Tangan)
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  readOnly
                  value={getVerificationUrl(activeRecord.token)}
                  className="flex-1 rounded-lg border border-slate-200 bg-[#F8FAF9] px-3 py-2 font-mono text-xs text-slate-700 outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Tersalin' : 'Salin Tautan'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              <button
                type="button"
                onClick={() => downloadSignaturePng(activeRecord)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                TTD PNG
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadQrPng(activeRecord, settings.institutionLogoUrl || undefined)
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                QR PNG
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadQrSvg(activeRecord, settings.institutionLogoUrl || undefined)
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                QR SVG
              </button>
              <button
                type="button"
                onClick={() => downloadSignatureIdCardPdf(activeRecord, settings)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
              >
                <FileDown className="h-3.5 w-3.5 text-[#E7D5A3]" />
                Kartu PDF
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-[#6E5114] bg-[#FBF8F0] border border-[#E7D5A3] rounded-lg hover:bg-[#F4ECD6] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak Kartu
              </button>
            </div>

            {/* Madrasah Logo Center QR Control */}
            <div className="pt-3 border-t border-[#E7EEE9] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-lg border border-[#DCE5DF] bg-[#F8FAF9] flex items-center justify-center overflow-hidden shrink-0">
                  {settings.institutionLogoUrl ? (
                    <img
                      src={settings.institutionLogoUrl}
                      alt="Logo Madrasah"
                      className="h-8 w-8 object-contain"
                    />
                  ) : (
                    <QrCode className="h-4 w-4 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#111C16]">
                    Logo Tengah QR Code
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {settings.institutionLogoUrl
                      ? 'Logo madrasah aktif di semua QR Code (PNG, SVG, & PDF).'
                      : 'Unggah logo madrasah agar tampil di bagian tengah QR Code.'}
                  </p>
                </div>
              </div>

              {userRole === 'super_admin' ? (
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    {uploadingLogo
                      ? 'Menyimpan...'
                      : settings.institutionLogoUrl
                      ? 'Ganti Logo'
                      : 'Unggah Logo'}
                  </button>
                  {settings.institutionLogoUrl && (
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={handleRemoveLogo}
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                      title="Hapus logo"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
              ) : (
                <span className="text-[11px] text-slate-400">
                  Diatur oleh Super Admin
                </span>
              )}
            </div>

            <div className="pt-3 border-t border-[#E7EEE9] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500 tabular-nums">
                Total pemindaian tercatat: <span className="font-semibold text-[#111C16]">{activeRecord.verificationCount}</span> kali
              </p>
              <button
                type="button"
                onClick={handleToggle}
                disabled={toggling}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                  activeRecord.status === 'active'
                    ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {toggling
                  ? 'Memperbarui...'
                  : activeRecord.status === 'active'
                  ? 'Nonaktifkan QR Code'
                  : 'Aktifkan Kembali QR Code'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
