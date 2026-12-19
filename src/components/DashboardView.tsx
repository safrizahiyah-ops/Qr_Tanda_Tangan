import {
  FileSignature,
  QrCode,
  ShieldCheck,
  CheckCircle2,
  PenTool,
  ScanLine,
  ArrowRight,
  Database,
} from 'lucide-react';
import {
  AUDIT_ACTION_LABELS,
  METHOD_LABELS,
  type AuditLog,
  type NavTab,
  type SignatureRecord,
} from '../types';
import { formatDateId, formatShortDateId } from '../lib/utils';

interface DashboardViewProps {
  signatures: SignatureRecord[];
  auditLogs: AuditLog[];
  loading: boolean;
  onNavigate: (tab: NavTab) => void;
  onInspectSignature: (sig: SignatureRecord) => void;
}

export function DashboardView({
  signatures,
  auditLogs,
  loading,
  onNavigate,
  onInspectSignature,
}: DashboardViewProps) {
  const totalSignatures = signatures.length;
  const activeCount = signatures.filter((s) => s.status === 'active').length;
  const totalQrGenerated = signatures.filter((s) => Boolean(s.token)).length;
  const totalVerified = signatures.reduce(
    (sum, s) => sum + (Number.isFinite(s.verificationCount) ? s.verificationCount : 0),
    0
  );

  const recentSignatures = signatures.slice(0, 5);
  const recentLogs = auditLogs.slice(0, 6);

  return (
    <div className="space-y-8">
      {/* KPI Strip — 4 balanced flat single-elevation cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE5DF] rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600">
              Total Tanda Tangan Terdaftar
            </p>
            <FileSignature className="h-4 w-4 text-emerald-700 shrink-0" />
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-[#111C16] font-mono tabular-nums">
            {loading ? '—' : totalSignatures}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {activeCount} aktif · {totalSignatures - activeCount} nonaktif
          </p>
        </div>

        <div className="bg-white border border-[#DCE5DF] rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600">
              Total QR Code Dibuat
            </p>
            <QrCode className="h-4 w-4 text-[#916D1D] shrink-0" />
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-[#111C16] font-mono tabular-nums">
            {loading ? '—' : totalQrGenerated}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Token unik terhubung database
          </p>
        </div>

        <div className="bg-white border border-[#DCE5DF] rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600">
              Total Dokumen Terverifikasi
            </p>
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-[#111C16] font-mono tabular-nums">
            {loading ? '—' : totalVerified}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Akumulasi pemindaian validasi
          </p>
        </div>

        <div className="bg-emerald-900 border border-emerald-900 rounded-xl p-5 text-white">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-emerald-100">
              Tanda Tangan Aktif
            </p>
            <ShieldCheck className="h-4 w-4 text-[#E7D5A3] shrink-0" />
          </div>
          <p className="mt-3 text-3xl font-bold tracking-tight text-white font-mono tabular-nums">
            {loading ? '—' : activeCount}
          </p>
          <p className="mt-1.5 text-xs text-[#E7D5A3]">
            Siap digunakan untuk pengesahan
          </p>
        </div>
      </section>

      {/* Quick Action Bar */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('create')}
          className="group flex items-center justify-between gap-4 bg-white border border-[#DCE5DF] rounded-xl p-5 text-left transition-colors hover:border-emerald-700 cursor-pointer"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200/70">
              <PenTool className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#111C16]">
                Buat Tanda Tangan Baru
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Gambar, unggah PNG/JPG, atau ketik nama
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-800 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('verify')}
          className="group flex items-center justify-between gap-4 bg-white border border-[#DCE5DF] rounded-xl p-5 text-left transition-colors hover:border-[#916D1D] cursor-pointer"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#FBF8F0] text-[#916D1D] border border-[#E7D5A3]">
              <ScanLine className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#111C16]">
                Verifikasi QR Code
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Pindai dengan kamera atau unggah gambar QR
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#916D1D] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('database')}
          className="group flex items-center justify-between gap-4 bg-white border border-[#DCE5DF] rounded-xl p-5 text-left transition-colors hover:border-emerald-700 cursor-pointer"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-700 border border-slate-200">
              <Database className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#111C16]">
                Database &amp; Ekspor Excel
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Kelola data, cetak kartu PDF, atau ekspor XLSX
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-800 shrink-0" />
        </button>
      </section>

      {/* Main Split: Recent Signatures + Recent Activity */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Recent Signatures */}
        <div className="xl:col-span-7 bg-white border border-[#DCE5DF] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E7EEE9] flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#111C16]">
                Tanda Tangan Terbaru
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftar penandatangan yang baru didaftarkan ke sistem
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('database')}
              className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lihat Semua
            </button>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : recentSignatures.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-700">
                Belum ada tanda tangan terdaftar
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Mulai dengan membuat tanda tangan digital pertama untuk menghasilkan QR Code unik.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('create')}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-900 transition-colors cursor-pointer"
              >
                <PenTool className="h-3.5 w-3.5" />
                Buat Tanda Tangan
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E7EEE9] text-xs font-medium text-slate-500">
                    <th className="px-6 py-3">Penandatangan</th>
                    <th className="px-4 py-3">No. Registrasi</th>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EF]">
                  {recentSignatures.map((sig) => (
                    <tr
                      key={sig.id}
                      className="hover:bg-[#F7FAF8] transition-colors"
                    >
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-[#111C16] truncate max-w-[190px]">
                          {sig.signerName}
                        </p>
                        <p className="text-xs text-slate-500 truncate max-w-[190px]">
                          {sig.signerTitle} · {METHOD_LABELS[sig.method]}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {sig.registrationNumber}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {formatShortDateId(sig.createdAt)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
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
                      <td className="px-6 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onInspectSignature(sig)}
                          className="text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
                        >
                          Detail QR
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="xl:col-span-5 bg-white border border-[#DCE5DF] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E7EEE9] flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#111C16]">
                Aktivitas Terbaru
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Catatan perubahan dan verifikasi sistem
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('audit')}
              className="text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Riwayat
            </button>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : recentLogs.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500">
              Belum ada aktivitas yang tercatat.
            </div>
          ) : (
            <ul className="divide-y divide-[#EEF2EF]">
              {recentLogs.map((log) => (
                <li key={log.id} className="px-6 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111C16]">
                        {AUDIT_ACTION_LABELS[log.action] || log.action}
                        <span className="font-normal text-slate-400"> · </span>
                        <span className="font-normal text-emerald-800">
                          {log.targetLabel}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                        {log.details}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                        {log.actorName || log.actorEmail} · {formatDateId(log.createdAt, true)}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
