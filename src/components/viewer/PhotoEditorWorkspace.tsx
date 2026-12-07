import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  Crop,
  Highlighter,
  PenTool,
  Redo2,
  Sliders,
  Sparkles,
  Undo2,
} from 'lucide-react';
import {
  buildCssFilterString,
  computeCropPixelRect,
  FILTER_PRESETS,
  renderMarkupLayer,
} from '../../utils/editorRender';
import {
  DEFAULT_CROP_BOX,
  hasEditorChanges,
  type AdjustParamKey,
  type CapsuleMode,
  type CropAspectRatio,
  type EditorToolId,
  type MarkupPoint,
  type MarkupStroke,
  type MarkupToolType,
  type NormalizedCropBox,
  type PhotoEditorState,
} from '../../types/editor';
import type { ImportedMediaItem } from '../../types/navigation';

interface PhotoEditorWorkspaceProps {
  item: ImportedMediaItem;
  capsuleMode: Exclude<CapsuleMode, 'viewer'>;
  draftState: PhotoEditorState;
  appliedCropPreview: { url: string; width: number; height: number } | null;
  canUndoEditor: boolean;
  canRedoEditor: boolean;
  isComparing: boolean;
  isRatioOpen: boolean;
  intensityFocusTick: number;
  selectedAdjustParam: AdjustParamKey;
  markupTool: MarkupToolType;
  markupColor: string;
  markupSize: number;
  isEraserActive: boolean;
  showDiscardConfirm: boolean;
  onSelectTool: (tool: EditorToolId) => void;
  onUpdateDraft: (
    updater: (prev: PhotoEditorState) => PhotoEditorState
  ) => void;
  onUndoEditor: () => void;
  onRedoEditor: () => void;
  onSelectAdjustParam: (param: AdjustParamKey) => void;
  onSelectMarkupTool: (tool: MarkupToolType) => void;
  onSelectMarkupColor: (color: string) => void;
  onSelectMarkupSize: (size: number) => void;
  onAddMarkupStroke: (stroke: MarkupStroke) => void;
  onRequestExit: () => void;
  onConfirmDiscardExit: () => void;
  onCancelDiscardExit: () => void;
}

type CropHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e';

const EDITOR_TOOLS: {
  id: EditorToolId;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'crop', label: 'Crop', icon: Crop },
  { id: 'filters', label: 'Filters', icon: Sparkles },
  { id: 'adjust', label: 'Adjust', icon: Sliders },
  { id: 'markup', label: 'Markup', icon: PenTool },
];

const CROP_RATIOS: { id: CropAspectRatio; label: string; value?: number }[] = [
  { id: 'free', label: 'Free' },
  { id: 'original', label: 'Original' },
  { id: '1:1', label: '1:1', value: 1 },
  { id: '3:4', label: '3:4', value: 3 / 4 },
  { id: '4:3', label: '4:3', value: 4 / 3 },
  { id: '9:16', label: '9:16', value: 9 / 16 },
  { id: '16:9', label: '16:9', value: 16 / 9 },
];

const ADJUST_PARAMS: {
  key: AdjustParamKey;
  label: string;
  min: number;
  max: number;
}[] = [
  { key: 'exposure', label: 'Exposure', min: -100, max: 100 },
  { key: 'brightness', label: 'Brightness', min: -100, max: 100 },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { key: 'warmth', label: 'Warmth', min: -100, max: 100 },
  { key: 'vignette', label: 'Vignette', min: 0, max: 100 },
];

const MARKUP_COLORS = [
  { id: 'white', value: '#FFFFFF', label: 'White' },
  { id: 'silver', value: '#A0A0A0', label: 'Grey' },
  { id: 'black', value: '#111111', label: 'Black' },
  { id: 'red', value: '#EF4444', label: 'Red' },
  { id: 'yellow', value: '#FACC15', label: 'Yellow' },
  { id: 'blue', value: '#3B82F6', label: 'Blue' },
];

const MARKUP_SIZES = [
  { id: 'thin', label: 'S', value: 0.008 },
  { id: 'medium', label: 'M', value: 0.016 },
  { id: 'thick', label: 'L', value: 0.028 },
];

