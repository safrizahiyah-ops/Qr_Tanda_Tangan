import { ShieldCheck, QrCode, FileSignature, LogIn, LogOut, AlertCircle } from 'lucide-react';

interface AuthGateProps {
  mode: 'login' | 'unauthorized';
  userEmail?: string | null;
  authError?: string | null;
  loading: boolean;
  onLogin: () => void;
  onLogout: () => void;
  onOpenPublicVerify: () => void;
}

export function AuthGate({
  mode,
  userEmail,
  authError,
  loading,
  onLogin,
  onLogout,
  onOpenPublicVerify,
}: AuthGateProps) {
  return (
    <div className="min-h-screen bg-[#F4F7F5] flex flex-col">
      {/* Minimal clean top bar */}
      <header className="w-full bg-white border-b border-[#E2E8E4] px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-emerald-800 flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5 text-[#E7D5A3]" />
          </div>
          <span className="text-base font-bold tracking-tight text-emerald-950 whitespace-nowrap shrink-0">
            SIGNATURE QR GENERATOR
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenPublicVerify}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <QrCode className="h-4 w-4" />
          Verifikasi QR Code
        </button>
      </header>

      {/* Main split content */}
      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 items-stretch bg-white border border-[#DCE5DF] rounded-2xl overflow-hidden">
          {/* Left institutional emerald showcase */}
          <div className="lg:col-span-7 bg-emerald-900 text-white p-8 sm:p-12 flex flex-col justify-between relative">
            <div>
              <p className="text-xs font-medium tracking-wide text-[#E7D5A3]">
                Administrasi Digital Sekolah &amp; Madrasah
              </p>
              <h1 className="mt-4 text-3xl sm:text-4xl font-bold leading-tight text-balance text-white">
                Tanda Tangan Digital &amp; Verifikasi QR Code Terpercaya
              </h1>
              <p className="mt-4 text-sm sm:text-base leading-relaxed text-emerald-100/90 max-w-xl">
                Buat tanda tangan resmi transparan, hubungkan identitas penandatangan ke token QR Code unik, dan validasi keaslian dokumen surat menyurat secara aman dan instan.
              </p>
            </div>

            <div className="mt-10 pt-8 border-t border-emerald-800 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <FileSignature className="h-5 w-5 text-[#D4AF37]" />
                <p className="mt-2.5 text-sm font-semibold text-white">3 Mode Pembuatan</p>
                <p className="mt-1 text-xs leading-relaxed text-emerald-200/80">
                  Gambar langsung, unggah gambar, atau ketik nama bergaya digital.
                </p>
              </div>
              <div>
                <QrCode className="h-5 w-5 text-[#D4AF37]" />
                <p className="mt-2.5 text-sm font-semibold text-white">Token Unik Aman</p>
                <p className="mt-1 text-xs leading-relaxed text-emerald-200/80">
                  Gambar tanda tangan tidak disimpan di dalam QR Code publik.
                </p>
              </div>
              <div>
                <ShieldCheck className="h-5 w-5 text-[#D4AF37]" />
                <p className="mt-2.5 text-sm font-semibold text-white">Akses Terkontrol</p>
                <p className="mt-1 text-xs leading-relaxed text-emerald-200/80">
                  Database &amp; gambar tanda tangan hanya dapat dibuka oleh admin berwenang.
                </p>
              </div>
            </div>
          </div>

          {/* Right auth card */}
          <div className="lg:col-span-5 p-8 sm:p-10 flex flex-col justify-center bg-white">
            {mode === 'login' ? (
              <div>
                <h2 className="text-xl font-bold text-[#111C16]">
                  Masuk Administrator
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Gunakan akun Google administrator atau operator yang terdaftar untuk mengelola tanda tangan dan QR Code.
                </p>

                {authError && (
                  <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-700" />
                    <span>{authError}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onLogin}
                  disabled={loading}
                  className="mt-6 w-full inline-flex items-center justify-center gap-3 rounded-lg bg-emerald-800 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
                >
                  <LogIn className="h-4 w-4 text-[#E7D5A3]" />
                  {loading ? 'Menghubungkan...' : 'Masuk dengan Akun Google'}
                </button>

                <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span>atau</span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>

                <button
                  type="button"
                  onClick={onOpenPublicVerify}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4C49A] bg-[#FBF8F0] px-5 py-2.5 text-sm font-medium text-[#6E5114] transition-colors hover:bg-[#F4ECD6] cursor-pointer"
                >
                  <QrCode className="h-4 w-4" />
                  Pindai &amp; Verifikasi QR Code Publik
                </button>

                <p className="mt-6 text-xs text-slate-500 leading-relaxed">
                  Pemeriksaan publik hanya menampilkan status validitas dan identitas penandatangan tanpa menampilkan file gambar tanda tangan.
                </p>
              </div>
            ) : (
              <div>
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <h2 className="text-xl font-bold text-[#111C16]">
                  Akses Operator Belum Terdaftar
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Akun Google <span className="font-mono text-xs text-slate-900">{userEmail}</span> berhasil masuk, namun belum memiliki hak akses administrator pada sistem ini.
                </p>
                <p className="mt-3 text-xs text-slate-500 leading-relaxed">
                  Hubungi Super Admin untuk menambahkan alamat email Anda pada menu Hak Akses Pengguna. Anda tetap dapat menggunakan fitur verifikasi QR Code publik.
                </p>

                <div className="mt-6 flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={onOpenPublicVerify}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 transition-colors cursor-pointer"
                  >
                    <QrCode className="h-4 w-4" />
                    Buka Verifikasi QR Code Publik
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Keluar / Ganti Akun
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
