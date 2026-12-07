import type {
  FilterPresetId,
  MarkupStroke,
  NormalizedCropBox,
  PhotoEditorState,
} from '../types/editor';

export interface FilterPresetConfig {
  id: FilterPresetId;
  label: string;
  grayscale: number; // 0..100
  contrastBoost: number; // additive %
  brightnessBoost: number; // additive %
  saturateBoost: number; // additive %
  sepia: number; // 0..100
  hueRotate: number; // deg
}

export const FILTER_PRESETS: FilterPresetConfig[] = [
  {
    id: 'none',
    label: 'Original',
    grayscale: 0,
    contrastBoost: 0,
    brightnessBoost: 0,
    saturateBoost: 0,
    sepia: 0,
    hueRotate: 0,
  },
  {
    id: 'mono',
    label: 'Mono',
    grayscale: 100,
    contrastBoost: 8,
    brightnessBoost: 0,
    saturateBoost: 0,
    sepia: 0,
    hueRotate: 0,
  },
  {
    id: 'noir',
    label: 'Noir',
    grayscale: 100,
    contrastBoost: 34,
    brightnessBoost: -6,
    saturateBoost: 0,
    sepia: 0,
    hueRotate: 0,
  },
  {
    id: 'silver',
    label: 'Silver',
    grayscale: 100,
    contrastBoost: 14,
    brightnessBoost: 10,
    saturateBoost: 0,
    sepia: 0,
    hueRotate: 0,
  },
  {
    id: 'fade',
    label: 'Fade',
    grayscale: 22,
    contrastBoost: -18,
    brightnessBoost: 8,
    saturateBoost: -20,
    sepia: 12,
    hueRotate: 0,
  },
  {
    id: 'vivid',
    label: 'Vivid',
    grayscale: 0,
    contrastBoost: 16,
    brightnessBoost: 4,
    saturateBoost: 42,
    sepia: 0,
    hueRotate: 0,
  },
  {
    id: 'warm',
    label: 'Warm',
    grayscale: 0,
    contrastBoost: 6,
    brightnessBoost: 3,
    saturateBoost: 12,
    sepia: 32,
    hueRotate: -6,
  },
  {
    id: 'cool',
    label: 'Cool',
    grayscale: 0,
    contrastBoost: 8,
    brightnessBoost: 2,
    saturateBoost: 10,
    sepia: 0,
    hueRotate: 14,
  },
];

export function buildCssFilterString(
  state: Pick<PhotoEditorState, 'filterId' | 'filterIntensity' | 'adjustments'>
): string {
  const preset =
    FILTER_PRESETS.find((p) => p.id === state.filterId) || FILTER_PRESETS[0];
  const intensityRatio =
    preset.id === 'none' ? 0 : Math.max(0, Math.min(100, state.filterIntensity)) / 100;

  const { exposure, brightness, contrast, saturation, warmth } = state.adjustments;

  const totalBrightness =
    100 +
    exposure * 0.45 +
    brightness * 0.5 +
    preset.brightnessBoost * intensityRatio;
  const totalContrast =
    100 + contrast * 0.55 + preset.contrastBoost * intensityRatio;
  const totalSaturate =
    100 + saturation * 0.8 + preset.saturateBoost * intensityRatio;
  const totalGrayscale = preset.grayscale * intensityRatio;
  const totalSepia =
    Math.max(0, warmth * 0.35) + preset.sepia * intensityRatio;
  const totalHue =
    (warmth < 0 ? warmth * 0.25 : 0) + preset.hueRotate * intensityRatio;

  const parts = [
    `brightness(${Math.max(20, totalBrightness).toFixed(1)}%)`,
    `contrast(${Math.max(25, totalContrast).toFixed(1)}%)`,
    `saturate(${Math.max(0, totalSaturate).toFixed(1)}%)`,
  ];

  if (totalGrayscale > 0.2) {
    parts.push(`grayscale(${Math.min(100, totalGrayscale).toFixed(1)}%)`);
  }
  if (totalSepia > 0.2) {
    parts.push(`sepia(${Math.min(100, totalSepia).toFixed(1)}%)`);
  }
  if (Math.abs(totalHue) > 0.2) {
    parts.push(`hue-rotate(${totalHue.toFixed(1)}deg)`);
  }

  return parts.join(' ');
}

export function renderMarkupLayer(
  ctx: CanvasRenderingContext2D,
  strokes: MarkupStroke[],
  width: number,
  height: number
): void {
  ctx.clearRect(0, 0, width, height);
  if (strokes.length === 0 || width <= 0 || height <= 0) return;

  const minDim = Math.max(1, Math.min(width, height));

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, stroke.sizeNormalized * minDim);

    if (stroke.isEraser) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.fillStyle = 'rgba(0,0,0,1)';
      ctx.globalAlpha = 1;
    } else if (stroke.tool === 'highlighter') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth *= 2.1;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.globalAlpha = 1;
    }

    const pts = stroke.points;
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(
        pts[0].x * width,
        pts[0].y * height,
        ctx.lineWidth / 2,
        0,
        Math.PI * 2
      );
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(pts[0].x * width, pts[0].y * height);
      for (let i = 1; i < pts.length - 1; i += 1) {
        const midX = ((pts[i].x + pts[i + 1].x) / 2) * width;
        const midY = ((pts[i].y + pts[i + 1].y) / 2) * height;
        ctx.quadraticCurveTo(
          pts[i].x * width,
          pts[i].y * height,
          midX,
          midY
        );
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x * width, last.y * height);
      ctx.stroke();
    }

    ctx.restore();
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for editing.'));
    img.src = src;
  });
}

