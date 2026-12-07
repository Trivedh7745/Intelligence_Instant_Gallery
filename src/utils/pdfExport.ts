export type PdfPageSize = 'a4' | 'letter' | 'fit';
export type PdfOrientation = 'portrait' | 'landscape';

const PAGE_POINTS: Record<Exclude<PdfPageSize, 'fit'>, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to load image for export.'));
    img.src = src;
  });
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  const totalLength = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

/**
 * Generates a valid single-page PDF 1.4 Blob containing the image embedded as JPEG (/DCTDecode).
 */
export async function generateImagePdfBlob(
  imageUrl: string,
  pageSize: PdfPageSize,
  orientation: PdfOrientation
): Promise<Blob> {
  const img = await loadImageElement(imageUrl);
  const imgW = img.naturalWidth || 1200;
  const imgH = img.naturalHeight || 900;

  // Render onto canvas with white background so transparent PNGs render cleanly in PDF
  const maxDim = 2000;
  const scaleDown = Math.min(1, maxDim / Math.max(imgW, imgH));
  const targetW = Math.max(1, Math.round(imgW * scaleDown));
  const targetH = Math.max(1, Math.round(imgH * scaleDown));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode image for PDF.'));
      },
      'image/jpeg',
      0.92
    );
  });

  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());

  // Determine PDF page dimensions in points (1 pt = 1/72 in)
  let pageW: number;
  let pageH: number;

  if (pageSize === 'fit') {
    const baseLong = 792;
    const aspect = targetW / targetH;
    if (orientation === 'landscape') {
      pageW = baseLong;
      pageH = Math.max(240, Math.round(baseLong / aspect));
    } else {
      pageH = baseLong;
      pageW = Math.max(240, Math.round(baseLong * aspect));
    }
  } else {
    const [w, h] = PAGE_POINTS[pageSize];
    if (orientation === 'landscape') {
      pageW = Math.max(w, h);
      pageH = Math.min(w, h);
    } else {
      pageW = Math.min(w, h);
      pageH = Math.max(w, h);
    }
  }

  const margin = pageSize === 'fit' ? 0 : 28;
  const availW = Math.max(1, pageW - margin * 2);
  const availH = Math.max(1, pageH - margin * 2);
  const fitRatio = Math.min(availW / targetW, availH / targetH);
  const drawW = targetW * fitRatio;
  const drawH = targetH * fitRatio;
  const drawX = (pageW - drawW) / 2;
  const drawY = (pageH - drawH) / 2;

  const contentStream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  const encoder = new TextEncoder();

  const header = encoder.encode('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const obj1 = encoder.encode('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  const obj2 = encoder.encode('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  const obj3 = encoder.encode(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );
  const obj4Start = encoder.encode(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${targetW} /Height ${targetH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  const obj4End = encoder.encode('\nendstream\nendobj\n');
  const obj5 = encoder.encode(
    `5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
  );

  const obj4 = concatUint8Arrays([obj4Start, jpegBytes, obj4End]);
  const objects = [obj1, obj2, obj3, obj4, obj5];

  const offsets: number[] = [];
  let cursor = header.length;
  for (const obj of objects) {
    offsets.push(cursor);
    cursor += obj.length;
  }

  const xrefLines = [
    `xref\n0 ${objects.length + 1}\n`,
    '0000000000 65535 f \n',
    ...offsets.map((off) => `${String(off).padStart(10, '0')} 00000 n \n`),
  ];
  const xref = encoder.encode(xrefLines.join(''));
  const trailer = encoder.encode(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${cursor}\n%%EOF`
  );

  const pdfBytes = concatUint8Arrays([header, ...objects, xref, trailer]);
  const pdfBuffer = pdfBytes.buffer.slice(
    pdfBytes.byteOffset,
    pdfBytes.byteOffset + pdfBytes.byteLength
  ) as ArrayBuffer;
  return new Blob([pdfBuffer], { type: 'application/pdf' });
}

export interface ImageEditOptions {
  rotationDeg: number; // 0, 90, 180, 270
  flipHorizontal: boolean;
  brightness: number; // 60..140 (default 100)
  contrast: number; // 60..140 (default 100)
  grayscale: boolean;
}

export async function renderEditedImageBlobUrl(
  imageUrl: string,
  mimeType: string,
  options: ImageEditOptions
): Promise<{
  url: string;
  blob: Blob;
  sizeBytes: number;
  width: number;
  height: number;
}> {
  const img = await loadImageElement(imageUrl);
  const srcW = img.naturalWidth || 1200;
  const srcH = img.naturalHeight || 900;

  const isRotatedOdd = options.rotationDeg % 180 !== 0;
  const outW = isRotatedOdd ? srcH : srcW;
  const outH = isRotatedOdd ? srcW : srcH;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  ctx.filter = `brightness(${options.brightness}%) contrast(${options.contrast}%)${
    options.grayscale ? ' grayscale(100%)' : ''
  }`;

  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((options.rotationDeg * Math.PI) / 180);
  if (options.flipHorizontal) {
    ctx.scale(-1, 1);
  }
  ctx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);

  const outMime =
    mimeType === 'image/png' || mimeType === 'image/webp'
      ? mimeType
      : 'image/jpeg';

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to render edited image.'));
      },
      outMime,
      0.92
    );
  });

  return {
    url: URL.createObjectURL(blob),
    blob,
    sizeBytes: blob.size,
    width: outW,
    height: outH,
  };
}
