import React, { useEffect, useRef, useState } from 'react';
import {
  PenTool,
  Upload,
  Type,
  Undo2,
  Trash2,
  Save,
  Download,
  QrCode,
  FileDown,
  Printer,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  downloadQrPng,
  downloadQrSvg,
  downloadSignatureIdCardPdf,
  downloadSignaturePng,
  exportTrimmedTransparentPng,
  generateQrPngDataUrl,
  generateRegistrationNumber,
  generateSafeId,
  generateVerificationToken,
  getVerificationUrl,
  processUploadedSignatureImage,
  renderTypedSignaturePng,
} from '../lib/utils';
import {
  FIELD_LIMITS,
  INK_COLORS,
  SIGNATURE_FONTS,
  type AppSettings,
  type SignatureMethod,
  type SignatureRecord,
} from '../types';

interface StrokePoint {
  x: number;
  y: number;
}

interface Stroke {
  points: StrokePoint[];
  color: string;
  width: number;
}

interface CreateSignatureViewProps {
  existingCount: number;
  settings: Omit<AppSettings, 'updatedBy' | 'updatedAt'>;
  currentUserId: string;
  currentUserName: string;
  currentUserEmail: string;
  onSaved: (record: SignatureRecord) => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
  onGoToQr: (record: SignatureRecord) => void;
}