const MIN_CROP_SPAN = 0.14;

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function clampRange(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function fitSizeInBox(
  boxW: number,
  boxH: number,
  aspectRatio: number
): { width: number; height: number } {
  if (boxW <= 0 || boxH <= 0) return { width: 280, height: 280 };
  const safeAr =
    aspectRatio > 0 && Number.isFinite(aspectRatio) ? aspectRatio : 1;
  const boxAr = boxW / boxH;
  if (safeAr > boxAr) {
    return { width: boxW, height: boxW / safeAr };
  }
  return { width: boxH * safeAr, height: boxH };
}

function computeAspectCropBox(
  aspectId: CropAspectRatio,
  rotAr: number,
  originalAr: number
): NormalizedCropBox {
  if (aspectId === 'free') {
    return { ...DEFAULT_CROP_BOX };
  }
  const targetRealAr =
    aspectId === 'original'
      ? originalAr
      : CROP_RATIOS.find((r) => r.id === aspectId)?.value || rotAr;
  const normRatio = targetRealAr / Math.max(0.05, rotAr);

  let w = 1;
  let h = 1 / normRatio;
  if (h > 1) {
    h = 1;
    w = normRatio;
  }
  w = Math.max(0.1, Math.min(1, w));
  h = Math.max(0.1, Math.min(1, h));
  return {
    x: (1 - w) / 2,
    y: (1 - h) / 2,
    width: w,
    height: h,
  };
}

function updateCropBoxFromDrag(
  handle: CropHandle,
  startBox: NormalizedCropBox,
  dx: number,
  dy: number,
  lockedNormRatio: number | null
): NormalizedCropBox {
  const sLeft = startBox.x;
  const sTop = startBox.y;
  const sRight = startBox.x + startBox.width;
  const sBottom = startBox.y + startBox.height;

  if (handle === 'move') {
    return {
      x: clampRange(startBox.x + dx, 0, 1 - startBox.width),
      y: clampRange(startBox.y + dy, 0, 1 - startBox.height),
      width: startBox.width,
      height: startBox.height,
    };
  }

  // Freeform resizing across all 4 corners + 4 edges
  if (!lockedNormRatio) {
    let left = sLeft;
    let right = sRight;
    let top = sTop;
    let bottom = sBottom;

    if (handle === 'nw' || handle === 'sw' || handle === 'w') {
      left = clampRange(sLeft + dx, 0, sRight - MIN_CROP_SPAN);
    }
    if (handle === 'ne' || handle === 'se' || handle === 'e') {
      right = clampRange(sRight + dx, sLeft + MIN_CROP_SPAN, 1);
    }
    if (handle === 'nw' || handle === 'ne' || handle === 'n') {
      top = clampRange(sTop + dy, 0, sBottom - MIN_CROP_SPAN);
    }
    if (handle === 'sw' || handle === 'se' || handle === 's') {
      bottom = clampRange(sBottom + dy, sTop + MIN_CROP_SPAN, 1);
    }

    return {
      x: clamp01(left),
      y: clamp01(top),
      width: Math.max(MIN_CROP_SPAN, right - left),
      height: Math.max(MIN_CROP_SPAN, bottom - top),
    };
  }

  // Aspect-ratio locked resizing across all 4 corners + 4 edges
  const minW = Math.min(0.85, Math.max(0.08, 0.1 * lockedNormRatio));
  const minH = minW / lockedNormRatio;

  if (handle === 'nw') {
    const maxW = Math.min(sRight, sBottom * lockedNormRatio);
    const wFromX = sRight - (sLeft + dx);
    const wFromY = (sBottom - (sTop + dy)) * lockedNormRatio;
    const desiredW = Math.abs(dx) >= Math.abs(dy) ? wFromX : wFromY;
    const w = clampRange(desiredW, Math.min(minW, maxW), maxW);
    const h = w / lockedNormRatio;
    return { x: sRight - w, y: sBottom - h, width: w, height: h };
  }

  if (handle === 'ne') {
    const maxW = Math.min(1 - sLeft, sBottom * lockedNormRatio);
    const wFromX = sRight + dx - sLeft;
    const wFromY = (sBottom - (sTop + dy)) * lockedNormRatio;
    const desiredW = Math.abs(dx) >= Math.abs(dy) ? wFromX : wFromY;
    const w = clampRange(desiredW, Math.min(minW, maxW), maxW);
    const h = w / lockedNormRatio;
    return { x: sLeft, y: sBottom - h, width: w, height: h };
  }

  if (handle === 'sw') {
    const maxW = Math.min(sRight, (1 - sTop) * lockedNormRatio);
    const wFromX = sRight - (sLeft + dx);
    const wFromY = (sBottom + dy - sTop) * lockedNormRatio;
    const desiredW = Math.abs(dx) >= Math.abs(dy) ? wFromX : wFromY;
    const w = clampRange(desiredW, Math.min(minW, maxW), maxW);
    const h = w / lockedNormRatio;
    return { x: sRight - w, y: sTop, width: w, height: h };
  }

  if (handle === 'se') {
    const maxW = Math.min(1 - sLeft, (1 - sTop) * lockedNormRatio);
    const wFromX = sRight + dx - sLeft;
    const wFromY = (sBottom + dy - sTop) * lockedNormRatio;
    const desiredW = Math.abs(dx) >= Math.abs(dy) ? wFromX : wFromY;
    const w = clampRange(desiredW, Math.min(minW, maxW), maxW);
    const h = w / lockedNormRatio;
    return { x: sLeft, y: sTop, width: w, height: h };
  }

  if (handle === 'w' || handle === 'e') {
    const midY = (sTop + sBottom) / 2;
    const maxW = Math.min(handle === 'w' ? sRight : 1 - sLeft, lockedNormRatio);
    const desiredW = handle === 'w' ? sRight - (sLeft + dx) : sRight + dx - sLeft;
    const w = clampRange(desiredW, Math.min(minW, maxW), maxW);
    const h = w / lockedNormRatio;
    const top = clampRange(midY - h / 2, 0, 1 - h);
    const left = handle === 'w' ? sRight - w : sLeft;
    return { x: left, y: top, width: w, height: h };
  }

  // 'n' or 's'
  const midX = (sLeft + sRight) / 2;
  const maxH = Math.min(handle === 'n' ? sBottom : 1 - sTop, 1 / lockedNormRatio);
  const desiredH = handle === 'n' ? sBottom - (sTop + dy) : sBottom + dy - sTop;
  const h = clampRange(desiredH, Math.min(minH, maxH), maxH);
  const w = h * lockedNormRatio;
  const left = clampRange(midX - w / 2, 0, 1 - w);
  const top = handle === 'n' ? sBottom - h : sTop;
  return { x: left, y: top, width: w, height: h };
}

export const PhotoEditorWorkspace: React.FC<PhotoEditorWorkspaceProps> = ({
  item,
  capsuleMode,
  draftState,
  appliedCropPreview,
  canUndoEditor,
  canRedoEditor,
  isComparing,
  isRatioOpen,
  intensityFocusTick,
  selectedAdjustParam,
  markupTool,
  markupColor,
  markupSize,
  isEraserActive,
  showDiscardConfirm,
  onSelectTool,
  onUpdateDraft,
  onUndoEditor,
  onRedoEditor,
  onSelectAdjustParam,
  onSelectMarkupTool,
  onSelectMarkupColor,
  onSelectMarkupSize,
  onAddMarkupStroke,
  onRequestExit,
  onConfirmDiscardExit,
  onCancelDiscardExit,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const markupCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const intensitySliderRef = useRef<HTMLInputElement | null>(null);

  const [stageBounds, setStageBounds] = useState({ width: 340, height: 360 });
  const [naturalDims, setNaturalDims] = useState<{
    width: number;
    height: number;
  }>({
    width: item.width || 1200,
    height: item.height || 1200,
  });
  const [rotatedPreviewUrl, setRotatedPreviewUrl] = useState<string | null>(
    null
  );

  // Active crop drag state tracked via window listeners for reliable Android touch drag
  const cropDragRef = useRef<{
    handle: CropHandle;
    pointerId: number;
    startX: number;
    startY: number;
    startBox: NormalizedCropBox;
    lockedNormRatio: number | null;
  } | null>(null);

  // Active markup drawing state
  const activeStrokeRef = useRef<MarkupPoint[] | null>(null);
  const isDrawingRef = useRef(false);

  // Measure canvas stage container cleanly
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBounds({ width: rect.width, height: rect.height });
      }
    };
    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, [capsuleMode, isRatioOpen]);

  // Focus filter intensity slider when capsule's Intensity button is tapped
  useEffect(() => {
    if (capsuleMode === 'filters' && intensityFocusTick > 0) {
      intensitySliderRef.current?.focus();
    }
  }, [capsuleMode, intensityFocusTick]);

  // Pre-render rotated preview URL when rotationDeg !== 0 for interactive Crop/Filter/Adjust/Markup preview
  useEffect(() => {
    const rot = ((draftState.rotationDeg % 360) + 360) % 360;
    if (rot === 0 || !item.previewUrl) {
      setRotatedPreviewUrl(null);
      return;
    }

    let cancelled = false;
    let generatedUrl: string | null = null;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const maxPreviewDim = 1600;
      const scale = Math.min(
        1,
        maxPreviewDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
      );
      const srcW = Math.max(1, Math.round((img.naturalWidth || 1200) * scale));
      const srcH = Math.max(1, Math.round((img.naturalHeight || 900) * scale));
      const isOdd = rot % 180 !== 0;

      const canvas = document.createElement('canvas');
      canvas.width = isOdd ? srcH : srcW;
      canvas.height = isOdd ? srcW : srcH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);

      canvas.toBlob(
        (blob) => {
          if (cancelled || !blob) return;
          generatedUrl = URL.createObjectURL(blob);
          setRotatedPreviewUrl(generatedUrl);
        },
        'image/png',
        0.92
      );
    };
    img.src = item.previewUrl;

    return () => {
      cancelled = true;
      if (generatedUrl) {
        URL.revokeObjectURL(generatedUrl);
      }
    };
  }, [draftState.rotationDeg, item.previewUrl]);

  const effectiveRotatedSrc = rotatedPreviewUrl || item.previewUrl;
  const originalAr =
    naturalDims.width > 0 && naturalDims.height > 0
      ? naturalDims.width / naturalDims.height
      : 1;
  const isOddRotation = ((draftState.rotationDeg % 360) + 360) % 180 !== 0;
  const rotatedAr = isOddRotation ? 1 / originalAr : originalAr;

  const isCropView = capsuleMode === 'crop';

  const liveCropPixels = useMemo(
    () =>
      computeCropPixelRect(
        naturalDims.width,
        naturalDims.height,
        draftState.rotationDeg,
        draftState.cropBox
      ),
    [
      draftState.cropBox,
      draftState.rotationDeg,
      naturalDims.height,
      naturalDims.width,
    ]
  );

  // Outside Crop mode, render the genuine canvas-cropped image when available (or uncropped original during Compare)
  const nonCropSrc = isComparing
    ? item.previewUrl
    : appliedCropPreview?.url || effectiveRotatedSrc;

  const displayAr = isCropView
    ? rotatedAr
    : isComparing
      ? originalAr
      : appliedCropPreview
        ? appliedCropPreview.width / Math.max(1, appliedCropPreview.height)
        : rotatedAr *
          (draftState.cropBox.width / Math.max(0.05, draftState.cropBox.height));

  // Leave generous margin inside stageContainerRef so unclipped corner/edge handles are comfortable on touchscreens
  const stageInset = isCropView ? 28 : 8;
  const fittedPreview = useMemo(
    () =>
      fitSizeInBox(
        Math.max(120, stageBounds.width - stageInset),
        Math.max(120, stageBounds.height - stageInset),
        displayAr
      ),
    [displayAr, stageBounds.height, stageBounds.width, stageInset]
  );

  const cssFilter = useMemo(() => {
    if (isComparing) return 'none';
    return buildCssFilterString(draftState);
  }, [draftState, isComparing]);

  const vignetteOpacity = isComparing
    ? 0
    : Math.min(0.82, (draftState.adjustments.vignette / 100) * 0.78);

  // Sync transparent markup canvas layer with committed/draft strokes
  const redrawMarkupCanvas = useCallback(
    (extraPoints?: MarkupPoint[]) => {
      const canvas = markupCanvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.max(1, Math.round(fittedPreview.width * dpr));
      const targetH = Math.max(1, Math.round(fittedPreview.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (isComparing) {
        ctx.clearRect(0, 0, targetW, targetH);
        return;
      }

      const strokesToDraw: MarkupStroke[] =
        extraPoints && extraPoints.length > 0
          ? [
              ...draftState.markupStrokes,
              {
                id: 'live-stroke',
                tool: markupTool,
                isEraser: isEraserActive,
                color: markupColor,
                sizeNormalized: markupSize,
                points: extraPoints,
              },
            ]
          : draftState.markupStrokes;

      renderMarkupLayer(ctx, strokesToDraw, targetW, targetH);
    },
    [
      draftState.markupStrokes,
      fittedPreview.height,
      fittedPreview.width,
      isComparing,
      isEraserActive,
      markupColor,
      markupSize,
      markupTool,
    ]
  );

  useEffect(() => {
    redrawMarkupCanvas();
  }, [redrawMarkupCanvas]);

  // Global window pointer listeners for rock-solid Android touch + desktop mouse crop dragging
  useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      const drag = cropDragRef.current;
      const stage = cropStageRef.current;
      if (!drag || drag.pointerId !== e.pointerId || !stage) return;

      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dx = (e.clientX - drag.startX) / rect.width;
      const dy = (e.clientY - drag.startY) / rect.height;
      const nextBox = updateCropBoxFromDrag(
        drag.handle,
        drag.startBox,
        dx,
        dy,
        drag.lockedNormRatio
      );

      onUpdateDraft((prev) => ({
        ...prev,
        cropBox: nextBox,
      }));
    };

    const handleWindowPointerEnd = (e: PointerEvent) => {
      if (cropDragRef.current && cropDragRef.current.pointerId === e.pointerId) {
        cropDragRef.current = null;
      }
    };

    window.addEventListener('pointermove', handleWindowPointerMove, {
      passive: true,
    });
    window.addEventListener('pointerup', handleWindowPointerEnd);
    window.addEventListener('pointercancel', handleWindowPointerEnd);
    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerEnd);
      window.removeEventListener('pointercancel', handleWindowPointerEnd);
    };
  }, [onUpdateDraft]);

  const handleCropPointerDown = (
    handle: CropHandle,
    e: React.PointerEvent
  ) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Fallback to window listeners if synthetic pointer capture unsupported
    }

    const aspectConfig = CROP_RATIOS.find((r) => r.id === draftState.cropAspect);
    const lockedNormRatio =
      draftState.cropAspect === 'free'
        ? null
        : (draftState.cropAspect === 'original'
            ? originalAr
            : aspectConfig?.value || rotatedAr) / Math.max(0.05, rotatedAr);

    cropDragRef.current = {
      handle,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startBox: { ...draftState.cropBox },
      lockedNormRatio,
    };
  };

  // Markup canvas pointer handlers
  const getMarkupPoint = (
    clientX: number,
    clientY: number
  ): MarkupPoint | null => {
    const canvas = markupCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: clamp01((clientX - rect.left) / rect.width),
      y: clamp01((clientY - rect.top) / rect.height),
    };
  };

  const handleMarkupPointerDown = (
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (capsuleMode !== 'markup') return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getMarkupPoint(e.clientX, e.clientY);
    if (!pt) return;
    isDrawingRef.current = true;
    activeStrokeRef.current = [pt];
    redrawMarkupCanvas(activeStrokeRef.current);
  };

  const handleMarkupPointerMove = (
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (!isDrawingRef.current || capsuleMode !== 'markup') return;
    const pt = getMarkupPoint(e.clientX, e.clientY);
    if (!pt || !activeStrokeRef.current) return;
    const last = activeStrokeRef.current[activeStrokeRef.current.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) return;
    activeStrokeRef.current.push(pt);
    redrawMarkupCanvas(activeStrokeRef.current);
  };

  const finishMarkupStroke = () => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    isDrawingRef.current = false;
    const points = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (points.length > 0) {
      onAddMarkupStroke({
        id: `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool: markupTool,
        isEraser: isEraserActive,
        color: markupColor,
        sizeNormalized: markupSize,
        points,
      });
    }
  };

  const activeAdjustConfig =
    ADJUST_PARAMS.find((p) => p.key === selectedAdjustParam) || ADJUST_PARAMS[0];
  const activeAdjustValue = draftState.adjustments[activeAdjustConfig.key];
  const isDirty = hasEditorChanges(draftState);

  const modeTitleMap: Record<Exclude<CapsuleMode, 'viewer'>, string> = {
    editor: 'Edit Photo',
    crop: 'Crop & Rotate',
    filters: 'Filters',
    adjust: 'Adjust',
    markup: 'Markup',
  };

  return (
    <div
      className="absolute inset-0 z-20 bg-black text-white flex flex-col select-none overflow-hidden"
      aria-label="Photo Editor"
    >
      {/* Editor Top Bar */}
      <header className="shrink-0 flex items-center justify-between px-4 pt-3 min-[420px]:pt-[52px] pb-2">
        <button
          type="button"
          onClick={onRequestExit}
          aria-label="Exit photo editor"
          className="w-10 h-10 rounded-full border border-[#555555] bg-black flex items-center justify-center text-white hover:border-white/70 active:scale-[0.94] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <ArrowLeft className="w-[18px] h-[18px]" strokeWidth={1.9} />
        </button>

        <div className="flex flex-col items-center">
          <div className="flex items-center gap-2">
            <span className="text-[14px] font-semibold text-white tracking-[-0.01em]">
              {modeTitleMap[capsuleMode]}
            </span>
            {isDirty && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-white"
                title="Unsaved changes"
                aria-label="Unsaved changes"
              />
            )}
          </div>
          {(capsuleMode === 'crop' || appliedCropPreview) && !isComparing && (
            <span className="text-[10.5px] text-[#A0A0A0] tabular-nums leading-tight mt-0.5">
              {capsuleMode === 'crop'
                ? `${liveCropPixels.width} × ${liveCropPixels.height} · ${((draftState.rotationDeg % 360) + 360) % 360}°`
                : `${appliedCropPreview!.width} × ${appliedCropPreview!.height} px`}
            </span>
          )}
        </div>

        {/* Non-destructive Editor Undo / Redo controls (hidden in Markup where capsule hosts Undo/Redo) */}
        <div className="flex items-center justify-end gap-1.5 min-w-[72px]">
          {capsuleMode !== 'markup' && (
            <>
              <button
                type="button"
                disabled={!canUndoEditor}
                onClick={onUndoEditor}
                aria-label="Undo edit"
                className="w-8 h-8 rounded-full border border-[#555555] bg-black flex items-center justify-center text-white disabled:opacity-30 hover:border-white/70 active:scale-[0.94] transition-all"
              >
                <Undo2 className="w-3.5 h-3.5" strokeWidth={1.9} />
              </button>
              <button
                type="button"
                disabled={!canRedoEditor}
                onClick={onRedoEditor}
                aria-label="Redo edit"
                className="w-8 h-8 rounded-full border border-[#555555] bg-black flex items-center justify-center text-white disabled:opacity-30 hover:border-white/70 active:scale-[0.94] transition-all"
              >
                <Redo2 className="w-3.5 h-3.5" strokeWidth={1.9} />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Editor Image Canvas (unchanged centered monochrome canvas) */}
      <div
        ref={stageContainerRef}
        className="relative flex-1 min-h-0 w-full flex items-center justify-center px-3.5 py-3 overflow-hidden"
      >
        {effectiveRotatedSrc ? (
          <div
            ref={cropStageRef}
            style={{
              width: fittedPreview.width,
              height: fittedPreview.height,
            }}
            className="relative flex items-center justify-center bg-black"
          >
            {/* Clipped Image + Scrim Layer */}
            <div className="relative w-full h-full overflow-hidden bg-black">
              {isCropView ? (
                <img
                  src={effectiveRotatedSrc}
                  alt={item.name}
                  draggable={false}
                  onLoad={(e) => {
                    const imgEl = e.currentTarget;
                    if (
                      draftState.rotationDeg % 360 === 0 &&
                      imgEl.naturalWidth > 0 &&
                      imgEl.naturalHeight > 0
                    ) {
                      setNaturalDims({
                        width: imgEl.naturalWidth,
                        height: imgEl.naturalHeight,
                      });
                    }
                  }}
                  style={{ filter: cssFilter }}
                  className="w-full h-full object-fill pointer-events-none select-none"
                />
              ) : (
                <img
                  src={nonCropSrc}
                  alt={item.name}
                  draggable={false}
                  onLoad={(e) => {
                    const imgEl = e.currentTarget;
                    if (
                      !appliedCropPreview &&
                      !isComparing &&
                      draftState.rotationDeg % 360 === 0 &&
                      imgEl.naturalWidth > 0 &&
                      imgEl.naturalHeight > 0
                    ) {
                      setNaturalDims({
                        width: imgEl.naturalWidth,
                        height: imgEl.naturalHeight,
                      });
                    }
                  }}
                  style={{ filter: cssFilter }}
                  className="w-full h-full object-contain pointer-events-none select-none"
                />
              )}

              {/* Dimmed Scrim Outside Crop Frame (clipped cleanly to image bounds) */}
              {isCropView && (
                <div
                  aria-hidden="true"
                  style={{
                    left: `${draftState.cropBox.x * 100}%`,
                    top: `${draftState.cropBox.y * 100}%`,
                    width: `${draftState.cropBox.width * 100}%`,
                    height: `${draftState.cropBox.height * 100}%`,
                    boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.65)',
                  }}
                  className="absolute pointer-events-none"
                />
              )}

              {/* Live Vignette Overlay */}
              {!isCropView && vignetteOpacity > 0 && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `radial-gradient(circle, rgba(0,0,0,0) 35%, rgba(0,0,0,${vignetteOpacity.toFixed(
                      3
                    )}) 100%)`,
                  }}
                />
              )}
            </div>

            {/* Live Markup Canvas Layer (always synced when not in Crop mode) */}
            {!isCropView && (
              <canvas
                ref={markupCanvasRef}
                onPointerDown={handleMarkupPointerDown}
                onPointerMove={handleMarkupPointerMove}
                onPointerUp={finishMarkupStroke}
                onPointerCancel={finishMarkupStroke}
                className={`absolute inset-0 w-full h-full touch-none ${
                  capsuleMode === 'markup'
                    ? isEraserActive
                      ? 'cursor-cell pointer-events-auto'
                      : 'cursor-crosshair pointer-events-auto'
                    : 'pointer-events-none'
                }`}
              />
            )}

            {/* Unclipped Interactive 8-Handle Crop Frame (4 corners + 4 edges + interior drag) */}
            {isCropView && (
              <div className="absolute inset-0 touch-none select-none">
                <div
                  style={{
                    left: `${draftState.cropBox.x * 100}%`,
                    top: `${draftState.cropBox.y * 100}%`,
                    width: `${draftState.cropBox.width * 100}%`,
                    height: `${draftState.cropBox.height * 100}%`,
                  }}
                  className="absolute border border-white/95 touch-none"
                >
                  {/* Move entire crop frame by dragging inside */}
                  <div
                    role="presentation"
                    aria-label="Move crop area"
                    onPointerDown={(e) => handleCropPointerDown('move', e)}
                    className="absolute inset-2 cursor-move touch-none"
                  />

                  {/* Rule of thirds grid */}
                  <span className="absolute inset-x-0 top-1/3 h-px bg-white/30 pointer-events-none" />
                  <span className="absolute inset-x-0 top-2/3 h-px bg-white/30 pointer-events-none" />
                  <span className="absolute inset-y-0 left-1/3 w-px bg-white/30 pointer-events-none" />
                  <span className="absolute inset-y-0 left-2/3 w-px bg-white/30 pointer-events-none" />

                  {/* 4 Edge Handles (top, bottom, left, right) */}
                  <button
                    type="button"
                    aria-label="Resize crop top edge"
                    onPointerDown={(e) => handleCropPointerDown('n', e)}
                    className="absolute -top-3.5 left-1/2 -translate-x-1/2 w-12 h-7 flex items-center justify-center touch-none cursor-ns-resize z-10"
                  >
                    <span className="w-7 h-[3.5px] rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.85)]" />
                  </button>
                  <button
                    type="button"
                    aria-label="Resize crop bottom edge"
                    onPointerDown={(e) => handleCropPointerDown('s', e)}
                    className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 w-12 h-7 flex items-center justify-center touch-none cursor-ns-resize z-10"
                  >
                    <span className="w-7 h-[3.5px] rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.85)]" />
                  </button>
                  <button
                    type="button"
                    aria-label="Resize crop left edge"
                    onPointerDown={(e) => handleCropPointerDown('w', e)}
                    className="absolute top-1/2 -left-3.5 -translate-y-1/2 w-7 h-12 flex items-center justify-center touch-none cursor-ew-resize z-10"
                  >
                    <span className="w-[3.5px] h-7 rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.85)]" />
                  </button>
                  <button
                    type="button"
                    aria-label="Resize crop right edge"
                    onPointerDown={(e) => handleCropPointerDown('e', e)}
                    className="absolute top-1/2 -right-3.5 -translate-y-1/2 w-7 h-12 flex items-center justify-center touch-none cursor-ew-resize z-10"
                  >
                    <span className="w-[3.5px] h-7 rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.85)]" />
                  </button>

                  {/* 4 Corner L-Handles (nw, ne, sw, se) */}
                  <button
                    type="button"
                    aria-label="Resize crop top left corner"
                    onPointerDown={(e) => handleCropPointerDown('nw', e)}
                    className="absolute -top-4 -left-4 w-9 h-9 flex items-center justify-center touch-none cursor-nwse-resize z-20"
                  >
                    <span className="w-4 h-4 translate-x-[5px] translate-y-[5px] border-t-[3px] border-l-[3px] border-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]" />
                  </button>
                  <button
                    type="button"
                    aria-label="Resize crop top right corner"
                    onPointerDown={(e) => handleCropPointerDown('ne', e)}
                    className="absolute -top-4 -right-4 w-9 h-9 flex items-center justify-center touch-none cursor-nesw-resize z-20"
                  >
                    <span className="w-4 h-4 -translate-x-[5px] translate-y-[5px] border-t-[3px] border-r-[3px] border-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]" />
                  </button>
                  <button
                    type="button"
                    aria-label="Resize crop bottom left corner"
                    onPointerDown={(e) => handleCropPointerDown('sw', e)}
                    className="absolute -bottom-4 -left-4 w-9 h-9 flex items-center justify-center touch-none cursor-nesw-resize z-20"
                  >
                    <span className="w-4 h-4 translate-x-[5px] -translate-y-[5px] border-b-[3px] border-l-[3px] border-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]" />
                  </button>
                  <button
                    type="button"
                    aria-label="Resize crop bottom right corner"
                    onPointerDown={(e) => handleCropPointerDown('se', e)}
                    className="absolute -bottom-4 -right-4 w-9 h-9 flex items-center justify-center touch-none cursor-nwse-resize z-20"
                  >
                    <span className="w-4 h-4 -translate-x-[5px] -translate-y-[5px] border-b-[3px] border-r-[3px] border-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-[13px] text-[#A0A0A0]">Preview unavailable</div>
        )}

        {/* Original indicator while holding Compare */}
        <AnimatePresence>
          {isComparing && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14 }}
              className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/85 border border-white/40 text-[11px] font-medium text-white pointer-events-none"
            >
              Original
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Inline Editor Tool Selector & Contextual Panel (docked above the single FloatingActionCapsule) */}
      <div className="shrink-0 bg-black border-t border-white/15 px-3.5 pt-2 pb-[68px] min-[420px]:pb-[86px]">
        {/* Crop Aspect Ratio Panel */}
        {capsuleMode === 'crop' && isRatioOpen && (
          <div className="mb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {CROP_RATIOS.map((ratio) => {
              const isSelected = draftState.cropAspect === ratio.id;
              return (
                <button
                  key={ratio.id}
                  type="button"
                  onClick={() => {
                    const nextBox = computeAspectCropBox(
                      ratio.id,
                      rotatedAr,
                      originalAr
                    );
                    onUpdateDraft((prev) => ({
                      ...prev,
                      cropAspect: ratio.id,
                      cropBox: nextBox,
                    }));
                  }}
                  className={`shrink-0 px-2.5 py-1 rounded-md border text-[11.5px] font-medium transition-colors ${
                    isSelected
                      ? 'border-white bg-white text-black font-semibold'
                      : 'border-[#555555] bg-black text-white hover:border-white/60'
                  }`}
                >
                  {ratio.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() =>
                onUpdateDraft((prev) => ({
                  ...prev,
                  rotationDeg: 0,
                  cropAspect: 'free',
                  cropBox: { ...DEFAULT_CROP_BOX },
                }))
              }
              className="shrink-0 px-2.5 py-1 rounded-md border border-[#555555] bg-black text-[#A0A0A0] hover:text-white hover:border-white/60 text-[11.5px] font-medium transition-colors"
            >
              Reset
            </button>
          </div>
        )}

        {/* Filters Panel (Presets + 0-100% Intensity Slider) */}
        {capsuleMode === 'filters' && (
          <div className="mb-2.5 space-y-2">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {FILTER_PRESETS.map((preset) => {
                const isSelected = draftState.filterId === preset.id;
                const thumbCss = buildCssFilterString({
                  filterId: preset.id,
                  filterIntensity: 100,
                  adjustments: draftState.adjustments,
                });
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onUpdateDraft((prev) => ({
                        ...prev,
                        filterId: preset.id,
                      }))
                    }
                    className={`shrink-0 flex flex-col items-center gap-1 rounded-lg p-1 border transition-colors ${
                      isSelected
                        ? 'border-white bg-white/[0.12]'
                        : 'border-white/15 bg-black hover:border-white/45'
                    }`}
                  >
                    <div className="w-11 h-11 rounded overflow-hidden bg-white/[0.04]">
                      {nonCropSrc && (
                        <img
                          src={nonCropSrc}
                          alt={preset.label}
                          style={{ filter: thumbCss }}
                          className="w-full h-full object-cover pointer-events-none"
                        />
                      )}
                    </div>
                    <span
                      className={`text-[10px] leading-none ${
                        isSelected ? 'text-white font-semibold' : 'text-[#A0A0A0]'
                      }`}
                    >
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 px-0.5">
              <span className="text-[11px] text-[#A0A0A0] w-14 shrink-0">
                Intensity
              </span>
              <input
                ref={intensitySliderRef}
                type="range"
                min={0}
                max={100}
                value={draftState.filterIntensity}
                aria-label="Filter intensity"
                onChange={(e) => {
                  const nextVal = Number(e.target.value);
                  onUpdateDraft((prev) => ({
                    ...prev,
                    filterIntensity: nextVal,
                  }));
                }}
                className="flex-1 accent-white h-1.5 cursor-pointer"
              />
              <span className="text-[11px] text-white tabular-nums w-9 text-right shrink-0">
                {draftState.filterIntensity}%
              </span>
            </div>
          </div>
        )}

        {/* Adjust Panel (Parameter switcher + precision slider preserving all values) */}
        {capsuleMode === 'adjust' && (
          <div className="mb-2.5 space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {ADJUST_PARAMS.map((param) => {
                const isSelected = selectedAdjustParam === param.key;
                const val = draftState.adjustments[param.key];
                return (
                  <button
                    key={param.key}
                    type="button"
                    onClick={() => onSelectAdjustParam(param.key)}
                    className={`shrink-0 px-2.5 py-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                      isSelected
                        ? 'border-white bg-white text-black font-semibold'
                        : 'border-[#555555] bg-black text-white hover:border-white/60'
                    }`}
                  >
                    <span>{param.label}</span>
                    {val !== 0 && (
                      <span
                        className={`text-[10px] tabular-nums ${
                          isSelected ? 'text-black/75' : 'text-[#A0A0A0]'
                        }`}
                      >
                        {val > 0 ? `+${val}` : val}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 px-0.5">
              <span className="text-[11px] text-[#A0A0A0] w-16 shrink-0">
                {activeAdjustConfig.label}
              </span>
              <input
                type="range"
                min={activeAdjustConfig.min}
                max={activeAdjustConfig.max}
                value={activeAdjustValue}
                aria-label={activeAdjustConfig.label}
                onChange={(e) => {
                  const nextVal = Number(e.target.value);
                  onUpdateDraft((prev) => ({
                    ...prev,
                    adjustments: {
                      ...prev.adjustments,
                      [activeAdjustConfig.key]: nextVal,
                    },
                  }));
                }}
                className="flex-1 accent-white h-1.5 cursor-pointer"
              />
              <span className="text-[11px] text-white tabular-nums w-9 text-right shrink-0">
                {activeAdjustValue > 0
                  ? `+${activeAdjustValue}`
                  : activeAdjustValue}
              </span>
            </div>
          </div>
        )}

        {/* Markup Tool Panel (stays accessible while Undo/Redo/Eraser/Done live in the floating capsule) */}
        {capsuleMode === 'markup' && (
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onSelectMarkupTool('pen')}
                aria-label="Pen tool"
                className={`px-2 py-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 ${
                  markupTool === 'pen' && !isEraserActive
                    ? 'border-white bg-white text-black font-semibold'
                    : 'border-[#555555] bg-black text-white'
                }`}
              >
                <PenTool className="w-3 h-3" strokeWidth={1.9} />
                <span>Pen</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectMarkupTool('highlighter')}
                aria-label="Highlighter tool"
                className={`px-2 py-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 ${
                  markupTool === 'highlighter' && !isEraserActive
                    ? 'border-white bg-white text-black font-semibold'
                    : 'border-[#555555] bg-black text-white'
                }`}
              >
                <Highlighter className="w-3 h-3" strokeWidth={1.9} />
                <span>Mark</span>
              </button>
            </div>

            <div className="flex items-center gap-1">
              {MARKUP_SIZES.map((sz) => (
                <button
                  key={sz.id}
                  type="button"
                  onClick={() => onSelectMarkupSize(sz.value)}
                  className={`w-6 h-6 rounded-md border text-[10px] font-semibold flex items-center justify-center ${
                    Math.abs(markupSize - sz.value) < 0.002
                      ? 'border-white bg-white text-black'
                      : 'border-[#555555] bg-black text-[#A0A0A0]'
                  }`}
                >
                  {sz.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {MARKUP_COLORS.map((c) => {
                const isSelected = markupColor === c.value && !isEraserActive;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={`${c.label} ink`}
                    onClick={() => onSelectMarkupColor(c.value)}
                    style={{ backgroundColor: c.value }}
                    className={`w-4 h-4 rounded-full border transition-transform ${
                      isSelected
                        ? 'border-white ring-2 ring-white/60 scale-110'
                        : 'border-white/35'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Integrated Editor Tool Selector Strip (Crop | Filters | Adjust | Markup) */}
        <div
          role="tablist"
          aria-label="Photo editor tools"
          className="grid grid-cols-4 items-center border-b border-white/10 pb-1"
        >
          {EDITOR_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const isSelected = capsuleMode === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectTool(tool.id)}
                className={`relative flex flex-col items-center justify-center py-1.5 text-[11px] font-medium transition-colors ${
                  isSelected ? 'text-white' : 'text-[#A0A0A0] hover:text-white/85'
                }`}
              >
                <Icon className="w-[15px] h-[15px]" strokeWidth={1.85} />
                <span className="mt-0.5 leading-none">{tool.label}</span>
                {isSelected && (
                  <motion.span
                    layoutId="editor-active-tool-indicator"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0.05 }
                        : { type: 'spring', stiffness: 420, damping: 34 }
                    }
                    className="mt-1 w-6 h-[2px] rounded-full bg-white"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Confirmation Dialog before discarding unsaved edits */}
      <AnimatePresence>
        {showDiscardConfirm && (
          <div
            className="fixed inset-0 z-[75] flex items-center justify-center px-6"
            role="dialog"
            aria-modal="true"
            aria-label="Discard unsaved edits"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCancelDiscardExit}
              className="fixed inset-0 bg-black/80 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: prefersReducedMotion ? 0.05 : 0.16 }}
              className="relative z-10 w-full max-w-[300px] rounded-2xl bg-[#0A0A0A] border border-[#555555] p-4 shadow-2xl"
            >
              <h2 className="text-[15px] font-semibold text-white">
                Discard unsaved edits?
              </h2>
              <p className="mt-1.5 text-[12.5px] leading-[1.45] text-[#A0A0A0]">
                You have unsaved changes on this photo. Discarding will revert
                them.
              </p>
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onCancelDiscardExit}
                  className="flex-1 min-h-[40px] rounded-full border border-[#555555] bg-black text-white text-[12.5px] font-medium"
                >
                  Keep editing
                </button>
                <button
                  type="button"
                  onClick={onConfirmDiscardExit}
                  className="flex-1 min-h-[40px] rounded-full bg-white text-black text-[12.5px] font-semibold"
                >
                  Discard
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
