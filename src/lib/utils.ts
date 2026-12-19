import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type { Timestamp } from 'firebase/firestore';
import {
  FIELD_LIMITS,
  METHOD_LABELS,
  type AppSettings,
  type SignatureRecord,
} from '../types';

export function generateSafeId(prefix: string): string {
  const randomBytes = new Uint8Array(6);
  crypto.getRandomValues(randomBytes);
  const hex = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  return `${prefix}-${stamp}${hex}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateVerificationToken(): string {
  const year = new Date().getFullYear();
  const randomBytes = new Uint8Array(8);
  crypto.getRandomValues(randomBytes);
  const code = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `SIGQR-${year}-${code}`;
}

export function generateRegistrationNumber(existingCount: number): string {
  const year = new Date().getFullYear();
  const seq = String(existingCount + 1).padStart(3, '0');
  const suffix = Math.floor(10 + Math.random() * 89);
  return `TTD/${year}/${seq}-${suffix}`;
}

export function getVerificationUrl(token: string): string {
  const base = window.location.origin + window.location.pathname;
  return `${base}?verify=${encodeURIComponent(token)}`;
}

export function extractTokenFromScan(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const parsed = new URL(trimmed);
      const param = parsed.searchParams.get('verify') || parsed.searchParams.get('token');
      if (param) return param.trim();
      const parts = parsed.pathname.split('/').filter(Boolean);
      return parts[parts.length - 1] || trimmed;
    }
  } catch {
    // Fallback to raw token parsing
  }
  const match = trimmed.match(/verify=([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return match[1];
  return trimmed;
}

export function formatDateId(ts: Timestamp | Date | null | undefined, withTime = false): string {
  if (!ts) return 'Baru saja';
  const date = ts instanceof Date ? ts : ts.toDate();
  const options: Intl.DateTimeFormatOptions = {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  };
  return date.toLocaleDateString('id-ID', options);
}

export function formatShortDateId(ts: Timestamp | Date | null | undefined): string {
  if (!ts) return '-';
  const date = ts instanceof Date ? ts : ts.toDate();
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function sanitizeFileName(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'tanda-tangan';
}

export function triggerDownload(url: string, filename: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar logo.'));
    img.src = src;
  });
}

/**
 * Resize an uploaded madrasah logo into a compact square-friendly PNG data URL
 * safely under Firestore's 200,000-character limit.
 */
export async function processInstitutionLogo(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(objectUrl);
    const maxDim = 200;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas browser tidak tersedia.');
    ctx.drawImage(img, 0, 0, w, h);

    let dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length > FIELD_LIMITS.logoDataUrlMax) {
      const smaller = document.createElement('canvas');
      smaller.width = Math.max(1, Math.round(w * 0.65));
      smaller.height = Math.max(1, Math.round(h * 0.65));
      const sCtx = smaller.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(canvas, 0, 0, smaller.width, smaller.height);
        dataUrl = smaller.toDataURL('image/png');
      }
    }
    if (dataUrl.length > FIELD_LIMITS.logoDataUrlMax) {
      dataUrl = canvas.toDataURL('image/webp', 0.85);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

export async function generateQrPngDataUrl(
  token: string,
  size = 512,
  logoDataUrl?: string
): Promise<string> {
  const url = getVerificationUrl(token);
  const canvas = document.createElement('canvas');
  await QRCode.toCanvas(canvas, url, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#064E3B',
      light: '#FFFFFF',
    },
  });

  if (logoDataUrl) {
    try {
      const logoImg = await loadHtmlImage(logoDataUrl);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Level H allows up to 30% occlusion; keeping badge ~23% ensures reliable scanning
        const badgeSize = Math.round(size * 0.23);
        const badgeX = (size - badgeSize) / 2;
        const badgeY = (size - badgeSize) / 2;
        const radius = Math.round(badgeSize * 0.18);

        ctx.save();
        drawRoundedRectPath(ctx, badgeX, badgeY, badgeSize, badgeSize, radius);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = Math.max(1.5, size * 0.004);
        ctx.strokeStyle = '#C8A13E';
        ctx.stroke();

        const pad = Math.round(badgeSize * 0.12);
        const innerSize = badgeSize - pad * 2;
        const ratio = logoImg.width / Math.max(1, logoImg.height);
        let drawW = innerSize;
        let drawH = innerSize;
        if (ratio > 1) {
          drawH = innerSize / ratio;
        } else {
          drawW = innerSize * ratio;
        }
        const drawX = badgeX + (badgeSize - drawW) / 2;
        const drawY = badgeY + (badgeSize - drawH) / 2;
        ctx.drawImage(logoImg, drawX, drawY, drawW, drawH);
        ctx.restore();
      }
    } catch {
      // Fallback cleanly to standard QR code if logo fails to decode
    }
  }

  return canvas.toDataURL('image/png');
}

export async function generateQrSvgString(
  token: string,
  logoDataUrl?: string
): Promise<string> {
  const url = getVerificationUrl(token);
  const svg = await QRCode.toString(url, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#064E3B',
      light: '#FFFFFF',
    },
  });

  if (!logoDataUrl) return svg;

  // Parse viewBox to overlay centered white rounded badge + madrasah logo in SVG units
  const vbMatch = svg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
  const size = vbMatch ? parseFloat(vbMatch[1]) : 41;
  const badgeSize = size * 0.23;
  const badgeX = (size - badgeSize) / 2;
  const badgeY = (size - badgeSize) / 2;
  const radius = badgeSize * 0.18;
  const pad = badgeSize * 0.12;
  const logoSize = badgeSize - pad * 2;
  const logoX = badgeX + pad;
  const logoY = badgeY + pad;
  const strokeWidth = Math.max(0.18, size * 0.005);

  const safeHref = logoDataUrl.replace(/"/g, '&quot;');
  const overlay = `<g><rect x="${badgeX.toFixed(2)}" y="${badgeY.toFixed(2)}" width="${badgeSize.toFixed(2)}" height="${badgeSize.toFixed(2)}" rx="${radius.toFixed(2)}" ry="${radius.toFixed(2)}" fill="#FFFFFF" stroke="#C8A13E" stroke-width="${strokeWidth.toFixed(2)}"/><image href="${safeHref}" x="${logoX.toFixed(2)}" y="${logoY.toFixed(2)}" width="${logoSize.toFixed(2)}" height="${logoSize.toFixed(2)}" preserveAspectRatio="xMidYMid meet"/></g>`;

  return svg.replace('</svg>', `${overlay}</svg>`);
}

export async function downloadQrPng(
  record: Pick<SignatureRecord, 'token' | 'signerName'>,
  logoDataUrl?: string
): Promise<void> {
  const dataUrl = await generateQrPngDataUrl(record.token, 1024, logoDataUrl);
  triggerDownload(dataUrl, `qr-${sanitizeFileName(record.signerName)}.png`);
}

export async function downloadQrSvg(
  record: Pick<SignatureRecord, 'token' | 'signerName'>,
  logoDataUrl?: string
): Promise<void> {
  const svg = await generateQrSvgString(record.token, logoDataUrl);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  triggerDownload(blobUrl, `qr-${sanitizeFileName(record.signerName)}.svg`);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}

export function downloadSignaturePng(record: Pick<SignatureRecord, 'signatureDataUrl' | 'signerName'>): void {
  triggerDownload(record.signatureDataUrl, `ttd-${sanitizeFileName(record.signerName)}.png`);
}

/**
 * Trim transparent margins and scale signature canvas down to fit safely within
 * Firestore's private document payload limit (< 200,000 chars).
 */
export function exportTrimmedTransparentPng(sourceCanvas: HTMLCanvasElement): string {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const ctx = sourceCanvas.getContext('2d');
  if (!ctx || w === 0 || h === 0) return '';

  const imgData = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const alpha = imgData[(y * w + x) * 4 + 3];
      if (alpha > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return '';

  const pad = 16;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
  const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);

  const maxTargetW = 560;
  const maxTargetH = 220;
  const scale = Math.min(1, maxTargetW / sw, maxTargetH / sh);
  const tw = Math.max(1, Math.round(sw * scale));
  const th = Math.max(1, Math.round(sh * scale));

  const out = document.createElement('canvas');
  out.width = tw;
  out.height = th;
  const outCtx = out.getContext('2d');
  if (!outCtx) return '';
  outCtx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, tw, th);

  let dataUrl = out.toDataURL('image/png');
  if (dataUrl.length > FIELD_LIMITS.signatureDataUrlMax) {
    // Secondary compact pass if image upload is unusually complex
    const smaller = document.createElement('canvas');
    smaller.width = Math.max(1, Math.round(tw * 0.65));
    smaller.height = Math.max(1, Math.round(th * 0.65));
    const sCtx = smaller.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(out, 0, 0, smaller.width, smaller.height);
      dataUrl = smaller.toDataURL('image/png');
    }
  }
  return dataUrl;
}

/**
 * Render an uploaded signature image onto a transparent canvas, optionally removing
 * near-white paper backgrounds so the exported PNG works cleanly over documents.
 */
export async function processUploadedSignatureImage(
  file: File,
  removeBgThreshold: number
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat file gambar.'));
      el.src = objectUrl;
    });

    const maxW = 640;
    const maxH = 280;
    const scale = Math.min(1, maxW / img.width, maxH / img.height);
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas browser tidak tersedia.');
    ctx.drawImage(img, 0, 0, w, h);

    if (removeBgThreshold > 0) {
      const imageData = ctx.getImageData(0, 0, w, h);
      const data = imageData.data;
      const cutoff = 255 - removeBgThreshold;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
        if (luminance >= cutoff) {
          data[i + 3] = 0;
        } else if (luminance >= cutoff - 25) {
          const factor = (cutoff - luminance) / 25;
          data[i + 3] = Math.round(data[i + 3] * factor);
        }
      }
      ctx.putImageData(imageData, 0, 0);
    }

    const trimmed = exportTrimmedTransparentPng(canvas);
    return trimmed || canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Render typed name onto a transparent PNG canvas using the selected cursive font.
 */
export async function renderTypedSignaturePng(
  text: string,
  fontFamily: string,
  inkColor: string,
  fontSize: number
): Promise<string> {
  const cleanText = text.trim();
  if (!cleanText) return '';

  try {
    await document.fonts.load(`${fontSize}px "${fontFamily}"`);
  } catch {
    // Continue with loaded or fallback font
  }

  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = inkColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let activeSize = fontSize;
  ctx.font = `500 ${activeSize}px "${fontFamily}", cursive`;
  while (ctx.measureText(cleanText).width > canvas.width - 80 && activeSize > 28) {
    activeSize -= 4;
    ctx.font = `500 ${activeSize}px "${fontFamily}", cursive`;
  }

  ctx.fillText(cleanText, canvas.width / 2, canvas.height / 2 + 4);
  return exportTrimmedTransparentPng(canvas);
}

/**
 * Generate a printable PDF Kartu Identitas Tanda Tangan QR Code (landscape ID card).
 */
export async function downloadSignatureIdCardPdf(
  record: SignatureRecord,
  settings: Omit<AppSettings, 'updatedBy' | 'updatedAt'>
): Promise<void> {
  const qrDataUrl = await generateQrPngDataUrl(
    record.token,
    768,
    settings.institutionLogoUrl || undefined
  );
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [90, 56], // Standard ID card ratio slightly larger for crisp print
  });

  // Clean white card background
  pdf.setFillColor(255, 255, 255);
  pdf.rect(0, 0, 90, 56, 'F');

  // Emerald top header banner
  pdf.setFillColor(6, 78, 59);
  pdf.rect(0, 0, 90, 14, 'F');

  // Gold accent hairline under header
  pdf.setFillColor(180, 138, 44);
  pdf.rect(0, 14, 90, 1.2, 'F');

  // Header typography
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.5);
  pdf.text(record.institution.toUpperCase().slice(0, 48), 5, 6.2);

  pdf.setTextColor(231, 213, 163);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(5.5);
  pdf.text(
    (settings.institutionSubtitle || 'KARTU IDENTITAS TANDA TANGAN DIGITAL').slice(0, 58),
    5,
    10.4
  );

  // Outer card frame border
  pdf.setDrawColor(210, 222, 215);
  pdf.setLineWidth(0.3);
  pdf.rect(0.4, 0.4, 89.2, 55.2);

  // Signer details (left column)
  pdf.setTextColor(100, 116, 108);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(5);
  pdf.text('NAMA PENANDATANGAN', 5, 20);

  pdf.setTextColor(17, 28, 22);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.text(record.signerName.slice(0, 32), 5, 24.2);

  pdf.setTextColor(6, 95, 70);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(6.5);
  pdf.text(record.signerTitle.slice(0, 38), 5, 28.2);

  // Registration & Status
  pdf.setTextColor(100, 116, 108);
  pdf.setFontSize(4.8);
  pdf.text('NO. REGISTRASI', 5, 33.4);
  pdf.setTextColor(17, 28, 22);
  pdf.setFont('courier', 'bold');
  pdf.setFontSize(6);
  pdf.text(record.registrationNumber, 5, 36.8);

  if (record.nip) {
    pdf.setTextColor(100, 116, 108);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(4.8);
    pdf.text('NIP / ID', 5, 40.8);
    pdf.setTextColor(51, 65, 85);
    pdf.setFont('courier', 'normal');
    pdf.setFontSize(5.8);
    pdf.text(record.nip.slice(0, 28), 5, 44);
  }

  // Signature box (bottom left)
  pdf.setDrawColor(226, 232, 228);
  pdf.setLineWidth(0.25);
  pdf.rect(5, 45.2, 42, 8.2);
  try {
    pdf.addImage(record.signatureDataUrl, 'PNG', 6.5, 45.7, 39, 7.2, undefined, 'FAST');
  } catch {
    // Fallback text if image fails decode
    pdf.setFontSize(5);
    pdf.text('Tanda Tangan Tersimpan', 14, 50);
  }

  // QR Code container (right column)
  pdf.setDrawColor(6, 78, 59);
  pdf.setLineWidth(0.35);
  pdf.rect(58.5, 19, 26.5, 26.5);
  pdf.addImage(qrDataUrl, 'PNG', 59.5, 20, 24.5, 24.5);

  pdf.setTextColor(6, 78, 59);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(5);
  pdf.text(
    record.status === 'active' ? 'STATUS: AKTIF' : 'STATUS: NONAKTIF',
    71.75,
    48.6,
    { align: 'center' }
  );

  pdf.setTextColor(100, 116, 108);
  pdf.setFont('courier', 'normal');
  pdf.setFontSize(4.5);
  pdf.text(record.token.slice(0, 24), 71.75, 51.4, { align: 'center' });

  pdf.setTextColor(145, 109, 29);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(4.4);
  pdf.text(
    `Diterbitkan: ${formatShortDateId(record.createdAt)} · ${settings.city}`,
    71.75,
    53.8,
    { align: 'center' }
  );

  pdf.save(`kartu-ttd-${sanitizeFileName(record.signerName)}.pdf`);
}

/**
 * Export signature database table to Excel (.xlsx) without leaking raw base64 images.
 */
export function exportDatabaseToExcel(records: SignatureRecord[]): void {
  const rows = records.map((r, idx) => ({
    No: idx + 1,
    'Nama Penandatangan': r.signerName,
    Jabatan: r.signerTitle,
    Instansi: r.institution,
    'NIP / ID': r.nip || '-',
    'ID Tanda Tangan': r.id,
    'Nomor Registrasi': r.registrationNumber,
    'Token QR Code': r.token,
    'Tautan Verifikasi': getVerificationUrl(r.token),
    'Dokumen Terkait': r.documentTitle || '-',
    'Nomor Dokumen': r.documentNumber || '-',
    'Metode Pembuatan': METHOD_LABELS[r.method] || r.method,
    Status: r.status === 'active' ? 'Aktif' : 'Nonaktif',
    'Jumlah Verifikasi': r.verificationCount,
    'Tanggal Dibuat': formatDateId(r.createdAt, true),
    'Dibuat Oleh': r.createdByName || r.createdByEmail || '-',
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 24 },
    { wch: 28 },
    { wch: 20 },
    { wch: 22 },
    { wch: 20 },
    { wch: 26 },
    { wch: 44 },
    { wch: 26 },
    { wch: 20 },
    { wch: 18 },
    { wch: 12 },
    { wch: 16 },
    { wch: 22 },
    { wch: 24 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Database Tanda Tangan');
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `database-tanda-tangan-${stamp}.xlsx`);
}