export function computeCropPixelRect(
  naturalWidth: number,
  naturalHeight: number,
  rotationDeg: number,
  cropBox: NormalizedCropBox
): {
  rotW: number;
  rotH: number;
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const srcW = Math.max(1, Math.round(naturalWidth));
  const srcH = Math.max(1, Math.round(naturalHeight));
  const normRotation = ((rotationDeg % 360) + 360) % 360;
  const isOddRot = normRotation % 180 !== 0;
  const rotW = isOddRot ? srcH : srcW;
  const rotH = isOddRot ? srcW : srcH;

  const normX = Math.max(0, Math.min(0.98, cropBox.x));
  const normY = Math.max(0, Math.min(0.98, cropBox.y));
  const x = Math.max(0, Math.min(rotW - 1, Math.round(normX * rotW)));
  const y = Math.max(0, Math.min(rotH - 1, Math.round(normY * rotH)));
  const width = Math.max(
    1,
    Math.min(rotW - x, Math.round(cropBox.width * rotW))
  );
  const height = Math.max(
    1,
    Math.min(rotH - y, Math.round(cropBox.height * rotH))
  );

  return { rotW, rotH, x, y, width, height };
}

export async function renderCroppedImagePreview(
  imageUrl: string,
  rotationDeg: number,
  cropBox: NormalizedCropBox,
  maxPreviewDim = 2048
): Promise<{
  url: string;
  outputWidth: number;
  outputHeight: number;
}> {
  const img = await loadImage(imageUrl);
  const srcW = img.naturalWidth || 1200;
  const srcH = img.naturalHeight || 900;
  const normRotation = ((rotationDeg % 360) + 360) % 360;

  const pixelRect = computeCropPixelRect(srcW, srcH, normRotation, cropBox);

  // Rotate full original source onto intermediate canvas
  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = pixelRect.rotW;
  rotCanvas.height = pixelRect.rotH;
  const rotCtx = rotCanvas.getContext('2d');
  if (!rotCtx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  rotCtx.save();
  rotCtx.translate(pixelRect.rotW / 2, pixelRect.rotH / 2);
  rotCtx.rotate((normRotation * Math.PI) / 180);
  rotCtx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);
  rotCtx.restore();

  // Render strictly the selected crop region onto preview canvas
  const previewScale = Math.min(
    1,
    maxPreviewDim / Math.max(pixelRect.width, pixelRect.height)
  );
  const canvasW = Math.max(1, Math.round(pixelRect.width * previewScale));
  const canvasH = Math.max(1, Math.round(pixelRect.height * previewScale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = canvasW;
  outCanvas.height = canvasH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  outCtx.drawImage(
    rotCanvas,
    pixelRect.x,
    pixelRect.y,
    pixelRect.width,
    pixelRect.height,
    0,
    0,
    canvasW,
    canvasH
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to render cropped preview.'));
      },
      'image/png',
      0.94
    );
  });

  return {
    url: URL.createObjectURL(blob),
    outputWidth: pixelRect.width,
    outputHeight: pixelRect.height,
  };
}

export async function exportEditedPhotoBlob(
  imageUrl: string,
  mimeType: string,
  state: PhotoEditorState
): Promise<{
  url: string;
  blob: Blob;
  sizeBytes: number;
  width: number;
  height: number;
}> {
  const img = await loadImage(imageUrl);
  const srcW = img.naturalWidth || 1200;
  const srcH = img.naturalHeight || 900;

  // Step 1: Rotate source onto intermediate canvas
  const normRotation = ((state.rotationDeg % 360) + 360) % 360;
  const pixelRect = computeCropPixelRect(
    srcW,
    srcH,
    normRotation,
    state.cropBox
  );
  const { rotW, rotH, x: cropX, y: cropY, width: cropW, height: cropH } =
    pixelRect;

  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = rotW;
  rotCanvas.height = rotH;
  const rotCtx = rotCanvas.getContext('2d');
  if (!rotCtx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  rotCtx.save();
  rotCtx.translate(rotW / 2, rotH / 2);
  rotCtx.rotate((normRotation * Math.PI) / 180);
  rotCtx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);
  rotCtx.restore();

  // Step 2: Crop & apply filter + adjustments onto output canvas
  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  outCtx.save();
  outCtx.filter = buildCssFilterString(state);
  outCtx.drawImage(
    rotCanvas,
    cropX,
    cropY,
    cropW,
    cropH,
    0,
    0,
    cropW,
    cropH
  );
  outCtx.restore();

  // Step 3: Vignette overlay
  if (state.adjustments.vignette > 0) {
    const strength = Math.min(0.82, (state.adjustments.vignette / 100) * 0.78);
    const cx = cropW / 2;
    const cy = cropH / 2;
    const outerRadius = Math.hypot(cx, cy);
    const grad = outCtx.createRadialGradient(
      cx,
      cy,
      outerRadius * 0.32,
      cx,
      cy,
      outerRadius
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${strength.toFixed(3)})`);
    outCtx.fillStyle = grad;
    outCtx.fillRect(0, 0, cropW, cropH);
  }

  // Step 4: Composite transparent markup layer cleanly
  if (state.markupStrokes.length > 0) {
    const markupCanvas = document.createElement('canvas');
    markupCanvas.width = cropW;
    markupCanvas.height = cropH;
    const markupCtx = markupCanvas.getContext('2d');
    if (markupCtx) {
      renderMarkupLayer(markupCtx, state.markupStrokes, cropW, cropH);
      outCtx.drawImage(markupCanvas, 0, 0);
    }
  }

  const outMime =
    mimeType === 'image/png' || mimeType === 'image/webp'
      ? mimeType
      : 'image/jpeg';

  const blob = await new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to encode edited image.'));
      },
      outMime,
      0.92
    );
  });

  return {
    url: URL.createObjectURL(blob),
    blob,
    sizeBytes: blob.size,
    width: cropW,
    height: cropH,
  };
}
