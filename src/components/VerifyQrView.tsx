import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  Upload,
  Search,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  ArrowLeft,
  SwitchCamera,
  ShieldCheck,
} from 'lucide-react';
import { doc, getDoc, increment, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { extractTokenFromScan, formatDateId, generateSafeId } from '../lib/utils';
import {
  FIELD_LIMITS,
  type SignatureRecord,
  type VerificationToken,
} from '../types';

interface VerifyQrViewProps {
  initialToken?: string;
  isPublicMode?: boolean;
  isAdminMode?: boolean;
  currentUserId?: string;
  currentUserName?: string;
  currentUserEmail?: string;
  signatures?: SignatureRecord[];
  onVerifiedAdminLog?: (token: string) => void;
  onExitPublicMode?: () => void;
}

type VerifyState =
  | { status: 'idle' }
  | { status: 'loading'; token: string }
  | { status: 'valid'; data: VerificationToken }
  | { status: 'inactive'; data: VerificationToken }
  | { status: 'invalid'; token: string; reason: string };

export function VerifyQrView({
  initialToken = '',
  isPublicMode = false,
  isAdminMode = false,
  currentUserId = '',
  currentUserName = '',
  currentUserEmail = '',
  signatures = [],
  onVerifiedAdminLog,
  onExitPublicMode,
}: VerifyQrViewProps) {
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [verifyState, setVerifyState] = useState<VerifyState>({ status: 'idle' });
  const [showAdminPreview, setShowAdminPreview] = useState(false);

  // Camera Scanner state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [scanning, setScanning] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  }, []);

  const performVerification = useCallback(
    async (rawInput: string) => {
      const token = extractTokenFromScan(rawInput);
      setTokenInput(token);
      setShowAdminPreview(false);

      if (!token || !FIELD_LIMITS.idPattern.test(token) || token.length < 4 || token.length > 128) {
        setVerifyState({
          status: 'invalid',
          token: token || '-',
          reason: 'Format token QR Code tidak dikenali atau tidak valid.',
        });
        return;
      }

      setVerifyState({ status: 'loading', token });

      try {
        const snap = await getDoc(doc(db, 'verifications', token));
        if (!snap.exists()) {
          setVerifyState({
            status: 'invalid',
            token,
            reason: 'Token QR Code tidak ditemukan pada database resmi.',
          });
          return;
        }

        const data = snap.data() as VerificationToken;
        if (data.status === 'active') {
          setVerifyState({ status: 'valid', data });
        } else {
          setVerifyState({ status: 'inactive', data });
        }

        // Log verification audit & increment counter only when authenticated admin scans inside console
        if (isAdminMode && currentUserId) {
          const matchedSig = signatures.find((s) => s.token === token);
          try {
            const batch = writeBatch(db);
            const logId = generateSafeId('LOG');
            batch.set(doc(db, 'auditLogs', logId), {
              action: 'VERIFY_QR',
              targetId: token,
              targetLabel: `${data.signerName} (${data.registrationNumber})`.slice(
                0,
                FIELD_LIMITS.auditTargetLabelMax
              ),
              details: `Memverifikasi QR Code token ${token} dengan hasil ${
                data.status === 'active' ? 'VALID' : 'NONAKTIF / TIDAK VALID'
              }.`.slice(0, FIELD_LIMITS.auditDetailsMax),
              actorId: currentUserId,
              actorName: currentUserName.slice(0, FIELD_LIMITS.displayNameMax),
              actorEmail: currentUserEmail.slice(0, FIELD_LIMITS.emailMax),
              createdAt: serverTimestamp(),
            });
            if (matchedSig) {
              batch.update(doc(db, 'signatures', matchedSig.id), {
                verificationCount: increment(1),
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
            onVerifiedAdminLog?.(token);
          } catch {
            // Do not break verification result UI if audit logging fails
          }
        }
      } catch {
        setVerifyState({
          status: 'invalid',
          token,
          reason: 'Gagal terhubung ke server verifikasi. Periksa koneksi internet Anda.',
        });
      }
    },
    [isAdminMode, currentUserId, currentUserName, currentUserEmail, signatures, onVerifiedAdminLog]
  );

  // Auto-verify initial token from URL (?verify=...)
  useEffect(() => {
    if (initialToken) {
      performVerification(initialToken);
    }
  }, [initialToken]);

  // Stop camera on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = scanCanvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (code && code.data) {
          stopCamera();
          performVerification(code.data);
          return;
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanFrame);
  }, [performVerification, stopCamera]);

  const startCamera = async (overrideFacing?: 'environment' | 'user') => {
    const targetFacing = overrideFacing ?? facingMode;
    setCameraError(null);
    stopCamera();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Browser atau perangkat ini tidak mendukung akses kamera.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: targetFacing },
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setScanning(true);

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
          rafRef.current = requestAnimationFrame(scanFrame);
        }
      }, 60);
    } catch {
      setCameraError(
        'Izin kamera ditolak atau kamera tidak tersedia. Anda tetap dapat mengunggah foto QR Code atau memasukkan token secara manual.'
      );
      setScanning(false);
    }
  };

  const handleToggleFacing = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (scanning) {
      startCamera(next);
    }
  };

  const handleUploadQrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Gambar gagal dibaca.'));
        el.src = objectUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Kanvas tidak tersedia.');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (decoded && decoded.data) {
        performVerification(decoded.data);
      } else {
        setVerifyState({
          status: 'invalid',
          token: '-',
          reason: 'QR Code tidak terdeteksi pada gambar yang diunggah. Pastikan gambar jelas dan tidak buram.',
        });
      }
    } catch {
      setVerifyState({
        status: 'invalid',
        token: '-',
        reason: 'Gagal memproses gambar QR Code.',
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    stopCamera();
    performVerification(tokenInput);
  };

  const matchedAdminSig =
    isAdminMode && (verifyState.status === 'valid' || verifyState.status === 'inactive')
      ? signatures.find((s) => s.token === verifyState.data.token)
      : undefined;

  const content = (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Scanner & Input Column */}
      <div className="lg:col-span-6 bg-white border border-[#DCE5DF] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E7EEE9]">
          <h2 className="text-base font-semibold text-[#111C16]">
            Pemindai QR Code Verifikasi
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pindai menggunakan kamera HP/komputer, unggah gambar QR, atau tempel token
          </p>
        </div>

        <div className="p-6 space-y-5">
          {/* Live Camera Viewport */}
          <div className="relative bg-[#0B1C16] rounded-xl overflow-hidden aspect-[4/3] flex items-center justify-center border border-[#1E3B30]">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${scanning ? 'block' : 'hidden'}`}
            />
            <canvas ref={scanCanvasRef} className="hidden" />

            {scanning ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-52 h-52 border-2 border-[#E7D5A3] rounded-2xl shadow-[0_0_0_9999px_rgba(6,28,20,0.45)]" />
              </div>
            ) : (
              <div className="text-center px-6">
                <Camera className="h-10 w-10 mx-auto text-emerald-400/70" />
                <p className="mt-3 text-sm font-medium text-white">
                  Kamera Pemindai Belum Aktif
                </p>
                <p className="mt-1 text-xs text-emerald-200/80">
                  Klik tombol di bawah untuk mengaktifkan kamera perangkat
                </p>
              </div>
            )}
          </div>

          {cameraError && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 leading-relaxed">
              {cameraError}
            </div>
          )}

          {/* Camera & Upload Action Row */}
          <div className="flex flex-wrap gap-2.5">
            {!scanning ? (
              <button
                type="button"
                onClick={() => startCamera()}
                className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 transition-colors cursor-pointer"
              >
                <Camera className="h-4 w-4 text-[#E7D5A3]" />
                Mulai Kamera
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-800 transition-colors cursor-pointer"
                >
                  <CameraOff className="h-4 w-4" />
                  Hentikan Kamera
                </button>
                <button
                  type="button"
                  onClick={handleToggleFacing}
                  aria-label="Ganti kamera"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <SwitchCamera className="h-4 w-4" />
                  Putar
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-white px-4 py-2.5 text-sm font-medium text-emerald-900 hover:bg-emerald-50 transition-colors cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              Unggah Foto QR
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleUploadQrImage}
              className="hidden"
            />
          </div>

          {/* Manual Token Lookup */}
          <form onSubmit={handleManualSubmit} className="pt-4 border-t border-[#E7EEE9] space-y-2">
            <label
              htmlFor="manual-token"
              className="block text-xs font-medium text-slate-700"
            >
              Atau Masukkan Token / Tautan Verifikasi
            </label>
            <div className="flex gap-2">
              <input
                id="manual-token"
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Contoh: SIGQR-2026-..."
                className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-xs focus:border-emerald-700 focus:ring-1 focus:ring-emerald-700 outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#064E3B] px-4 py-2.5 text-xs font-medium text-white hover:bg-emerald-900 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Search className="h-3.5 w-3.5" />
                Periksa
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Verification Certificate Result Column */}
      <div className="lg:col-span-6 bg-white border border-[#DCE5DF] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E7EEE9]">
          <h2 className="text-base font-semibold text-[#111C16]">
            Hasil Verifikasi Keaslian
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pemeriksaan langsung terhadap token resmi pada database
          </p>
        </div>

        <div className="p-6">
          {verifyState.status === 'idle' && (
            <div className="py-12 text-center">
              <ShieldCheck className="h-12 w-12 mx-auto text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">
                Menunggu Pemindaian QR Code
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                Arahkan kamera ke QR Code pada dokumen atau masukkan token unik untuk melihat status validitas tanda tangan.
              </p>
            </div>
          )}

          {verifyState.status === 'loading' && (
            <div className="py-14 text-center">
              <div className="mx-auto h-8 w-8 rounded-full border-2 border-emerald-700 border-t-transparent animate-spin" />
              <p className="mt-4 text-sm font-medium text-slate-700">
                Memeriksa keaslian token...
              </p>
              <p className="mt-1 font-mono text-xs text-slate-400">{verifyState.token}</p>
            </div>
          )}

          {verifyState.status === 'invalid' && (
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-6 text-center">
              <XCircle className="h-12 w-12 mx-auto text-red-700" />
              <h3 className="mt-3 text-xl font-bold text-red-900">
                TIDAK VALID
              </h3>
              <p className="mt-2 text-sm text-red-800 leading-relaxed">
                {verifyState.reason}
              </p>
              {verifyState.token && verifyState.token !== '-' && (
                <p className="mt-3 font-mono text-xs text-red-700/80 break-all">
                  Token: {verifyState.token}
                </p>
              )}
            </div>
          )}

          {(verifyState.status === 'valid' || verifyState.status === 'inactive') && (
            <div className="space-y-5">
              {/* Status Banner */}
              <div
                className={`rounded-xl border p-5 flex items-center gap-4 ${
                  verifyState.status === 'valid'
                    ? 'border-emerald-300 bg-emerald-50/80'
                    : 'border-amber-300 bg-amber-50'
                }`}
              >
                {verifyState.status === 'valid' ? (
                  <CheckCircle2 className="h-10 w-10 shrink-0 text-emerald-700" />
                ) : (
                  <ShieldAlert className="h-10 w-10 shrink-0 text-amber-700" />
                )}
                <div>
                  <p
                    className={`text-lg font-bold tracking-tight ${
                      verifyState.status === 'valid' ? 'text-emerald-900' : 'text-amber-900'
                    }`}
                  >
                    {verifyState.status === 'valid'
                      ? 'VALID & TERVERIFIKASI'
                      : 'TIDAK VALID (NONAKTIF)'}
                  </p>
                  <p
                    className={`text-xs mt-0.5 ${
                      verifyState.status === 'valid' ? 'text-emerald-800' : 'text-amber-800'
                    }`}
                  >
                    {verifyState.status === 'valid'
                      ? 'Tanda tangan tercatat aktif dan resmi pada database instansi.'
                      : 'Token ini terdaftar, tetapi telah dinonaktifkan oleh administrator.'}
                  </p>
                </div>
              </div>

              {/* Verified Details */}
              <dl className="divide-y divide-[#EEF2EF] text-sm">
                <div className="py-3 grid grid-cols-3 gap-2">
                  <dt className="text-xs text-slate-500">Nama Penandatangan</dt>
                  <dd className="col-span-2 font-semibold text-[#111C16]">
                    {verifyState.data.signerName}
                  </dd>
                </div>
                <div className="py-3 grid grid-cols-3 gap-2">
                  <dt className="text-xs text-slate-500">Jabatan</dt>
                  <dd className="col-span-2 text-[#111C16]">
                    {verifyState.data.signerTitle}
                  </dd>
                </div>
                <div className="py-3 grid grid-cols-3 gap-2">
                  <dt className="text-xs text-slate-500">Instansi</dt>
                  <dd className="col-span-2 text-[#111C16]">
                    {verifyState.data.institution}
                  </dd>
                </div>
                <div className="py-3 grid grid-cols-3 gap-2">
                  <dt className="text-xs text-slate-500">Nomor Registrasi</dt>
                  <dd className="col-span-2 font-mono text-xs font-semibold text-emerald-900 tabular-nums">
                    {verifyState.data.registrationNumber}
                  </dd>
                </div>
                <div className="py-3 grid grid-cols-3 gap-2">
                  <dt className="text-xs text-slate-500">Tanggal Penerbitan</dt>
                  <dd className="col-span-2 text-xs text-slate-700 tabular-nums">
                    {formatDateId(verifyState.data.issuedAt, true)}
                  </dd>
                </div>
                <div className="py-3 grid grid-cols-3 gap-2">
                  <dt className="text-xs text-slate-500">Token Verifikasi</dt>
                  <dd className="col-span-2 font-mono text-xs text-slate-600 break-all">
                    {verifyState.data.token}
                  </dd>
                </div>
                {(verifyState.data.documentTitle || verifyState.data.documentNumber) && (
                  <div className="py-3 grid grid-cols-3 gap-2">
                    <dt className="text-xs text-slate-500">Dokumen Terkait</dt>
                    <dd className="col-span-2 text-xs text-[#111C16]">
                      {verifyState.data.documentTitle || '-'}
                      {verifyState.data.documentNumber ? (
                        <span className="block mt-0.5 font-mono text-slate-500">
                          No: {verifyState.data.documentNumber}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                )}
              </dl>

              {/* Privacy Notice & Optional Admin-Only Signature Preview */}
              {isAdminMode && matchedAdminSig ? (
                <div className="pt-3 border-t border-[#E7EEE9]">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-xs text-slate-500">
                      Pratinjau Khusus Administrator
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowAdminPreview((v) => !v)}
                      className="text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
                    >
                      {showAdminPreview ? 'Sembunyikan Gambar' : 'Tampilkan Spesimen'}
                    </button>
                  </div>
                  {showAdminPreview && (
                    <div className="signature-checkerboard border border-[#DCE5DF] rounded-lg p-4 h-24 flex items-center justify-center">
                      <img
                        src={matchedAdminSig.signatureDataUrl}
                        alt="Spesimen tanda tangan"
                        className="max-h-18 object-contain"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <p className="pt-3 border-t border-[#E7EEE9] text-[11px] text-slate-500 leading-relaxed">
                  Demi keamanan, gambar asli tanda tangan tidak ditampilkan pada halaman verifikasi publik dan hanya dapat diakses oleh administrator berwenang.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (isPublicMode) {
    return (
      <div className="min-h-screen bg-[#F4F7F5] flex flex-col">
        <header className="w-full bg-white border-b border-[#E2E8E4] px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-emerald-800 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5 text-[#E7D5A3]" />
            </div>
            <span className="text-base font-bold tracking-tight text-emerald-950 whitespace-nowrap shrink-0">
              SIGNATURE QR GENERATOR
            </span>
          </div>
          {onExitPublicMode && (
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onExitPublicMode();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Login Admin
            </button>
          )}
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-[#111C16]">
              Verifikasi Keaslian QR Code
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Layanan publik untuk memeriksa keabsahan tanda tangan digital dan dokumen resmi.
            </p>
          </div>
          {content}
        </main>
      </div>
    );
  }

  return content;
}