export function CreateSignatureView({
  existingCount,
  settings,
  currentUserId,
  currentUserName,
  currentUserEmail,
  onSaved,
  onNotify,
  onGoToQr,
}: CreateSignatureViewProps) {
  const [method, setMethod] = useState<SignatureMethod>('draw');

  // Shared styling controls
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].value);
  const [lineWidth, setLineWidth] = useState<number>(3);

  // Draw canvas state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [redoStack, setRedoStack] = useState<Stroke[]>([]);
  const isDrawingRef = useRef(false);
  const currentStrokeRef = useRef<Stroke | null>(null);

  // Upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [removeBgThreshold, setRemoveBgThreshold] = useState<number>(40);

  // Type name state
  const [typedText, setTypedText] = useState<string>('');
  const [selectedFont, setSelectedFont] = useState<string>(SIGNATURE_FONTS[0].value);
  const [typedFontSize, setTypedFontSize] = useState<number>(92);

  // Live preview PNG data URL (transparent)
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');

  // Metadata form
  const [signerName, setSignerName] = useState<string>('');
  const [signerTitle, setSignerTitle] = useState<string>('');
  const [institution, setInstitution] = useState<string>(settings.institutionName);
  const [nip, setNip] = useState<string>('');
  const [registrationNumber, setRegistrationNumber] = useState<string>(() =>
    generateRegistrationNumber(existingCount)
  );
  const [documentTitle, setDocumentTitle] = useState<string>('');
  const [documentNumber, setDocumentNumber] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Created result panel
  const [createdRecord, setCreatedRecord] = useState<SignatureRecord | null>(null);
  const [createdQrUrl, setCreatedQrUrl] = useState<string>('');

  // Sync default institution when settings load
  useEffect(() => {
    setInstitution((prev) => prev || settings.institutionName);
  }, [settings.institutionName]);

  // Redraw strokes on HTML5 canvas whenever strokes change
  const redrawCanvas = (strokeList: Stroke[]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of strokeList) {
      if (s.points.length === 0) continue;
      ctx.beginPath();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (s.points.length === 1) {
        ctx.fillStyle = s.color;
        ctx.arc(s.points[0].x, s.points[0].y, s.width / 2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length - 1; i++) {
        const midX = (s.points[i].x + s.points[i + 1].x) / 2;
        const midY = (s.points[i].y + s.points[i + 1].y) / 2;
        ctx.quadraticCurveTo(s.points[i].x, s.points[i].y, midX, midY);
      }
      const last = s.points[s.points.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }
  };

  useEffect(() => {
    if (method === 'draw') {
      redrawCanvas(strokes);
      if (strokes.length > 0 && canvasRef.current) {
        setPreviewDataUrl(exportTrimmedTransparentPng(canvasRef.current));
      } else {
        setPreviewDataUrl('');
      }
    }
  }, [strokes, method]);

  // Reprocess uploaded image when threshold or file changes
  useEffect(() => {
    if (method !== 'upload') return;
    if (!uploadedFile) {
      setPreviewDataUrl('');
      return;
    }
    let cancelled = false;
    processUploadedSignatureImage(uploadedFile, removeBgThreshold)
      .then((dataUrl) => {
        if (!cancelled) setPreviewDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setFormError('Gagal memproses file gambar tanda tangan. Gunakan PNG atau JPG.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [method, uploadedFile, removeBgThreshold]);

  // Render typed name signature when text/font/color/size changes
  useEffect(() => {
    if (method !== 'type') return;
    const text = typedText.trim();
    if (!text) {
      setPreviewDataUrl('');
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      renderTypedSignaturePng(text, selectedFont, inkColor, typedFontSize)
        .then((dataUrl) => {
          if (!cancelled) setPreviewDataUrl(dataUrl);
        })
        .catch(() => {
          if (!cancelled) setPreviewDataUrl('');
        });
    }, 80);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [method, typedText, selectedFont, inkColor, typedFontSize]);

  // Canvas Pointer Events (works seamlessly on mouse, trackpad, tablet stylus, & phone touch)
  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const point = getCanvasCoords(e);
    const stroke: Stroke = {
      points: [point],
      color: inkColor,
      width: lineWidth * 1.6,
    };
    isDrawingRef.current = true;
    currentStrokeRef.current = stroke;
    setRedoStack([]);
    redrawCanvas([...strokes, stroke]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !currentStrokeRef.current) return;
    e.preventDefault();
    const point = getCanvasCoords(e);
    currentStrokeRef.current.points.push(point);
    redrawCanvas([...strokes, currentStrokeRef.current]);
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || !currentStrokeRef.current) return;
    isDrawingRef.current = false;
    const finalized = currentStrokeRef.current;
    currentStrokeRef.current = null;
    setStrokes((prev) => [...prev, finalized]);
  };

  const handleUndo = () => {
    if (strokes.length === 0) return;
    const last = strokes[strokes.length - 1];
    setStrokes((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, last]);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setStrokes((prev) => [...prev, next]);
  };

  const handleClear = () => {
    setStrokes([]);
    setRedoStack([]);
    setUploadedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setTypedText('');
    setPreviewDataUrl('');
    setFormError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      setFormError('Format file harus PNG, JPG, atau WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Ukuran gambar maksimal 5 MB.');
      return;
    }
    setFormError(null);
    setUploadedFile(file);
  };

  const handleMethodSwitch = (nextMethod: SignatureMethod) => {
    setMethod(nextMethod);
    setFormError(null);
    setCreatedRecord(null);
    if (nextMethod === 'type' && !typedText && signerName) {
      setTypedText(signerName);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = signerName.trim();
    const cleanTitle = signerTitle.trim();
    const cleanInst = institution.trim();
    const cleanReg = registrationNumber.trim();
    const cleanNip = nip.trim();
    const cleanDocTitle = documentTitle.trim();
    const cleanDocNum = documentNumber.trim();

    if (!previewDataUrl) {
      setFormError('Silakan buat, unggah, atau ketik tanda tangan terlebih dahulu.');
      return;
    }
    if (previewDataUrl.length > FIELD_LIMITS.signatureDataUrlMax) {
      setFormError('Ukuran gambar tanda tangan terlalu besar. Gunakan gambar yang lebih sederhana.');
      return;
    }
    if (cleanName.length < FIELD_LIMITS.signerNameMin || cleanName.length > FIELD_LIMITS.signerNameMax) {
      setFormError(`Nama penandatangan wajib ${FIELD_LIMITS.signerNameMin}–${FIELD_LIMITS.signerNameMax} karakter.`);
      return;
    }
    if (cleanTitle.length < FIELD_LIMITS.signerTitleMin || cleanTitle.length > FIELD_LIMITS.signerTitleMax) {
      setFormError(`Jabatan wajib ${FIELD_LIMITS.signerTitleMin}–${FIELD_LIMITS.signerTitleMax} karakter.`);
      return;
    }
    if (cleanInst.length < FIELD_LIMITS.institutionMin || cleanInst.length > FIELD_LIMITS.institutionMax) {
      setFormError(`Instansi wajib ${FIELD_LIMITS.institutionMin}–${FIELD_LIMITS.institutionMax} karakter.`);
      return;
    }
    if (cleanReg.length < FIELD_LIMITS.regMin || cleanReg.length > FIELD_LIMITS.regMax) {
      setFormError(`Nomor registrasi wajib ${FIELD_LIMITS.regMin}–${FIELD_LIMITS.regMax} karakter.`);
      return;
    }

    setSaving(true);
    const sigId = generateSafeId('SIG');
    const token = generateVerificationToken();
    const logId = generateSafeId('LOG');

    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();

      // 1. Public token doc (ZERO signature image, ZERO private email/NIP)
      batch.set(doc(db, 'verifications', token), {
        token,
        registrationNumber: cleanReg,
        signerName: cleanName,
        signerTitle: cleanTitle,
        institution: cleanInst,
        documentTitle: cleanDocTitle.slice(0, FIELD_LIMITS.docTitleMax),
        documentNumber: cleanDocNum.slice(0, FIELD_LIMITS.docNumberMax),
        status: 'active',
        ownerId: currentUserId,
        issuedAt: now,
        updatedAt: now,
      });

      // 2. Private admin-only signature record
      batch.set(doc(db, 'signatures', sigId), {
        id: sigId,
        registrationNumber: cleanReg,
        token,
        signerName: cleanName,
        signerTitle: cleanTitle,
        institution: cleanInst,
        nip: cleanNip.slice(0, FIELD_LIMITS.nipMax),
        documentTitle: cleanDocTitle.slice(0, FIELD_LIMITS.docTitleMax),
        documentNumber: cleanDocNum.slice(0, FIELD_LIMITS.docNumberMax),
        method,
        inkColor: inkColor.slice(0, FIELD_LIMITS.inkColorMax),
        lineWidth: method === 'draw' ? lineWidth : method === 'type' ? typedFontSize : 0,
        fontFamily: method === 'type' ? selectedFont.slice(0, FIELD_LIMITS.fontFamilyMax) : '',
        signatureDataUrl: previewDataUrl,
        status: 'active',
        verificationCount: 0,
        ownerId: currentUserId,
        createdByName: currentUserName.slice(0, FIELD_LIMITS.displayNameMax),
        createdByEmail: currentUserEmail.slice(0, FIELD_LIMITS.emailMax),
        createdAt: now,
        updatedAt: now,
      });

      // 3. Immutable audit log
      batch.set(doc(db, 'auditLogs', logId), {
        action: 'CREATE_SIGNATURE',
        targetId: sigId,
        targetLabel: `${cleanName} (${cleanReg})`.slice(0, FIELD_LIMITS.auditTargetLabelMax),
        details: `Mendaftarkan tanda tangan baru melalui metode ${
          method === 'draw' ? 'Gambar Langsung' : method === 'upload' ? 'Unggah Gambar' : 'Ketik Nama'
        } dengan token ${token}.`.slice(0, FIELD_LIMITS.auditDetailsMax),
        actorId: currentUserId,
        actorName: currentUserName.slice(0, FIELD_LIMITS.displayNameMax),
        actorEmail: currentUserEmail.slice(0, FIELD_LIMITS.emailMax),
        createdAt: now,
      });

      await batch.commit();

      const localRecord: SignatureRecord = {
        id: sigId,
        registrationNumber: cleanReg,
        token,
        signerName: cleanName,
        signerTitle: cleanTitle,
        institution: cleanInst,
        nip: cleanNip,
        documentTitle: cleanDocTitle,
        documentNumber: cleanDocNum,
        method,
        inkColor,
        lineWidth: method === 'draw' ? lineWidth : method === 'type' ? typedFontSize : 0,
        fontFamily: method === 'type' ? selectedFont : '',
        signatureDataUrl: previewDataUrl,
        status: 'active',
        verificationCount: 0,
        ownerId: currentUserId,
        createdByName: currentUserName,
        createdByEmail: currentUserEmail,
        createdAt: null,
        updatedAt: null,
      };

      const qrUrl = await generateQrPngDataUrl(
        token,
        512,
        settings.institutionLogoUrl || undefined
      );
      setCreatedRecord(localRecord);
      setCreatedQrUrl(qrUrl);
      setRegistrationNumber(generateRegistrationNumber(existingCount + 1));
      onSaved(localRecord);
      onNotify('success', `Tanda tangan ${cleanName} berhasil disimpan dan QR Code telah dibuat.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'signatures');
    } finally {
      setSaving(false);
    }
  };

  if (createdRecord) {
    return (
      <div className="bg-white border border-[#DCE5DF] rounded-xl p-6 sm:p-8 max-w-4xl mx-auto">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#E7EEE9]">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#111C16]">
                Tanda Tangan &amp; QR Code Berhasil Dibuat
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Token unik telah aktif di database dan siap diverifikasi melalui kamera perangkat.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreatedRecord(null);
              handleClear();
            }}
            className="px-4 py-2 text-xs font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 cursor-pointer"
          >
            Buat Tanda Tangan Lain
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* QR Card Preview */}
          <div className="md:col-span-5 flex flex-col items-center p-6 rounded-xl bg-[#F8FAF9] border border-[#DCE5DF]">
            {createdQrUrl && (
              <img
                src={createdQrUrl}
                alt={`QR Code untuk ${createdRecord.signerName}`}
                className="w-48 h-48 rounded-lg bg-white p-2 border border-emerald-800/20"
              />
            )}
            <p className="mt-4 font-mono text-xs font-semibold text-emerald-900 tabular-nums">
              {createdRecord.token}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 text-center break-all">
              {getVerificationUrl(createdRecord.token)}
            </p>
          </div>

          {/* Info & Download Controls */}
          <div className="md:col-span-7 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Nama Penandatangan</p>
                <p className="font-semibold text-[#111C16] mt-0.5">{createdRecord.signerName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Jabatan</p>
                <p className="font-medium text-[#111C16] mt-0.5">{createdRecord.signerTitle}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Instansi</p>
                <p className="font-medium text-[#111C16] mt-0.5">{createdRecord.institution}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Nomor Registrasi</p>
                <p className="font-mono text-xs font-semibold text-emerald-900 mt-1 tabular-nums">
                  {createdRecord.registrationNumber}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs text-slate-500 mb-2">Preview Tanda Tangan Transparan</p>
              <div className="signature-checkerboard border border-[#DCE5DF] rounded-lg p-4 flex items-center justify-center h-28">
                <img
                  src={createdRecord.signatureDataUrl}
                  alt="Tanda tangan transparan"
                  className="max-h-20 object-contain"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => downloadSignaturePng(createdRecord)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                TTD PNG
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadQrPng(createdRecord, settings.institutionLogoUrl || undefined)
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                QR PNG
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadQrSvg(createdRecord, settings.institutionLogoUrl || undefined)
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                QR SVG
              </button>
              <button
                type="button"
                onClick={() => downloadSignatureIdCardPdf(createdRecord, settings)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer sm:col-span-2"
              >
                <FileDown className="h-3.5 w-3.5 text-[#E7D5A3]" />
                Unduh Kartu Identitas PDF
              </button>
              <button
                type="button"
                onClick={() => onGoToQr(createdRecord)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-[#6E5114] bg-[#FBF8F0] border border-[#E7D5A3] rounded-lg hover:bg-[#F4ECD6] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak Kartu
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left 7 columns: Signature Creation Studio */}
      <div className="xl:col-span-7 bg-white border border-[#DCE5DF] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E7EEE9] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#111C16]">
              Area Pembuatan Tanda Tangan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih metode pembuatan dan atur tampilan tinta sesuai kebutuhan
            </p>
          </div>

          {/* Segmented Mode Control */}
          <div className="inline-flex items-center gap-1 p-1 bg-[#EFF4F1] rounded-lg">
            <button
              type="button"
              onClick={() => handleMethodSwitch('draw')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                method === 'draw'
                  ? 'bg-white text-emerald-900 shadow-sm'
                  : 'text-slate-600 hover:text-emerald-900'
              }`}
            >
              <PenTool className="h-3.5 w-3.5" />
              Gambar
            </button>
            <button
              type="button"
              onClick={() => handleMethodSwitch('upload')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                method === 'upload'
                  ? 'bg-white text-emerald-900 shadow-sm'
                  : 'text-slate-600 hover:text-emerald-900'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              Unggah
            </button>
            <button
              type="button"
              onClick={() => handleMethodSwitch('type')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                method === 'type'
                  ? 'bg-white text-emerald-900 shadow-sm'
                  : 'text-slate-600 hover:text-emerald-900'
              }`}
            >
              <Type className="h-3.5 w-3.5" />
              Ketik Nama
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Mode 1: Draw on Canvas */}
          {method === 'draw' && (
            <>
              <div className="signature-checkerboard border border-[#CBD7D0] rounded-xl overflow-hidden relative">
                <canvas
                  ref={canvasRef}
                  width={900}
                  height={320}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className="w-full h-64 sm:h-72 touch-none cursor-crosshair block"
                />
                {strokes.length === 0 && (
                  <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-400">
                    Gambar tanda tangan di area ini menggunakan mouse atau jari
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Warna Tinta
                    </label>
                    <div className="flex items-center gap-2">
                      {INK_COLORS.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          title={c.label}
                          aria-label={c.label}
                          onClick={() => setInkColor(c.value)}
                          className={`h-7 w-7 rounded-full border-2 transition-transform cursor-pointer ${
                            inkColor === c.value
                              ? 'border-[#C8A13E] scale-110'
                              : 'border-slate-200 hover:scale-105'
                          }`}
                          style={{ backgroundColor: c.value }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="line-width"
                      className="block text-xs font-medium text-slate-600 mb-1.5 tabular-nums"
                    >
                      Ketebalan Garis: {lineWidth}px
                    </label>
                    <input
                      id="line-width"
                      type="range"
                      min={1}
                      max={8}
                      step={0.5}
                      value={lineWidth}
                      onChange={(e) => setLineWidth(Number(e.target.value))}
                      className="w-36 accent-emerald-800 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={strokes.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Ulangi
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={redoStack.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Kembalikan
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Mode 2: Upload PNG/JPG */}
          {method === 'upload' && (
            <div className="space-y-4">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-[#C7D6CD] rounded-xl p-10 text-center bg-[#F9FBFA] hover:border-emerald-700 hover:bg-emerald-50/40 transition-colors cursor-pointer"
              >
                <Upload className="h-8 w-8 mx-auto text-emerald-700" />
                <p className="mt-3 text-sm font-medium text-[#111C16]">
                  {uploadedFile
                    ? uploadedFile.name
                    : 'Klik untuk memilih gambar tanda tangan (PNG / JPG)'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Foto tanda tangan di kertas putih dapat otomatis dijadikan transparan
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex-1 min-w-[220px]">
                  <label
                    htmlFor="bg-threshold"
                    className="block text-xs font-medium text-slate-600 mb-1.5 tabular-nums"
                  >
                    Penghapus Latar Putih: {removeBgThreshold === 0 ? 'Nonaktif' : `${removeBgThreshold}%`}
                  </label>
                  <input
                    id="bg-threshold"
                    type="range"
                    min={0}
                    max={110}
                    step={5}
                    value={removeBgThreshold}
                    onChange={(e) => setRemoveBgThreshold(Number(e.target.value))}
                    className="w-full accent-emerald-800 cursor-pointer"
                  />
                </div>
                {uploadedFile && (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus File
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Mode 3: Typed Cursive Digital Signature */}
          {method === 'type' && (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="typed-sig"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Ketik Nama untuk Gaya Tanda Tangan
                </label>
                <input
                  id="typed-sig"
                  type="text"
                  value={typedText}
                  onChange={(e) => setTypedText(e.target.value)}
                  maxLength={60}
                  placeholder="Contoh: Dr. H. Ahmad Fauzi, M.Pd."
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:ring-1 focus:ring-emerald-700 outline-none"
                />
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700 mb-2">
                  Pilih Gaya Tulisan Tangan
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {SIGNATURE_FONTS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setSelectedFont(f.value)}
                      className={`p-3 rounded-lg border text-center transition-colors cursor-pointer ${
                        selectedFont === f.value
                          ? 'border-emerald-700 bg-emerald-50/60'
                          : 'border-slate-200 bg-white hover:border-emerald-300'
                      }`}
                    >
                      <span
                        className="block text-2xl leading-tight truncate"
                        style={{ fontFamily: `"${f.value}", cursive`, color: inkColor }}
                      >
                        {typedText.trim() || 'Tanda Tangan'}
                      </span>
                      <span className="mt-1 block text-[11px] text-slate-500">
                        {f.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <div>
                  <span className="block text-xs font-medium text-slate-600 mb-1.5">
                    Warna Tinta
                  </span>
                  <div className="flex items-center gap-2">
                    {INK_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        title={c.label}
                        aria-label={c.label}
                        onClick={() => setInkColor(c.value)}
                        className={`h-7 w-7 rounded-full border-2 transition-transform cursor-pointer ${
                          inkColor === c.value
                            ? 'border-[#C8A13E] scale-110'
                            : 'border-slate-200 hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.value }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="typed-size"
                    className="block text-xs font-medium text-slate-600 mb-1.5 tabular-nums"
                  >
                    Ukuran Huruf: {typedFontSize}px
                  </label>
                  <input
                    id="typed-size"
                    type="range"
                    min={48}
                    max={128}
                    step={4}
                    value={typedFontSize}
                    onChange={(e) => setTypedFontSize(Number(e.target.value))}
                    className="w-40 accent-emerald-800 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Live Transparent Preview */}
          <div className="pt-4 border-t border-[#E7EEE9]">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-slate-700">
                Preview Hasil Tanda Tangan (PNG Transparan)
              </p>
              {previewDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    downloadSignaturePng({
                      signatureDataUrl: previewDataUrl,
                      signerName: signerName || 'tanda-tangan',
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh Preview
                </button>
              )}
            </div>
            <div className="signature-checkerboard border border-[#DCE5DF] rounded-xl h-28 flex items-center justify-center px-6">
              {previewDataUrl ? (
                <img
                  src={previewDataUrl}
                  alt="Preview tanda tangan transparan"
                  className="max-h-22 object-contain"
                />
              ) : (
                <p className="text-xs text-slate-400">
                  Hasil tanda tangan transparan akan tampil di sini
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right 5 columns: Signer Identity & Document Metadata */}
      <div className="xl:col-span-5 bg-white border border-[#DCE5DF] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E7EEE9]">
          <h2 className="text-base font-semibold text-[#111C16]">
            Identitas Penandatangan &amp; QR Code
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Data ini dihubungkan ke token QR Code unik setelah disimpan
          </p>
        </div>

        <div className="p-6 space-y-4">
          {formError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-700" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="signer-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Nama Lengkap Penandatangan <span className="text-red-600">*</span>
            </label>
            <input
              id="signer-name"
              type="text"
              required
              maxLength={FIELD_LIMITS.signerNameMax}
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              placeholder="Contoh: H. Muhammad Ridwan, S.Pd.I"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:ring-1 focus:ring-emerald-700 outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="signer-title"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Jabatan <span className="text-red-600">*</span>
            </label>
            <input
              id="signer-title"
              type="text"
              required
              maxLength={FIELD_LIMITS.signerTitleMax}
              value={signerTitle}
              onChange={(e) => setSignerTitle(e.target.value)}
              placeholder="Contoh: Kepala Madrasah"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:ring-1 focus:ring-emerald-700 outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="institution"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Instansi / Sekolah / Madrasah <span className="text-red-600">*</span>
            </label>
            <input
              id="institution"
              type="text"
              required
              maxLength={FIELD_LIMITS.institutionMax}
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="Nama sekolah atau madrasah"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:ring-1 focus:ring-emerald-700 outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="reg-number"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Nomor Registrasi <span className="text-red-600">*</span>
              </label>
              <input
                id="reg-number"
                type="text"
                required
                maxLength={FIELD_LIMITS.regMax}
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-xs tabular-nums focus:border-emerald-700 focus:ring-1 focus:ring-emerald-700 outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="nip"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                NIP / NUPTK (Opsional)
              </label>
              <input
                id="nip"
                type="text"
                maxLength={FIELD_LIMITS.nipMax}
                value={nip}
                onChange={(e) => setNip(e.target.value)}
                placeholder="Tidak tampil di QR publik"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-xs tabular-nums focus:border-emerald-700 focus:ring-1 focus:ring-emerald-700 outline-none"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#E7EEE9] space-y-3.5">
            <p className="text-xs font-medium text-slate-600">
              Informasi Dokumen Terkait (Opsional)
            </p>
            <div>
              <label
                htmlFor="doc-title"
                className="block text-xs text-slate-600 mb-1"
              >
                Perihal / Nama Dokumen
              </label>
              <input
                id="doc-title"
                type="text"
                maxLength={FIELD_LIMITS.docTitleMax}
                value={documentTitle}
                onChange={(e) => setDocumentTitle(e.target.value)}
                placeholder="Contoh: Surat Keputusan Pengangkatan Panitia"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-emerald-700 focus:ring-1 focus:ring-emerald-700 outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="doc-number"
                className="block text-xs text-slate-600 mb-1"
              >
                Nomor Surat / Dokumen
              </label>
              <input
                id="doc-number"
                type="text"
                maxLength={FIELD_LIMITS.docNumberMax}
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                placeholder="Contoh: 042/SK/MAN-U/XII/2026"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-xs focus:border-emerald-700 focus:ring-1 focus:ring-emerald-700 outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4 text-[#E7D5A3]" />
            {saving ? 'Menyimpan & Membuat QR...' : 'Simpan Tanda Tangan & Buat QR'}
          </button>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Gambar tanda tangan disimpan di koleksi privat khusus administrator. QR Code hanya memuat tautan token unik verifikasi.
          </p>
        </div>
      </div>
    </form>
  );
}
