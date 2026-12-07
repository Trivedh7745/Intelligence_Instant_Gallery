import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  type AnimationPlaybackControls,
} from 'motion/react';
import {
  ArrowLeft,
  MoreVertical,
  FolderPlus,
  FolderInput,
  Pencil,
  Info,
  FileText,
  Smartphone,
  Shield,
  X,
  Calendar,
  FileImage,
  MapPin,
  Camera,
  CloudOff,
  Folder,
  Heart,
  ChevronRight,
  Share2,
} from 'lucide-react';
import { shareMediaItem } from '../../utils/nativeShare';
import { WishlistButton } from '../common/WishlistButton';
import {
  ViewerSecondaryModals,
  type ViewerModalMode,
} from './ViewerSecondaryModals';
import { FloatingActionCapsule } from './FloatingActionCapsule';
import { getCapsuleActionsForMode } from './capsuleActions';
import { PhotoEditorWorkspace } from './PhotoEditorWorkspace';
import {
  createDefaultEditorState,
  DEFAULT_ADJUST_VALUES,
  hasEditorChanges,
  isCropBoxModified,
  type AdjustParamKey,
  type CapsuleMode,
  type EditorToolId,
  type MarkupStroke,
  type MarkupToolType,
  type PhotoEditorState,
} from '../../types/editor';
import {
  exportEditedPhotoBlob,
  renderCroppedImagePreview,
} from '../../utils/editorRender';
import {
  formatFileSize,
  formatImportDateHeading,
} from '../../utils/importClassifier';
import {
  registerTransientMediaBlob,
  renamePersistedMediaItem,
} from '../../utils/mediaStorage';
import type { ImportedMediaItem } from '../../types/navigation';

interface FullScreenImageViewerProps {
  media?: ImportedMediaItem;
  images: ImportedMediaItem[];
  initialImageId: string;
  initialImageUri?: string;
  initialOriginRect?: DOMRect | null;
  initialAspectRatio?: number;
  getThumbnailRect?: (imageId: string) => DOMRect | null;
  albums: string[];
  wishlistIds?: Set<string>;
  onClose: () => void;
  onUpdateImage: (id: string, patch: Partial<ImportedMediaItem>) => void;
  onToggleWishlist?: (item: ImportedMediaItem) => void;
  onCopyToAlbum: (item: ImportedMediaItem, albumName: string) => void;
  onCreateAlbum: (albumName: string) => void;
  onMoveToVault: (item: ImportedMediaItem) => void;
  onRemoveFromGalleryX: (item: ImportedMediaItem) => void;
}

const MAX_SCALE = 5;
const MIN_PINCH_SCALE = 0.78;
const DOUBLE_TAP_SCALE = 2.6;
const DOUBLE_TAP_DELAY_MS = 260;
const SLIDE_GAP = 16;
const EDGE_RUBBER_LIMIT = 68;
const EDGE_RUBBER_RESISTANCE = 0.36;

function getTouchDistance(touches: React.TouchList): number {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

function rubberBandAxis(value: number, maxBound: number): number {
  const safeMax = Math.max(0, maxBound);
  if (Math.abs(value) <= safeMax) return value;
  const sign = value >= 0 ? 1 : -1;
  const excess = Math.abs(value) - safeMax;
  const damped =
    (excess * EDGE_RUBBER_RESISTANCE * EDGE_RUBBER_LIMIT) /
    (EDGE_RUBBER_LIMIT + excess * EDGE_RUBBER_RESISTANCE);
  return sign * (safeMax + damped);
}

function invertRubberBandAxis(value: number, maxBound: number): number {
  const safeMax = Math.max(0, maxBound);
  if (Math.abs(value) <= safeMax) return value;
  const sign = value >= 0 ? 1 : -1;
  const bandedExcess = Math.min(
    EDGE_RUBBER_LIMIT - 0.5,
    Math.abs(value) - safeMax
  );
  const rawExcess =
    (bandedExcess * EDGE_RUBBER_LIMIT) /
    (EDGE_RUBBER_RESISTANCE * (EDGE_RUBBER_LIMIT - bandedExcess));
  return sign * (safeMax + rawExcess);
}

function getFittedImageSize(
  stageW: number,
  stageH: number,
  aspectRatio: number
): { fittedW: number; fittedH: number } {
  if (stageW <= 0 || stageH <= 0) {
    return { fittedW: 393, fittedH: 393 };
  }
  const safeAr = aspectRatio > 0 && Number.isFinite(aspectRatio) ? aspectRatio : 1;
  const stageAr = stageW / stageH;

  if (safeAr > stageAr) {
    return { fittedW: stageW, fittedH: stageW / safeAr };
  }
  return { fittedW: stageH * safeAr, fittedH: stageH };
}

function formatDetailsDateTime(ts?: number): string {
  if (!ts) return 'Unavailable';
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

function formatMegapixels(width?: number, height?: number): string {
  if (!width || !height || width <= 0 || height <= 0) {
    return 'Unavailable';
  }
  const mp = (width * height) / 1_000_000;
  return mp >= 1 ? `${mp.toFixed(1)} MP` : `${mp.toFixed(2)} MP`;
}

interface HeroTransitionGeometry {
  stageRect: DOMRect;
  thumbRect: DOMRect;
  aspectRatio: number;
}

export const FullScreenImageViewer: React.FC<FullScreenImageViewerProps> = ({
  media,
  images: rawImages,
  initialImageId,
  initialImageUri,
  initialOriginRect = null,
  initialAspectRatio,
  getThumbnailRect,
  albums,
  wishlistIds,
  onClose,
  onUpdateImage,
  onToggleWishlist,
  onCopyToAlbum,
  onCreateAlbum,
  onMoveToVault,
  onRemoveFromGalleryX,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const images = useMemo(() => {
    if (!media) return rawImages;
    if (rawImages.some((item) => item.id === media.id)) {
      return rawImages;
    }
    return [media, ...rawImages];
  }, [media, rawImages]);

  const [currentId, setCurrentId] = useState(initialImageId || media?.id || '');
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [modalMode, setModalMode] = useState<ViewerModalMode>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isZoomed, setIsZoomed] = useState(false);
  const [isPanningDrag, setIsPanningDrag] = useState(false);
  const [stageSize, setStageSize] = useState({
    width: 393,
    height: 852,
    measured: false,
  });
  const [dimensionsMap, setDimensionsMap] = useState<
    Record<string, { width: number; height: number }>
  >({});

  // Shared capsule & Photo Editor state (one single floating capsule across viewer + all editor modes)
  const [capsuleMode, setCapsuleMode] = useState<CapsuleMode>('viewer');
  const [draftEditState, setDraftEditState] = useState<PhotoEditorState>(
    createDefaultEditorState
  );
  const toolSnapshotRef = useRef<PhotoEditorState>(createDefaultEditorState());
  const [markupRedoStack, setMarkupRedoStack] = useState<MarkupStroke[]>([]);
  const [isComparing, setIsComparing] = useState(false);
  const [isRatioOpen, setIsRatioOpen] = useState(false);
  const [intensityFocusTick, setIntensityFocusTick] = useState(0);
  const [selectedAdjustParam, setSelectedAdjustParam] =
    useState<AdjustParamKey>('exposure');
  const [markupTool, setMarkupTool] = useState<MarkupToolType>('pen');
  const [markupColor, setMarkupColor] = useState('#FFFFFF');
  const [markupSize, setMarkupSize] = useState(0.016);
  const [isEraserActive, setIsEraserActive] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [appliedCropPreview, setAppliedCropPreview] = useState<{
    url: string;
    width: number;
    height: number;
  } | null>(null);
  const appliedCropUrlRef = useRef<string | null>(null);
  const cropRenderSeqRef = useRef(0);
  const [editorPast, setEditorPast] = useState<PhotoEditorState[]>([]);
  const [editorFuture, setEditorFuture] = useState<PhotoEditorState[]>([]);

  // 60 FPS GPU-composited MotionValues for dedicated Full-Screen stage and Zoom/Pan
  const backdropOpacity = useMotionValue(1);
  const heroX = useMotionValue(0);
  const heroY = useMotionValue(0);
  const heroScale = useMotionValue(1);
  const heroOpacity = useMotionValue(1);
  const heroClip = useMotionValue('none');

  const trackX = useMotionValue(0);
  const zoomScale = useMotionValue(1);
  const panX = useMotionValue(0);
  const panY = useMotionValue(0);
  const detailsSheetY = useMotionValue(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const detailsDragStartYRef = useRef<number | null>(null);
  const heroGeomRef = useRef<HeroTransitionGeometry | null>(null);
  const heroProgressRef = useRef(1);
  const heroAnimRef = useRef<AnimationPlaybackControls | null>(null);
  const heroOpenSafetyTimerRef = useRef<number | null>(null);
  const closeSafetyTimerRef = useRef<number | null>(null);
  const tapTimerRef = useRef<number | null>(null);
  const lastTapTimeRef = useRef(0);
  const lastTapPointRef = useRef({ x: 0, y: 0 });
  const lastTouchTimeRef = useRef(Date.now());
  const toastTimerRef = useRef<number | null>(null);
  const pushedHistoryRef = useRef(false);
  const isClosingRef = useRef(false);
  const hasPlayedOpenRef = useRef(false);
  const pendingTrackResetRef = useRef(false);
  const trackAnimRef = useRef<AnimationPlaybackControls | null>(null);
  const zoomAnimRef = useRef<AnimationPlaybackControls[]>([]);

  // Gesture state refs (no React re-render per touch move frame)
  const gestureModeRef = useRef<'none' | 'pan' | 'pinch' | 'swipe'>('none');
  const startPointRef = useRef({ x: 0, y: 0 });
  const startPanRef = useRef({ x: 0, y: 0 });
  const startTrackXRef = useRef(0);
  const pinchStateRef = useRef({
    startDist: 0,
    startScale: 1,
    startMidX: 0,
    startMidY: 0,
    lastMidX: 0,
    lastMidY: 0,
    startPanX: 0,
    startPanY: 0,
  });
  const movedDuringGestureRef = useRef(false);
  const mouseDownRef = useRef(false);
  const velocitySamplesRef = useRef<{ x: number; y: number; t: number }[]>([]);

  const currentIndex = Math.max(
    0,
    images.findIndex((img) => img.id === currentId)
  );
  const currentItem = images[currentIndex] || images[0];
  const prevItem = currentIndex > 0 ? images[currentIndex - 1] : null;
  const nextItem =
    currentIndex < images.length - 1 ? images[currentIndex + 1] : null;
  const isDetailsOpen = modalMode === 'details';

  const modalModeRef = useRef(modalMode);
  modalModeRef.current = modalMode;
  const isMenuOpenRef = useRef(isMenuOpen);
  isMenuOpenRef.current = isMenuOpen;
  const capsuleModeRef = useRef(capsuleMode);
  capsuleModeRef.current = capsuleMode;
  const showDiscardConfirmRef = useRef(showDiscardConfirm);
  showDiscardConfirmRef.current = showDiscardConfirm;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const stopZoomAnimations = useCallback(() => {
    zoomAnimRef.current.forEach((ctrl) => ctrl.stop());
    zoomAnimRef.current = [];
  }, []);

  const ensureHeroClearedForZoom = useCallback(() => {
    if (isClosingRef.current) return;
    if (
      heroAnimRef.current ||
      heroGeomRef.current ||
      heroProgressRef.current < 1
    ) {
      heroAnimRef.current?.stop();
      heroAnimRef.current = null;
      heroGeomRef.current = null;
      heroProgressRef.current = 1;
      heroX.set(0);
      heroY.set(0);
      heroScale.set(1);
      heroOpacity.set(1);
      heroClip.set('none');
      backdropOpacity.set(1);
    }
  }, [backdropOpacity, heroClip, heroOpacity, heroScale, heroX, heroY]);

  const getItemAspectRatio = useCallback(
    (item: ImportedMediaItem | undefined): number => {
      if (!item) return 1;
      const dims = dimensionsMap[item.id];
      if (dims && dims.width > 0 && dims.height > 0) {
        return dims.width / dims.height;
      }
      if (item.width && item.height && item.width > 0 && item.height > 0) {
        return item.width / item.height;
      }
      if (item.id === initialImageId && initialAspectRatio) {
        return initialAspectRatio;
      }
      return 1;
    },
    [dimensionsMap, initialAspectRatio, initialImageId]
  );

  const applyHeroProgress = useCallback(
    (progress: number) => {
      const geom = heroGeomRef.current;
      if (!geom || progress >= 0.9999) {
        heroX.set(0);
        heroY.set(0);
        heroScale.set(1);
        heroClip.set('none');
        return;
      }

      const clampedP = Math.max(0, Math.min(1, progress));
      const { stageRect, thumbRect, aspectRatio } = geom;
      const { fittedW, fittedH } = getFittedImageSize(
        stageRect.width,
        stageRect.height,
        aspectRatio
      );

      const thumbCenterX =
        thumbRect.left - stageRect.left + thumbRect.width / 2;
      const thumbCenterY =
        thumbRect.top - stageRect.top + thumbRect.height / 2;
      const dx = thumbCenterX - stageRect.width / 2;
      const dy = thumbCenterY - stageRect.height / 2;

      const startScale = Math.max(
        thumbRect.width / Math.max(1, fittedW),
        thumbRect.height / Math.max(1, fittedH)
      );

      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
      const curScale = lerp(startScale, 1, clampedP);
      const visW = lerp(thumbRect.width, fittedW, clampedP);
      const visH = lerp(thumbRect.height, fittedH, clampedP);
      const cropX = Math.max(0, (fittedW - visW / Math.max(0.05, curScale)) / 2);
      const cropY = Math.max(0, (fittedH - visH / Math.max(0.05, curScale)) / 2);
      const radius = lerp(12, 0, clampedP) / Math.max(0.05, curScale);

      heroX.set(lerp(dx, 0, clampedP));
      heroY.set(lerp(dy, 0, clampedP));
      heroScale.set(curScale);
      heroClip.set(
        `inset(${cropY.toFixed(1)}px ${cropX.toFixed(1)}px ${cropY.toFixed(1)}px ${cropX.toFixed(1)}px round ${radius.toFixed(1)}px)`
      );
    },
    [heroClip, heroScale, heroX, heroY]
  );

  // Keep currentId synced if caller changes selected initialImageId/media
  useEffect(() => {
    const nextId = initialImageId || media?.id;
    if (nextId) {
      setCurrentId(nextId);
    }
  }, [initialImageId, media?.id]);

  // Measure stage dimensions synchronously before paint
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize((prev) =>
          prev.measured &&
          prev.width === rect.width &&
          prev.height === rect.height
            ? prev
            : { width: rect.width, height: rect.height, measured: true }
        );
      }
    };

    updateSize();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, []);

  // Synchronously reset carousel trackX on the exact frame currentId commits
  useLayoutEffect(() => {
    if (pendingTrackResetRef.current) {
      pendingTrackResetRef.current = false;
      trackX.set(0);
    }
  }, [currentId, trackX]);

  // Clean full-screen viewer entrance over solid #000000 backdrop
  useLayoutEffect(() => {
    if (!stageSize.measured || hasPlayedOpenRef.current) return;
    hasPlayedOpenRef.current = true;

    backdropOpacity.set(1);
    heroGeomRef.current = null;
    heroProgressRef.current = 1;
    heroX.set(0);
    heroY.set(0);
    heroClip.set('none');

    if (prefersReducedMotion) {
      heroScale.set(1);
      heroOpacity.set(1);
      return;
    }

    const easeOut = [0.22, 1, 0.36, 1] as const;
    heroScale.set(0.95);
    heroOpacity.set(0.35);
    animate(heroScale, 1, { duration: 0.2, ease: easeOut });
    animate(heroOpacity, 1, { duration: 0.16, ease: easeOut });
  }, [
    backdropOpacity,
    heroClip,
    heroOpacity,
    heroScale,
    heroX,
    heroY,
    prefersReducedMotion,
    stageSize.measured,
  ]);

  // Reverse shared-element closing animation preserving Home gallery scroll
  const triggerClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsClosing(true);
    setIsMenuOpen(false);
    setModalMode(null);
    setControlsVisible(false);

    if (heroOpenSafetyTimerRef.current !== null) {
      window.clearTimeout(heroOpenSafetyTimerRef.current);
      heroOpenSafetyTimerRef.current = null;
    }
    heroAnimRef.current?.stop();
    trackAnimRef.current?.stop();
    stopZoomAnimations();

    if (prefersReducedMotion) {
      onCloseRef.current();
      return;
    }

    const el = stageRef.current;
    const stageRect = el?.getBoundingClientRect();
    const targetThumbRect =
      currentItem && getThumbnailRect
        ? getThumbnailRect(currentItem.id)
        : null;

    const isThumbVisibleInViewport =
      Boolean(stageRect && targetThumbRect) &&
      targetThumbRect!.width > 0 &&
      targetThumbRect!.height > 0 &&
      targetThumbRect!.bottom > stageRect!.top - 40 &&
      targetThumbRect!.top < stageRect!.bottom + 40;

    const easeOut = [0.22, 1, 0.36, 1] as const;

    const completeClose = () => {
      if (closeSafetyTimerRef.current !== null) {
        window.clearTimeout(closeSafetyTimerRef.current);
        closeSafetyTimerRef.current = null;
      }
      onCloseRef.current();
    };

    closeSafetyTimerRef.current = window.setTimeout(completeClose, 290);

    if (stageRect && targetThumbRect && isThumbVisibleInViewport) {
      heroGeomRef.current = {
        stageRect,
        thumbRect: targetThumbRect,
        aspectRatio: getItemAspectRatio(currentItem),
      };

      const startProgress = Math.min(0.9998, Math.max(0.01, heroProgressRef.current));
      applyHeroProgress(startProgress);

      animate(backdropOpacity, 0, { duration: 0.22, ease: easeOut });
      animate(panX, 0, { duration: 0.24, ease: easeOut });
      animate(panY, 0, { duration: 0.24, ease: easeOut });
      animate(zoomScale, 1, { duration: 0.24, ease: easeOut });
      heroAnimRef.current = animate(startProgress, 0, {
        duration: 0.24,
        ease: easeOut,
        onUpdate: (value) => {
          heroProgressRef.current = value;
          applyHeroProgress(value);
        },
        onComplete: completeClose,
      });
    } else {
      animate(backdropOpacity, 0, { duration: 0.18, ease: easeOut });
      animate(heroOpacity, 0, { duration: 0.18, ease: easeOut });
      animate(heroScale, 0.92, {
        duration: 0.18,
        ease: easeOut,
        onComplete: completeClose,
      });
    }
  }, [
    applyHeroProgress,
    backdropOpacity,
    currentItem,
    getItemAspectRatio,
    getThumbnailRect,
    heroOpacity,
    heroScale,
    panX,
    panY,
    prefersReducedMotion,
    stopZoomAnimations,
    zoomScale,
  ]);

  const triggerCloseRef = useRef(triggerClose);
  triggerCloseRef.current = triggerClose;

  // Sync if current image was deleted
  useEffect(() => {
    if (images.length === 0) {
      onCloseRef.current();
      return;
    }
    const exists = images.some((img) => img.id === currentId);
    if (!exists) {
      const clampedIdx = Math.min(currentIndex, images.length - 1);
      setCurrentId(images[Math.max(0, clampedIdx)].id);
      zoomScale.set(1);
      panX.set(0);
      panY.set(0);
      trackX.set(0);
    }
  }, [images, currentId, currentIndex, panX, panY, trackX, zoomScale]);

  // Preload strictly only previous and next adjacent images
  useEffect(() => {
    const urls = [prevItem?.previewUrl, nextItem?.previewUrl].filter(
      (u): u is string => Boolean(u)
    );
    const preloaders = urls.map((url) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      return img;
    });
    return () => {
      preloaders.forEach((img) => {
        img.src = '';
      });
    };
  }, [prevItem?.previewUrl, nextItem?.previewUrl]);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMessage(message);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (heroOpenSafetyTimerRef.current !== null) {
        window.clearTimeout(heroOpenSafetyTimerRef.current);
      }
      if (closeSafetyTimerRef.current !== null) {
        window.clearTimeout(closeSafetyTimerRef.current);
      }
      if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (appliedCropUrlRef.current) {
        URL.revokeObjectURL(appliedCropUrlRef.current);
        appliedCropUrlRef.current = null;
      }
      heroAnimRef.current?.stop();
      trackAnimRef.current?.stop();
      stopZoomAnimations();
    };
  }, [stopZoomAnimations]);

  // Android back button (popstate) and Escape handling (runs strictly once per viewer mount)
  useEffect(() => {
    const pushViewerHistory = () => {
      try {
        window.history.pushState({ galleryxImageViewer: true }, '');
        pushedHistoryRef.current = true;
      } catch {
        pushedHistoryRef.current = false;
      }
    };

    pushViewerHistory();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (showDiscardConfirmRef.current) {
          setShowDiscardConfirm(false);
        } else if (capsuleModeRef.current !== 'viewer') {
          if (capsuleModeRef.current === 'editor') {
            requestExitEditorRef.current();
          } else {
            cancelActiveToolRef.current();
          }
        } else if (modalModeRef.current) {
          setModalMode(null);
        } else if (isMenuOpenRef.current) {
          setIsMenuOpen(false);
        } else {
          triggerCloseRef.current();
        }
      }
    };

    const handlePopState = () => {
      pushedHistoryRef.current = false;
      if (showDiscardConfirmRef.current) {
        setShowDiscardConfirm(false);
        pushViewerHistory();
      } else if (capsuleModeRef.current !== 'viewer') {
        if (capsuleModeRef.current === 'editor') {
          requestExitEditorRef.current();
        } else {
          cancelActiveToolRef.current();
        }
        pushViewerHistory();
      } else if (modalModeRef.current) {
        setModalMode(null);
        pushViewerHistory();
      } else if (isMenuOpenRef.current) {
        setIsMenuOpen(false);
        pushViewerHistory();
      } else {
        triggerCloseRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        try {
          if (window.history.state?.galleryxImageViewer) {
            window.history.back();
          }
        } catch {
          // Ignore history cleanup errors
        }
      }
    };
  }, []);

  // Sync React cursor state only when crossing the zoom threshold (zero per-frame overhead)
  useEffect(() => {
    const unsubscribe = zoomScale.on('change', (latest) => {
      const next = latest > 1.05;
      setIsZoomed((prev) => (prev === next ? prev : next));
    });
    return unsubscribe;
  }, [zoomScale]);

  const getPanBounds = useCallback(
    (
      targetScale: number,
      item: ImportedMediaItem | undefined = currentItem
    ): { maxX: number; maxY: number } => {
      if (targetScale <= 1.01) return { maxX: 0, maxY: 0 };
      const ar = getItemAspectRatio(item);
      const { fittedW, fittedH } = getFittedImageSize(
        stageSize.width,
        stageSize.height,
        ar
      );
      return {
        maxX: Math.max(0, (fittedW * targetScale - stageSize.width) / 2),
        maxY: Math.max(0, (fittedH * targetScale - stageSize.height) / 2),
      };
    },
    [currentItem, getItemAspectRatio, stageSize.height, stageSize.width]
  );

  const clampPan = useCallback(
    (
      nextX: number,
      nextY: number,
      targetScale: number,
      item: ImportedMediaItem | undefined = currentItem
    ) => {
      if (targetScale <= 1.01) return { x: 0, y: 0 };
      const { maxX, maxY } = getPanBounds(targetScale, item);
      return {
        x: Math.max(-maxX, Math.min(maxX, nextX)),
        y: Math.max(-maxY, Math.min(maxY, nextY)),
      };
    },
    [currentItem, getPanBounds]
  );

  const rubberBandPan = useCallback(
    (
      nextX: number,
      nextY: number,
      targetScale: number,
      item: ImportedMediaItem | undefined = currentItem
    ) => {
      if (targetScale <= 1.01) return { x: 0, y: 0 };
      const { maxX, maxY } = getPanBounds(targetScale, item);
      return {
        x: rubberBandAxis(nextX, maxX),
        y: rubberBandAxis(nextY, maxY),
      };
    },
    [currentItem, getPanBounds]
  );

  const animateZoomTo = useCallback(
    (targetScale: number, targetX: number, targetY: number) => {
      ensureHeroClearedForZoom();
      stopZoomAnimations();
      const clampedScale =
        targetScale <= 1.04
          ? 1
          : Math.min(MAX_SCALE, Math.max(1, targetScale));
      const clamped =
        clampedScale === 1
          ? { x: 0, y: 0 }
          : clampPan(targetX, targetY, clampedScale);
      const springConfig = prefersReducedMotion
        ? { duration: 0.05 }
        : { type: 'spring' as const, stiffness: 340, damping: 32, mass: 0.85 };

      zoomAnimRef.current = [
        animate(zoomScale, clampedScale, springConfig),
        animate(panX, clamped.x, springConfig),
        animate(panY, clamped.y, springConfig),
      ];
    },
    [
      clampPan,
      ensureHeroClearedForZoom,
      panX,
      panY,
      prefersReducedMotion,
      stopZoomAnimations,
      zoomScale,
    ]
  );

  // Reset zoom/pan cleanly when entering split-screen See Details mode
  useEffect(() => {
    if (!isDetailsOpen) return;
    ensureHeroClearedForZoom();
    stopZoomAnimations();
    zoomScale.set(1);
    panX.set(0);
    panY.set(0);
    trackX.set(0);
    detailsSheetY.set(0);
    setIsMenuOpen(false);
    setIsPanningDrag(false);
  }, [
    detailsSheetY,
    ensureHeroClearedForZoom,
    isDetailsOpen,
    panX,
    panY,
    stopZoomAnimations,
    trackX,
    zoomScale,
  ]);

  // Trackpad pinch (ctrlKey + wheel), scroll-wheel zoom, and native multi-touch pinch guard
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (modalModeRef.current || isClosingRef.current) return;
      if (!e.ctrlKey && zoomScale.get() <= 1.02 && Math.abs(e.deltaY) < 4) {
        return;
      }

      if (e.ctrlKey) {
        e.preventDefault();
        ensureHeroClearedForZoom();
        stopZoomAnimations();
        const prevScale = zoomScale.get();
        const factor = Math.exp(-e.deltaY * 0.01);
        const nextScale = Math.max(1, Math.min(MAX_SCALE, prevScale * factor));

        if (nextScale <= 1.01) {
          zoomScale.set(1);
          panX.set(0);
          panY.set(0);
          return;
        }

        const rect = el.getBoundingClientRect();
        const relX = e.clientX - (rect.left + rect.width / 2);
        const relY = e.clientY - (rect.top + rect.height / 2);
        const ratio = nextScale / Math.max(0.1, prevScale);
        const rawX = relX - (relX - panX.get()) * ratio;
        const rawY = relY - (relY - panY.get()) * ratio;
        const clamped = clampPan(rawX, rawY, nextScale);

        zoomScale.set(nextScale);
        panX.set(clamped.x);
        panY.set(clamped.y);
      } else if (zoomScale.get() > 1.02) {
        e.preventDefault();
        ensureHeroClearedForZoom();
        stopZoomAnimations();
        const clamped = clampPan(
          panX.get() - e.deltaX,
          panY.get() - e.deltaY,
          zoomScale.get()
        );
        panX.set(clamped.x);
        panY.set(clamped.y);
      }
    };

    const handleNativeTouchMove = (e: TouchEvent) => {
      if (
        e.touches.length >= 2 ||
        gestureModeRef.current === 'pinch' ||
        gestureModeRef.current === 'pan'
      ) {
        e.preventDefault();
      }
    };

    const preventSafariGesture = (e: Event) => {
      e.preventDefault();
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('touchmove', handleNativeTouchMove, { passive: false });
    el.addEventListener('gesturestart', preventSafariGesture, {
      passive: false,
    });
    el.addEventListener('gesturechange', preventSafariGesture, {
      passive: false,
    });
    el.addEventListener('gestureend', preventSafariGesture, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('touchmove', handleNativeTouchMove);
      el.removeEventListener('gesturestart', preventSafariGesture);
      el.removeEventListener('gesturechange', preventSafariGesture);
      el.removeEventListener('gestureend', preventSafariGesture);
    };
  }, [
    clampPan,
    ensureHeroClearedForZoom,
    panX,
    panY,
    stopZoomAnimations,
    zoomScale,
  ]);

  const handleStageTap = useCallback(
    (clientX: number, clientY: number) => {
      if (isClosingRef.current) return;
      if (isMenuOpen) {
        setIsMenuOpen(false);
        return;
      }

      const now = Date.now();
      const elapsed = now - lastTapTimeRef.current;
      const tapDistance = Math.hypot(
        clientX - lastTapPointRef.current.x,
        clientY - lastTapPointRef.current.y
      );

      if (elapsed <= DOUBLE_TAP_DELAY_MS && tapDistance < 44) {
        if (tapTimerRef.current !== null) {
          window.clearTimeout(tapTimerRef.current);
          tapTimerRef.current = null;
        }
        lastTapTimeRef.current = 0;

        if (zoomScale.get() > 1.05) {
          animateZoomTo(1, 0, 0);
        } else {
          const rect = stageRef.current?.getBoundingClientRect();
          if (rect) {
            const relX = clientX - (rect.left + rect.width / 2);
            const relY = clientY - (rect.top + rect.height / 2);
            animateZoomTo(
              DOUBLE_TAP_SCALE,
              -relX * (DOUBLE_TAP_SCALE - 1),
              -relY * (DOUBLE_TAP_SCALE - 1)
            );
          } else {
            animateZoomTo(DOUBLE_TAP_SCALE, 0, 0);
          }
        }
      } else {
        lastTapTimeRef.current = now;
        lastTapPointRef.current = { x: clientX, y: clientY };
        if (tapTimerRef.current !== null) {
          window.clearTimeout(tapTimerRef.current);
        }
        tapTimerRef.current = window.setTimeout(() => {
          setControlsVisible((prev) => !prev);
          tapTimerRef.current = null;
        }, DOUBLE_TAP_DELAY_MS + 10);
      }
    },
    [animateZoomTo, isMenuOpen, zoomScale]
  );

  const recordVelocitySample = (x: number, y: number) => {
    const now = performance.now();
    const samples = velocitySamplesRef.current;
    samples.push({ x, y, t: now });
    while (samples.length > 0 && now - samples[0].t > 90) {
      samples.shift();
    }
  };

  const getGestureVelocity = (): { vx: number; vy: number } => {
    const samples = velocitySamplesRef.current;
    if (samples.length < 2) return { vx: 0, vy: 0 };
    const first = samples[0];
    const last = samples[samples.length - 1];
    const dt = last.t - first.t;
    if (dt <= 0) return { vx: 0, vy: 0 };
    return {
      vx: (last.x - first.x) / dt,
      vy: (last.y - first.y) / dt,
    };
  };

  const initPinchState = useCallback(
    (touches: React.TouchList) => {
      ensureHeroClearedForZoom();
      trackAnimRef.current?.stop();
      if (Math.abs(trackX.get()) > 0.1) {
        trackAnimRef.current = animate(trackX, 0, {
          type: 'spring',
          stiffness: 420,
          damping: 36,
        });
      }

      const stageRect = stageRef.current?.getBoundingClientRect();
      const midClientX = (touches[0].clientX + touches[1].clientX) / 2;
      const midClientY = (touches[0].clientY + touches[1].clientY) / 2;
      const midX = stageRect
        ? midClientX - (stageRect.left + stageRect.width / 2)
        : 0;
      const midY = stageRect
        ? midClientY - (stageRect.top + stageRect.height / 2)
        : 0;

      pinchStateRef.current = {
        startDist: Math.max(10, getTouchDistance(touches)),
        startScale: zoomScale.get(),
        startMidX: midX,
        startMidY: midY,
        lastMidX: midX,
        lastMidY: midY,
        startPanX: panX.get(),
        startPanY: panY.get(),
      };
    },
    [ensureHeroClearedForZoom, panX, panY, trackX, zoomScale]
  );

  const finishHorizontalSwipe = useCallback(() => {
    const slideStep = stageSize.width + SLIDE_GAP;
    const currentOffset = trackX.get();
    const { vx } = getGestureVelocity();

    let delta: -1 | 0 | 1 = 0;
    if (
      currentIndex < images.length - 1 &&
      (currentOffset < -stageSize.width * 0.22 || vx < -0.32)
    ) {
      delta = 1;
    } else if (
      currentIndex > 0 &&
      (currentOffset > stageSize.width * 0.22 || vx > 0.32)
    ) {
      delta = -1;
    }

    const targetTrackX = -delta * slideStep;
    trackAnimRef.current?.stop();

    if (prefersReducedMotion) {
      if (delta !== 0) {
        pendingTrackResetRef.current = true;
        zoomScale.set(1);
        panX.set(0);
        panY.set(0);
        setCurrentId(images[currentIndex + delta].id);
      } else {
        trackX.set(0);
      }
      return;
    }

    trackAnimRef.current = animate(trackX, targetTrackX, {
      type: 'spring',
      stiffness: 360,
      damping: 35,
      mass: 0.85,
      velocity: vx * 1000,
      onComplete: () => {
        trackAnimRef.current = null;
        if (delta !== 0) {
          pendingTrackResetRef.current = true;
          stopZoomAnimations();
          zoomScale.set(1);
          panX.set(0);
          panY.set(0);
          setCurrentId(images[currentIndex + delta].id);
        }
      },
    });
  }, [
    currentIndex,
    images,
    panX,
    panY,
    prefersReducedMotion,
    stageSize.width,
    stopZoomAnimations,
    trackX,
    zoomScale,
  ]);

  const finishZoomedPan = useCallback(() => {
    const scale = zoomScale.get();
    if (scale <= 1.05) {
      animateZoomTo(1, 0, 0);
      return;
    }

    const curX = panX.get();
    const curY = panY.get();
    const { maxX, maxY } = getPanBounds(scale);
    const { vx, vy } = getGestureVelocity();
    const speed = Math.hypot(vx, vy);

    const isOutOfBounds =
      Math.abs(curX) > maxX + 0.5 || Math.abs(curY) > maxY + 0.5;
    if (speed < 0.12 && !isOutOfBounds) return;

    const projectedX = curX + (maxX > 0 ? vx * 200 : 0);
    const projectedY = curY + (maxY > 0 ? vy * 200 : 0);
    const target = clampPan(projectedX, projectedY, scale);

    stopZoomAnimations();
    if (prefersReducedMotion) {
      panX.set(target.x);
      panY.set(target.y);
      return;
    }

    zoomAnimRef.current = [
      animate(panX, target.x, {
        type: 'spring',
        stiffness: 240,
        damping: 30,
        mass: 0.85,
        velocity: maxX > 0 ? vx * 1000 : 0,
      }),
      animate(panY, target.y, {
        type: 'spring',
        stiffness: 240,
        damping: 30,
        mass: 0.85,
        velocity: maxY > 0 ? vy * 1000 : 0,
      }),
    ];
  }, [
    animateZoomTo,
    clampPan,
    getPanBounds,
    panX,
    panY,
    prefersReducedMotion,
    stopZoomAnimations,
    zoomScale,
  ]);

  // Touch Handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    lastTouchTimeRef.current = Date.now();
    if (modalMode || isClosingRef.current) return;
    trackAnimRef.current?.stop();
    stopZoomAnimations();

    if (e.touches.length >= 2) {
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      gestureModeRef.current = 'pinch';
      movedDuringGestureRef.current = true;
      setIsPanningDrag(false);
      initPinchState(e.touches);
      return;
    }

    if (e.touches.length === 1) {
      movedDuringGestureRef.current = false;
      const tx = e.touches[0].clientX;
      const ty = e.touches[0].clientY;
      startPointRef.current = { x: tx, y: ty };
      const curScale = zoomScale.get();
      if (curScale > 1.05) {
        ensureHeroClearedForZoom();
        const { maxX, maxY } = getPanBounds(curScale);
        startPanRef.current = {
          x: invertRubberBandAxis(panX.get(), maxX),
          y: invertRubberBandAxis(panY.get(), maxY),
        };
        gestureModeRef.current = 'pan';
        setIsPanningDrag(true);
      } else {
        startPanRef.current = { x: panX.get(), y: panY.get() };
        gestureModeRef.current = 'swipe';
        setIsPanningDrag(false);
      }
      startTrackXRef.current = trackX.get();
      velocitySamplesRef.current = [{ x: tx, y: ty, t: performance.now() }];
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    lastTouchTimeRef.current = Date.now();
    if (modalMode || isClosingRef.current) return;

    if (e.touches.length >= 2) {
      if (gestureModeRef.current !== 'pinch') {
        gestureModeRef.current = 'pinch';
        movedDuringGestureRef.current = true;
        setIsPanningDrag(false);
        initPinchState(e.touches);
        return;
      }

      const stageRect = stageRef.current?.getBoundingClientRect();
      const dist = getTouchDistance(e.touches);
      const pinch = pinchStateRef.current;

      if (pinch.startDist > 0) {
        const rawScale = pinch.startScale * (dist / pinch.startDist);
        let nextScale = rawScale;
        if (rawScale < 1) {
          nextScale = Math.max(
            MIN_PINCH_SCALE,
            1 - (1 - rawScale) * 0.45
          );
        } else if (rawScale > MAX_SCALE) {
          nextScale = Math.min(
            MAX_SCALE + 0.9,
            MAX_SCALE + (rawScale - MAX_SCALE) * 0.25
          );
        }

        const midClientX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midClientY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        const midX = stageRect
          ? midClientX - (stageRect.left + stageRect.width / 2)
          : pinch.startMidX;
        const midY = stageRect
          ? midClientY - (stageRect.top + stageRect.height / 2)
          : pinch.startMidY;

        pinch.lastMidX = midX;
        pinch.lastMidY = midY;

        zoomScale.set(nextScale);
        if (nextScale <= 1.02) {
          panX.set(0);
          panY.set(0);
        } else {
          const ratio = nextScale / Math.max(0.1, pinch.startScale);
          const rawPanX = midX - (pinch.startMidX - pinch.startPanX) * ratio;
          const rawPanY = midY - (pinch.startMidY - pinch.startPanY) * ratio;
          const banded = rubberBandPan(rawPanX, rawPanY, nextScale);
          panX.set(banded.x);
          panY.set(banded.y);
        }
      }
      return;
    }

    if (e.touches.length === 1) {
      const tx = e.touches[0].clientX;
      const ty = e.touches[0].clientY;
      const dx = tx - startPointRef.current.x;
      const dy = ty - startPointRef.current.y;

      if (Math.hypot(dx, dy) > 8) {
        movedDuringGestureRef.current = true;
      }

      if (gestureModeRef.current === 'pan' && zoomScale.get() > 1.05) {
        recordVelocitySample(tx, ty);
        const banded = rubberBandPan(
          startPanRef.current.x + dx,
          startPanRef.current.y + dy,
          zoomScale.get()
        );
        panX.set(banded.x);
        panY.set(banded.y);
      } else if (gestureModeRef.current === 'swipe') {
        recordVelocitySample(tx, ty);
        const atStart = currentIndex === 0 && dx > 0;
        const atEnd = currentIndex === images.length - 1 && dx < 0;
        const effectiveDx =
          images.length <= 1 || atStart || atEnd ? dx * 0.28 : dx;
        trackX.set(startTrackXRef.current + effectiveDx);
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    lastTouchTimeRef.current = Date.now();
    if (modalMode || isClosingRef.current) return;

    if (e.touches.length >= 2) {
      initPinchState(e.touches);
      return;
    }

    if (e.touches.length === 1) {
      const curScale = zoomScale.get();
      if (curScale > 1.05) {
        const effectiveScale = Math.min(MAX_SCALE, curScale);
        if (curScale > MAX_SCALE) {
          zoomScale.set(MAX_SCALE);
        }
        const { maxX, maxY } = getPanBounds(effectiveScale);
        gestureModeRef.current = 'pan';
        setIsPanningDrag(true);
        startPointRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
        };
        startPanRef.current = {
          x: invertRubberBandAxis(panX.get(), maxX),
          y: invertRubberBandAxis(panY.get(), maxY),
        };
        velocitySamplesRef.current = [
          {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
            t: performance.now(),
          },
        ];
      } else {
        gestureModeRef.current = 'none';
        setIsPanningDrag(false);
      }
      return;
    }

    // All fingers lifted (e.touches.length === 0)
    setIsPanningDrag(false);
    const curScale = zoomScale.get();

    if (gestureModeRef.current === 'pinch') {
      if (curScale <= 1.05) {
        animateZoomTo(1, 0, 0);
      } else if (curScale > MAX_SCALE) {
        const pinch = pinchStateRef.current;
        const ratio = MAX_SCALE / curScale;
        const targetX =
          pinch.lastMidX - (pinch.lastMidX - panX.get()) * ratio;
        const targetY =
          pinch.lastMidY - (pinch.lastMidY - panY.get()) * ratio;
        animateZoomTo(MAX_SCALE, targetX, targetY);
      } else {
        const clamped = clampPan(panX.get(), panY.get(), curScale);
        if (
          Math.abs(clamped.x - panX.get()) > 0.5 ||
          Math.abs(clamped.y - panY.get()) > 0.5
        ) {
          animateZoomTo(curScale, clamped.x, clamped.y);
        }
      }
    } else if (gestureModeRef.current === 'pan') {
      finishZoomedPan();
    } else if (
      gestureModeRef.current === 'swipe' &&
      (movedDuringGestureRef.current || trackX.get() !== 0)
    ) {
      finishHorizontalSwipe();
    }

    if (
      !movedDuringGestureRef.current &&
      e.changedTouches.length === 1 &&
      gestureModeRef.current !== 'pinch'
    ) {
      handleStageTap(
        e.changedTouches[0].clientX,
        e.changedTouches[0].clientY
      );
    }

    gestureModeRef.current = 'none';
    if (zoomScale.get() <= 1.05 && zoomScale.get() !== 1) {
      animateZoomTo(1, 0, 0);
    }
  };

  // Mouse handlers for desktop/preview drag-swipe, zoomed pan, and tap/double-tap
  // Guarded against mobile synthetic mouse events fired after touch interaction
  const handleMouseDown = (e: React.MouseEvent) => {
    if (Date.now() - lastTouchTimeRef.current < 700) return;
    if (e.button !== 0 || modalMode || isClosingRef.current) return;
    mouseDownRef.current = true;
    movedDuringGestureRef.current = false;
    trackAnimRef.current?.stop();
    stopZoomAnimations();

    startPointRef.current = { x: e.clientX, y: e.clientY };
    const curScale = zoomScale.get();
    if (curScale > 1.05) {
      ensureHeroClearedForZoom();
      const { maxX, maxY } = getPanBounds(curScale);
      startPanRef.current = {
        x: invertRubberBandAxis(panX.get(), maxX),
        y: invertRubberBandAxis(panY.get(), maxY),
      };
      gestureModeRef.current = 'pan';
      setIsPanningDrag(true);
    } else {
      startPanRef.current = { x: panX.get(), y: panY.get() };
      gestureModeRef.current = 'swipe';
      setIsPanningDrag(false);
    }
    startTrackXRef.current = trackX.get();
    velocitySamplesRef.current = [
      { x: e.clientX, y: e.clientY, t: performance.now() },
    ];
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (Date.now() - lastTouchTimeRef.current < 700) return;
    if (!mouseDownRef.current || modalMode || isClosingRef.current) return;
    const dx = e.clientX - startPointRef.current.x;
    const dy = e.clientY - startPointRef.current.y;

    if (Math.hypot(dx, dy) > 6) {
      movedDuringGestureRef.current = true;
    }

    if (gestureModeRef.current === 'pan' && zoomScale.get() > 1.05) {
      recordVelocitySample(e.clientX, e.clientY);
      const banded = rubberBandPan(
        startPanRef.current.x + dx,
        startPanRef.current.y + dy,
        zoomScale.get()
      );
      panX.set(banded.x);
      panY.set(banded.y);
    } else if (gestureModeRef.current === 'swipe') {
      recordVelocitySample(e.clientX, e.clientY);
      const atStart = currentIndex === 0 && dx > 0;
      const atEnd = currentIndex === images.length - 1 && dx < 0;
      const effectiveDx =
        images.length <= 1 || atStart || atEnd ? dx * 0.28 : dx;
      trackX.set(startTrackXRef.current + effectiveDx);
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (Date.now() - lastTouchTimeRef.current < 700) return;
    if (!mouseDownRef.current) return;
    mouseDownRef.current = false;
    setIsPanningDrag(false);

    if (
      gestureModeRef.current === 'swipe' &&
      (movedDuringGestureRef.current || trackX.get() !== 0)
    ) {
      finishHorizontalSwipe();
    } else if (gestureModeRef.current === 'pan') {
      finishZoomedPan();
    }

    if (!movedDuringGestureRef.current) {
      handleStageTap(e.clientX, e.clientY);
    }
    gestureModeRef.current = 'none';
  };

  const handleShare = async () => {
    if (!currentItem) return;
    const result = await shareMediaItem(currentItem);
    if (result.message) {
      showToast(result.message);
    }
  };

  const cloneEditorState = (state: PhotoEditorState): PhotoEditorState => ({
    ...state,
    cropBox: { ...state.cropBox },
    adjustments: { ...state.adjustments },
    markupStrokes: [...state.markupStrokes],
  });

  const areEditorStatesEqual = (
    a: PhotoEditorState,
    b: PhotoEditorState
  ): boolean => JSON.stringify(a) === JSON.stringify(b);

  const setCroppedPreviewSafely = useCallback(
    (next: { url: string; width: number; height: number } | null) => {
      if (
        appliedCropUrlRef.current &&
        appliedCropUrlRef.current !== next?.url
      ) {
        URL.revokeObjectURL(appliedCropUrlRef.current);
      }
      appliedCropUrlRef.current = next?.url || null;
      setAppliedCropPreview(next);
    },
    []
  );

  const syncCropPreviewForState = useCallback(
    async (state: PhotoEditorState, sourceUrl?: string) => {
      const targetUrl = sourceUrl || currentItem?.previewUrl;
      const needsRender =
        Boolean(targetUrl) &&
        (isCropBoxModified(state.cropBox) || state.rotationDeg % 360 !== 0);

      cropRenderSeqRef.current += 1;
      const seq = cropRenderSeqRef.current;

      if (!needsRender || !targetUrl) {
        setCroppedPreviewSafely(null);
        return;
      }

      try {
        const rendered = await renderCroppedImagePreview(
          targetUrl,
          state.rotationDeg,
          state.cropBox
        );
        if (seq !== cropRenderSeqRef.current) {
          URL.revokeObjectURL(rendered.url);
          return;
        }
        setCroppedPreviewSafely({
          url: rendered.url,
          width: rendered.outputWidth,
          height: rendered.outputHeight,
        });
      } catch {
        // Keep previous preview if transient load fails
      }
    },
    [currentItem?.previewUrl, setCroppedPreviewSafely]
  );

  const commitEditorHistorySnapshot = useCallback(
    (previousSnap: PhotoEditorState, nextState: PhotoEditorState) => {
      if (!areEditorStatesEqual(previousSnap, nextState)) {
        setEditorPast((past) => [...past.slice(-24), cloneEditorState(previousSnap)]);
        setEditorFuture([]);
      }
    },
    []
  );

  const handleEnterEditor = useCallback(() => {
    setIsMenuOpen(false);
    setControlsVisible(true);
    const fresh = createDefaultEditorState();
    setDraftEditState(fresh);
    toolSnapshotRef.current = cloneEditorState(fresh);
    setEditorPast([]);
    setEditorFuture([]);
    setMarkupRedoStack([]);
    setCroppedPreviewSafely(null);
    setIsComparing(false);
    setIsRatioOpen(false);
    setIsEraserActive(false);
    setShowDiscardConfirm(false);
    setCapsuleMode('editor');
  }, [setCroppedPreviewSafely]);

  const handleSelectEditorTool = useCallback(
    (tool: EditorToolId) => {
      setIsComparing(false);
      setIsRatioOpen(false);
      setIsEraserActive(false);
      const prevMode = capsuleModeRef.current;
      commitEditorHistorySnapshot(toolSnapshotRef.current, draftEditState);
      toolSnapshotRef.current = cloneEditorState(draftEditState);
      if (prevMode === 'crop' && tool !== 'crop') {
        void syncCropPreviewForState(draftEditState);
      }
      setCapsuleMode(tool);
    },
    [commitEditorHistorySnapshot, draftEditState, syncCropPreviewForState]
  );

  const handleApplyCurrentTool = useCallback(() => {
    setIsComparing(false);
    setIsRatioOpen(false);
    setIsEraserActive(false);
    const activeMode = capsuleModeRef.current;
    commitEditorHistorySnapshot(toolSnapshotRef.current, draftEditState);
    toolSnapshotRef.current = cloneEditorState(draftEditState);
    if (activeMode === 'crop') {
      void syncCropPreviewForState(draftEditState);
    }
    setCapsuleMode('editor');
  }, [commitEditorHistorySnapshot, draftEditState, syncCropPreviewForState]);

  const handleCancelCurrentTool = useCallback(() => {
    setIsComparing(false);
    setIsRatioOpen(false);
    setIsEraserActive(false);
    if (capsuleMode === 'markup') {
      commitEditorHistorySnapshot(toolSnapshotRef.current, draftEditState);
      toolSnapshotRef.current = cloneEditorState(draftEditState);
      setCapsuleMode('editor');
      return;
    }
    const snap = cloneEditorState(toolSnapshotRef.current);
    setDraftEditState(snap);
    if (capsuleMode === 'crop') {
      void syncCropPreviewForState(snap);
    }
    setCapsuleMode('editor');
  }, [capsuleMode, commitEditorHistorySnapshot, draftEditState, syncCropPreviewForState]);

  const handleUndoEditor = useCallback(() => {
    if (editorPast.length === 0) return;
    const prevSnap = cloneEditorState(editorPast[editorPast.length - 1]);
    setEditorPast((past) => past.slice(0, -1));
    setEditorFuture((future) => [cloneEditorState(draftEditState), ...future]);
    toolSnapshotRef.current = cloneEditorState(prevSnap);
    setDraftEditState(prevSnap);
    void syncCropPreviewForState(prevSnap);
  }, [draftEditState, editorPast, syncCropPreviewForState]);

  const handleRedoEditor = useCallback(() => {
    if (editorFuture.length === 0) return;
    const nextSnap = cloneEditorState(editorFuture[0]);
    setEditorFuture((future) => future.slice(1));
    setEditorPast((past) => [...past.slice(-24), cloneEditorState(draftEditState)]);
    toolSnapshotRef.current = cloneEditorState(nextSnap);
    setDraftEditState(nextSnap);
    void syncCropPreviewForState(nextSnap);
  }, [draftEditState, editorFuture, syncCropPreviewForState]);

  const cancelActiveToolRef = useRef(handleCancelCurrentTool);
  cancelActiveToolRef.current = handleCancelCurrentTool;

  const handleRequestExitEditor = useCallback(() => {
    setIsComparing(false);
    if (hasEditorChanges(draftEditState)) {
      setShowDiscardConfirm(true);
    } else {
      setCroppedPreviewSafely(null);
      setCapsuleMode('viewer');
    }
  }, [draftEditState, setCroppedPreviewSafely]);

  const requestExitEditorRef = useRef(handleRequestExitEditor);
  requestExitEditorRef.current = handleRequestExitEditor;

  const handleConfirmDiscardEditor = useCallback(() => {
    setShowDiscardConfirm(false);
    setIsComparing(false);
    setIsRatioOpen(false);
    setIsEraserActive(false);
    setMarkupRedoStack([]);
    setEditorPast([]);
    setEditorFuture([]);
    setCroppedPreviewSafely(null);
    setDraftEditState(createDefaultEditorState());
    setCapsuleMode('viewer');
  }, [setCroppedPreviewSafely]);

  const handleSaveEditorChanges = useCallback(async () => {
    if (!currentItem?.previewUrl || isSavingEdit) return;
    setIsSavingEdit(true);
    try {
      const edited = await exportEditedPhotoBlob(
        currentItem.previewUrl,
        currentItem.mimeType,
        draftEditState
      );
      registerTransientMediaBlob(currentItem.id, edited.blob);
      setDimensionsMap((prev) => ({
        ...prev,
        [currentItem.id]: { width: edited.width, height: edited.height },
      }));
      onUpdateImage(currentItem.id, {
        previewUrl: edited.url,
        sizeBytes: edited.sizeBytes,
        sizeLabel: formatFileSize(edited.sizeBytes),
        width: edited.width,
        height: edited.height,
      });
      zoomScale.set(1);
      panX.set(0);
      panY.set(0);
      setShowDiscardConfirm(false);
      setIsComparing(false);
      setIsRatioOpen(false);
      setIsEraserActive(false);
      setMarkupRedoStack([]);
      setEditorPast([]);
      setEditorFuture([]);
      setCroppedPreviewSafely(null);
      setDraftEditState(createDefaultEditorState());
      setCapsuleMode('viewer');
      showToast('Saved edited image');
    } catch {
      showToast('Could not save edits');
    } finally {
      setIsSavingEdit(false);
    }
  }, [
    currentItem,
    draftEditState,
    isSavingEdit,
    onUpdateImage,
    panX,
    panY,
    setCroppedPreviewSafely,
    showToast,
    zoomScale,
  ]);

  if (!currentItem) return null;

  const isEditing = capsuleMode !== 'viewer';
  const isFavourite = wishlistIds
    ? wishlistIds.has(currentItem.id) || Boolean(currentItem.isFavourite)
    : Boolean(currentItem.isFavourite);
  const importDateLabel = formatImportDateHeading(currentItem.importedAt);
  const slideStep = stageSize.width + SLIDE_GAP;

  const handleToggleWishlistAction = () => {
    setIsMenuOpen(false);
    const nextFav = !isFavourite;
    if (onToggleWishlist) {
      onToggleWishlist(currentItem);
    } else {
      onUpdateImage(currentItem.id, { isFavourite: nextFav });
    }
    showToast(nextFav ? 'Saved to Wishlist' : 'Removed from Wishlist');
  };

  const capsuleActions = getCapsuleActionsForMode(capsuleMode, {
    isFavourite,
    onEdit: handleEnterEditor,
    onShare: () => {
      setIsMenuOpen(false);
      void handleShare();
    },
    onToggleFavourite: handleToggleWishlistAction,
    onDelete: () => {
      setIsMenuOpen(false);
      setModalMode('delete');
    },

    hasEditorChanges: hasEditorChanges(draftEditState),
    isSavingEdit,
    onResetAllEdits: () => {
      setIsComparing(false);
      setMarkupRedoStack([]);
      const fresh = createDefaultEditorState();
      commitEditorHistorySnapshot(draftEditState, fresh);
      toolSnapshotRef.current = cloneEditorState(fresh);
      setCroppedPreviewSafely(null);
      setDraftEditState(fresh);
      showToast('Reset all edits');
    },
    onSaveEdits: handleSaveEditorChanges,
    onExitEditor: handleRequestExitEditor,

    isComparing,
    onCompareChange: setIsComparing,

    isRatioOpen,
    onApplyCrop: handleApplyCurrentTool,
    onRotateCrop: () =>
      setDraftEditState((prev) => {
        const b = prev.cropBox;
        const rotatedAspect =
          prev.cropAspect === '3:4'
            ? '4:3'
            : prev.cropAspect === '4:3'
              ? '3:4'
              : prev.cropAspect === '9:16'
                ? '16:9'
                : prev.cropAspect === '16:9'
                  ? '9:16'
                  : prev.cropAspect === 'original'
                    ? 'free'
                    : prev.cropAspect;
        return {
          ...prev,
          rotationDeg: (prev.rotationDeg + 90) % 360,
          cropAspect: rotatedAspect,
          cropBox: {
            x: Math.max(0, Math.min(1 - b.height, 1 - (b.y + b.height))),
            y: b.x,
            width: b.height,
            height: b.width,
          },
        };
      }),
    onToggleRatioPanel: () => setIsRatioOpen((prev) => !prev),
    onCancelCrop: handleCancelCurrentTool,

    isIntensityFocused: intensityFocusTick > 0,
    onApplyFilters: handleApplyCurrentTool,
    onFocusFilterIntensity: () => {
      setIntensityFocusTick((n) => n + 1);
      if (draftEditState.filterId === 'none') {
        showToast('Select a filter to adjust intensity');
      }
    },
    onCancelFilters: handleCancelCurrentTool,

    onApplyAdjust: handleApplyCurrentTool,
    onResetCurrentAdjustGroup: () => {
      setDraftEditState((prev) => ({
        ...prev,
        adjustments: {
          ...prev.adjustments,
          [selectedAdjustParam]: DEFAULT_ADJUST_VALUES[selectedAdjustParam],
        },
      }));
      showToast(`Reset ${selectedAdjustParam}`);
    },
    onCancelAdjust: handleCancelCurrentTool,

    canUndoMarkup: draftEditState.markupStrokes.length > 0,
    canRedoMarkup: markupRedoStack.length > 0,
    isEraserActive,
    onUndoMarkup: () => {
      setDraftEditState((prev) => {
        if (prev.markupStrokes.length === 0) return prev;
        const last = prev.markupStrokes[prev.markupStrokes.length - 1];
        setMarkupRedoStack((r) => [...r, last]);
        return {
          ...prev,
          markupStrokes: prev.markupStrokes.slice(0, -1),
        };
      });
    },
    onRedoMarkup: () => {
      setMarkupRedoStack((prevRedo) => {
        if (prevRedo.length === 0) return prevRedo;
        const restored = prevRedo[prevRedo.length - 1];
        setDraftEditState((prev) => ({
          ...prev,
          markupStrokes: [...prev.markupStrokes, restored],
        }));
        return prevRedo.slice(0, -1);
      });
    },
    onToggleEraser: () => setIsEraserActive((prev) => !prev),
    onDoneMarkup: handleApplyCurrentTool,
  });

  const menuOptions: {
    id: string;
    label: string;
    icon: React.FC<{ className?: string; strokeWidth?: number; fill?: string }>;
    onSelect: () => void;
  }[] = [
    {
      id: 'copy-album',
      label: 'Copy to album',
      icon: FolderPlus,
      onSelect: () => setModalMode('copy-album'),
    },
    {
      id: 'move-album',
      label: 'Move to album',
      icon: FolderInput,
      onSelect: () => setModalMode('move-album'),
    },
    {
      id: 'rename',
      label: 'Rename',
      icon: Pencil,
      onSelect: () => setModalMode('rename'),
    },
    {
      id: 'see-details',
      label: 'See details',
      icon: Info,
      onSelect: () => setModalMode('details'),
    },
    {
      id: 'convert-pdf',
      label: 'Convert to PDF',
      icon: FileText,
      onSelect: () => setModalMode('pdf'),
    },
    {
      id: 'set-wallpaper',
      label: 'Set as wallpaper',
      icon: Smartphone,
      onSelect: () => setModalMode('wallpaper'),
    },
    {
      id: 'move-vault',
      label: 'Move to Secure Vault',
      icon: Shield,
      onSelect: () => setModalMode('vault'),
    },
  ];

  const renderSlideMedia = (
    item: ImportedMediaItem,
    isCurrent: boolean
  ) => {
    const ar = getItemAspectRatio(item);
    const { fittedW, fittedH } = getFittedImageSize(
      stageSize.width,
      stageSize.height,
      ar
    );

    const resolvedPreviewUrl =
      item.previewUrl ||
      (item.id === initialImageId ? initialImageUri : undefined);

    const imageContent = resolvedPreviewUrl ? (
      <img
        src={resolvedPreviewUrl}
        alt={item.name}
        draggable={false}
        decoding="async"
        onLoad={(e) => {
          const imgEl = e.currentTarget;
          if (imgEl.naturalWidth && imgEl.naturalHeight) {
            setDimensionsMap((prev) => {
              const existing = prev[item.id];
              if (
                existing &&
                existing.width === imgEl.naturalWidth &&
                existing.height === imgEl.naturalHeight
              ) {
                return prev;
              }
              return {
                ...prev,
                [item.id]: {
                  width: imgEl.naturalWidth,
                  height: imgEl.naturalHeight,
                },
              };
            });
          }
        }}
        className="w-full h-full object-contain pointer-events-none select-none"
      />
    ) : (
      <div className="px-6 text-center text-[#A0A0A0] text-sm">
        Preview unavailable
      </div>
    );

    if (!isCurrent) {
      return (
        <div
          className="flex items-center justify-center"
          style={{ width: fittedW, height: fittedH }}
        >
          {imageContent}
        </div>
      );
    }

    return (
      <div
        className={
          isDetailsOpen
            ? 'w-full h-full flex items-center justify-center px-4 pt-12 pb-3 min-[420px]:pt-14 transition-[padding] duration-200'
            : 'w-full h-full flex items-center justify-center'
        }
      >
        <motion.div
          style={{
            x: heroX,
            y: heroY,
            scale: heroScale,
            opacity: heroOpacity,
            clipPath: heroClip,
            width: isDetailsOpen ? '100%' : fittedW,
            height: isDetailsOpen ? '100%' : fittedH,
          }}
          className="flex items-center justify-center will-change-transform"
        >
          <motion.div
            style={{
              x: panX,
              y: panY,
              scale: zoomScale,
              width: isDetailsOpen ? '100%' : fittedW,
              height: isDetailsOpen ? '100%' : fittedH,
            }}
            className="flex items-center justify-center will-change-transform"
          >
            {imageContent}
          </motion.div>
        </motion.div>
      </div>
    );
  };

  const resolvedDetailsDims = dimensionsMap[currentItem.id] || null;
  const detailsWidth = resolvedDetailsDims?.width || currentItem.width;
  const detailsHeight = resolvedDetailsDims?.height || currentItem.height;
  const detailsDimensionLabel =
    detailsWidth && detailsHeight
      ? `${detailsWidth} × ${detailsHeight} px`
      : 'Unavailable';
  const detailsMegapixelsLabel = formatMegapixels(detailsWidth, detailsHeight);
  const detailsFormatLabel = currentItem.extension
    ? currentItem.extension.toUpperCase()
    : currentItem.mimeType || 'Image';
  const detailsTimestamp =
    currentItem.capturedAt ?? currentItem.lastModified ?? currentItem.importedAt;
  const detailsAlbumName = currentItem.albumName || 'Recents';

  return (
    <div
      key="fullscreen-image-viewer"
      className="fixed inset-0 z-50 text-white flex flex-col select-none overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Image viewer: ${currentItem.name}`}
    >
      {/* Pure Black Backdrop (animates independently for smooth Hero transitions) */}
      <motion.div
        style={{ opacity: backdropOpacity }}
        className="absolute inset-0 bg-black pointer-events-none"
        aria-hidden="true"
      />

      {/* Full-Screen Fixed Image Carousel Stage (smoothly shrinks to top 40% during See Details) */}
      <motion.div
        ref={stageRef}
        initial={false}
        animate={{
          bottom: isDetailsOpen ? '60%' : '0%',
        }}
        transition={{
          duration: prefersReducedMotion ? 0.05 : 0.28,
          ease: [0.22, 1, 0.36, 1],
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => {
          setIsPanningDrag(false);
          const mode = gestureModeRef.current;
          gestureModeRef.current = 'none';
          if (mode === 'swipe' || trackX.get() !== 0) {
            finishHorizontalSwipe();
          } else if (zoomScale.get() <= 1.05) {
            animateZoomTo(1, 0, 0);
          } else if (zoomScale.get() > MAX_SCALE) {
            animateZoomTo(MAX_SCALE, panX.get(), panY.get());
          } else {
            finishZoomedPan();
          }
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          if (mouseDownRef.current) {
            mouseDownRef.current = false;
            setIsPanningDrag(false);
            if (gestureModeRef.current === 'swipe') {
              finishHorizontalSwipe();
            } else if (gestureModeRef.current === 'pan') {
              finishZoomedPan();
            }
            gestureModeRef.current = 'none';
          }
        }}
        className={`absolute top-0 left-0 right-0 overflow-hidden touch-none ${
          isDetailsOpen
            ? 'cursor-default'
            : isZoomed
              ? isPanningDrag
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : 'cursor-default'
        }`}
      >
        <motion.div
          style={{ x: trackX }}
          className="relative w-full h-full will-change-transform"
        >
          {prevItem && !isClosing && !isDetailsOpen && (
            <div
              key={`slide-prev-${prevItem.id}`}
              style={{
                left: -slideStep,
                width: stageSize.width,
              }}
              className="absolute top-0 bottom-0 flex items-center justify-center overflow-hidden"
            >
              {renderSlideMedia(prevItem, false)}
            </div>
          )}

          <div
            key={`slide-curr-${currentItem.id}`}
            style={{
              left: 0,
              width: stageSize.width,
            }}
            className="absolute top-0 bottom-0 flex items-center justify-center overflow-visible"
          >
            {renderSlideMedia(currentItem, true)}
          </div>

          {nextItem && !isClosing && !isDetailsOpen && (
            <div
              key={`slide-next-${nextItem.id}`}
              style={{
                left: slideStep,
                width: stageSize.width,
              }}
              className="absolute top-0 bottom-0 flex items-center justify-center overflow-hidden"
            >
              {renderSlideMedia(nextItem, false)}
            </div>
          )}
        </motion.div>
      </motion.div>

      {/* Top Minimal Navigation (Back Arrow + Vertical 3-Dot Menu, plus Import Date below) */}
      <AnimatePresence>
        {!isEditing && !isDetailsOpen && controlsVisible && !isClosing && (
          <motion.header
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.05 : 0.18 }}
            className="absolute top-0 inset-x-0 z-30 flex flex-col px-4 pt-3 min-[420px]:pt-[52px] pointer-events-none"
          >
            <div className="flex items-center justify-between w-full">
              <button
                type="button"
                onClick={triggerClose}
                aria-label="Back to gallery"
                className="pointer-events-auto w-10 h-10 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white hover:border-white/70 active:scale-[0.94] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <ArrowLeft
                  className="w-[18px] h-[18px]"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
              </button>

              <div className="flex items-center gap-2 pointer-events-auto">
                <WishlistButton
                  isWishlisted={isFavourite}
                  onToggle={handleToggleWishlistAction}
                  variant="toolbar"
                  ariaLabel={
                    isFavourite
                      ? `Remove ${currentItem.name} from wishlist`
                      : `Add ${currentItem.name} to wishlist`
                  }
                />

                <button
                  type="button"
                  onClick={() => void handleShare()}
                  aria-label="Share image"
                  className="pointer-events-auto w-10 h-10 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white hover:border-white/70 active:scale-[0.94] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  <Share2
                    className="w-[17px] h-[17px]"
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setIsMenuOpen((prev) => !prev)}
                  aria-label="Image options"
                  aria-expanded={isMenuOpen}
                  aria-haspopup="menu"
                  className="pointer-events-auto w-10 h-10 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white hover:border-white/70 active:scale-[0.94] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  <MoreVertical
                    className="w-[18px] h-[18px]"
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {/* Selected media import date positioned below top controls and above preview */}
            <div className="mt-2 flex justify-center">
              <time
                dateTime={new Date(currentItem.importedAt).toISOString()}
                className="px-2.5 py-0.5 rounded-full bg-black/80 text-[13px] font-semibold text-white tracking-[-0.01em]"
              >
                {importDateLabel}
              </time>
            </div>
          </motion.header>
        )}
      </AnimatePresence>

      {/* Minimal Back Control During See Details Split-Screen Mode */}
      <AnimatePresence>
        {!isEditing && isDetailsOpen && !isClosing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.05 : 0.16 }}
            className="absolute top-3 min-[420px]:top-[52px] left-4 z-30 pointer-events-none"
          >
            <button
              type="button"
              onClick={() => setModalMode(null)}
              aria-label="Close image details"
              className="pointer-events-auto w-9 h-9 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white hover:border-white/70 active:scale-[0.94] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <ArrowLeft
                className="w-[17px] h-[17px]"
                strokeWidth={1.9}
                aria-hidden="true"
              />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top-Right Dropdown Menu (7 exact options) */}
      <AnimatePresence>
        {!isEditing &&
          !isDetailsOpen &&
          isMenuOpen &&
          controlsVisible &&
          !isClosing && (
          <>
            <div
              className="absolute inset-0 z-[35]"
              onClick={() => setIsMenuOpen(false)}
              aria-hidden="true"
            />

            <motion.div
              role="menu"
              aria-label="Image actions"
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -4 }
              }
              animate={{ opacity: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -4 }
              }
              transition={{
                duration: prefersReducedMotion ? 0.06 : 0.15,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="absolute top-[58px] min-[420px]:top-[98px] right-4 z-40 w-[228px] max-h-[calc(100%-190px)] overflow-y-auto no-scrollbar rounded-2xl bg-[#0A0A0A] border border-[#555555] divide-y divide-white/10"
            >
              {menuOptions.map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      option.onSelect();
                    }}
                    className="w-full min-h-[42px] px-3.5 py-2 flex items-center justify-between gap-3 text-left text-white hover:bg-white/[0.08] active:bg-white active:text-black group transition-colors focus-visible:outline-none focus-visible:bg-white/[0.1]"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className="w-[15px] h-[15px] text-white group-active:text-black shrink-0"
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                      <span className="text-[13px] font-medium truncate">
                        {option.label}
                      </span>
                    </span>
                  </button>
                );
              })}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* In-Place Photo Editor Workspace (uses the exact same bottom FloatingActionCapsule) */}
      {capsuleMode !== 'viewer' && !isClosing && (
        <PhotoEditorWorkspace
          item={currentItem}
          capsuleMode={capsuleMode}
          draftState={draftEditState}
          appliedCropPreview={appliedCropPreview}
          canUndoEditor={editorPast.length > 0}
          canRedoEditor={editorFuture.length > 0}
          isComparing={isComparing}
          isRatioOpen={isRatioOpen}
          intensityFocusTick={intensityFocusTick}
          selectedAdjustParam={selectedAdjustParam}
          markupTool={markupTool}
          markupColor={markupColor}
          markupSize={markupSize}
          isEraserActive={isEraserActive}
          showDiscardConfirm={showDiscardConfirm}
          onSelectTool={handleSelectEditorTool}
          onUpdateDraft={setDraftEditState}
          onUndoEditor={handleUndoEditor}
          onRedoEditor={handleRedoEditor}
          onSelectAdjustParam={setSelectedAdjustParam}
          onSelectMarkupTool={(tool) => {
            setIsEraserActive(false);
            setMarkupTool(tool);
          }}
          onSelectMarkupColor={(color) => {
            setIsEraserActive(false);
            setMarkupColor(color);
          }}
          onSelectMarkupSize={setMarkupSize}
          onAddMarkupStroke={(stroke) => {
            setMarkupRedoStack([]);
            setDraftEditState((prev) => ({
              ...prev,
              markupStrokes: [...prev.markupStrokes, stroke],
            }));
          }}
          onRequestExit={handleRequestExitEditor}
          onConfirmDiscardExit={handleConfirmDiscardEditor}
          onCancelDiscardExit={() => setShowDiscardConfirm(false)}
        />
      )}

      {/* Transient Feedback Toast */}
      <AnimatePresence>
        {toastMessage && !isClosing && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.16 }}
            className="absolute bottom-[82px] min-[420px]:bottom-[96px] left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#111111] border border-[#555555] text-[12px] font-medium text-white whitespace-nowrap pointer-events-none"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ONE Shared Dynamic Floating Action Capsule across Viewer & All Editor Modes */}
      <FloatingActionCapsule
        mode={capsuleMode}
        actions={capsuleActions}
        visible={(isEditing || (controlsVisible && !isDetailsOpen)) && !isClosing}
        ariaLabel={isEditing ? `${capsuleMode} actions` : 'Image actions'}
      />

      {/* Native-Style Split-Screen See Details Bottom Sheet (60% height, attached to 40% image preview) */}
      <AnimatePresence>
        {isDetailsOpen && !isClosing && (
          <motion.section
            role="dialog"
            aria-modal="false"
            aria-label="Image details"
            initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
            transition={{
              duration: prefersReducedMotion ? 0.06 : 0.28,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{ y: detailsSheetY }}
            className="absolute inset-x-0 bottom-0 h-[60%] z-30 bg-black border-t border-[#444444]/85 rounded-t-[20px] flex flex-col overflow-hidden"
          >
            {/* Drag Handle & Compact Sheet Header */}
            <div
              onTouchStart={(e) => {
                if (e.touches.length === 1) {
                  detailsDragStartYRef.current = e.touches[0].clientY;
                }
              }}
              onTouchMove={(e) => {
                if (
                  detailsDragStartYRef.current !== null &&
                  e.touches.length === 1
                ) {
                  const dy = Math.max(
                    0,
                    e.touches[0].clientY - detailsDragStartYRef.current
                  );
                  detailsSheetY.set(dy);
                }
              }}
              onTouchEnd={() => {
                const dy = detailsSheetY.get();
                detailsDragStartYRef.current = null;
                if (dy > 64) {
                  setModalMode(null);
                } else {
                  animate(detailsSheetY, 0, {
                    duration: 0.18,
                    ease: [0.22, 1, 0.36, 1],
                  });
                }
              }}
              className="shrink-0 px-4 pt-2.5 pb-2.5 border-b border-white/10 select-none"
            >
              <div className="mx-auto mb-2.5 h-1 w-9 rounded-full bg-[#555555]" />
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-white">
                  Details
                </h2>
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  aria-label="Close details"
                  className="w-7 h-7 rounded-full border border-[#555555] flex items-center justify-center text-[#A0A0A0] hover:text-white hover:border-white/60 active:scale-[0.94] transition-all"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Scrollable 5-Section Metadata Body */}
            <div
              className="flex-1 min-h-0 overflow-y-auto no-scrollbar touch-pan-y overscroll-contain px-4 pt-3 space-y-3"
              style={{
                paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
                WebkitOverflowScrolling: 'touch',
              }}
            >
              {/* Section 1 — Date and filename */}
              <section className="rounded-2xl border border-[#2C2C2C] bg-[#080808] divide-y divide-white/[0.07]">
                <div className="flex items-start gap-3 px-3.5 py-3">
                  <Calendar
                    className="w-4 h-4 text-[#A0A0A0] mt-0.5 shrink-0"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-[#A0A0A0]">
                      Date &amp; time
                    </p>
                    <p className="mt-0.5 text-[13px] font-medium text-white">
                      {formatDetailsDateTime(detailsTimestamp)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 px-3.5 py-3">
                  <FileImage
                    className="w-4 h-4 text-[#A0A0A0] mt-0.5 shrink-0"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-[#A0A0A0]">
                      Filename
                    </p>
                    <p className="mt-0.5 text-[13px] font-medium text-white break-all">
                      {currentItem.name}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 px-3.5 py-3">
                  <MapPin
                    className="w-4 h-4 text-[#A0A0A0] mt-0.5 shrink-0"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-[#A0A0A0]">
                      Location
                    </p>
                    <p className="mt-0.5 text-[12.5px] text-[#A0A0A0]">
                      No location metadata available
                    </p>
                  </div>
                </div>
              </section>

              {/* Section 2 — Camera and image information */}
              <section className="rounded-2xl border border-[#2C2C2C] bg-[#080808] px-3.5 py-3 space-y-2.5">
                <div className="flex items-start gap-3">
                  <Camera
                    className="w-4 h-4 text-[#A0A0A0] mt-0.5 shrink-0"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-[#A0A0A0]">
                      Camera
                    </p>
                    <p className="mt-0.5 text-[13px] text-white">
                      No camera information
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/[0.07]">
                  <div>
                    <p className="text-[10.5px] font-medium text-[#A0A0A0]">
                      Resolution
                    </p>
                    <p className="mt-0.5 text-[12.5px] font-medium text-white">
                      {detailsMegapixelsLabel}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10.5px] font-medium text-[#A0A0A0]">
                      Dimensions
                    </p>
                    <p className="mt-0.5 text-[12.5px] font-medium text-white">
                      {detailsDimensionLabel}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10.5px] font-medium text-[#A0A0A0]">
                      File size
                    </p>
                    <p className="mt-0.5 text-[12.5px] font-medium text-white">
                      {currentItem.sizeLabel ||
                        formatFileSize(currentItem.sizeBytes)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10.5px] font-medium text-[#A0A0A0]">
                      Format
                    </p>
                    <p className="mt-0.5 text-[12.5px] font-medium text-white truncate">
                      {detailsFormatLabel}
                    </p>
                  </div>
                </div>
              </section>

              {/* Section 3 — Cloud synchronization */}
              <section className="rounded-2xl border border-[#2C2C2C] bg-[#080808] px-3.5 py-3 flex items-start gap-3">
                <CloudOff
                  className="w-4 h-4 text-[#A0A0A0] mt-0.5 shrink-0"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-[#A0A0A0]">
                    Cloud synchronization
                  </p>
                  <p className="mt-0.5 text-[13px] font-medium text-white">
                    Not backed up
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-[#A0A0A0]">
                    Stored locally on this device in GalleryX
                  </p>
                </div>
              </section>

              {/* Section 4 — Storage location */}
              <section className="rounded-2xl border border-[#2C2C2C] bg-[#080808] px-3.5 py-3 flex items-start gap-3">
                <Folder
                  className="w-4 h-4 text-[#A0A0A0] mt-0.5 shrink-0"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-[#A0A0A0]">
                    Storage location
                  </p>
                  <p className="mt-0.5 text-[13px] font-medium text-white break-all">
                    GalleryX / {detailsAlbumName}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-[#A0A0A0]">
                    Imported {formatImportDateHeading(currentItem.importedAt)}
                  </p>
                </div>
              </section>

              {/* Section 5 — Album information */}
              <section className="rounded-2xl border border-[#2C2C2C] bg-[#080808] divide-y divide-white/[0.07]">
                <button
                  type="button"
                  onClick={() => setModalMode('move-album')}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] active:bg-white/[0.06] transition-colors rounded-t-2xl"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#A0A0A0]">
                      Album
                    </p>
                    <p className="mt-0.5 text-[13px] font-medium text-white truncate">
                      {detailsAlbumName}
                    </p>
                  </div>
                  <ChevronRight
                    className="w-4 h-4 text-[#A0A0A0] shrink-0"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </button>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-[12px] text-[#A0A0A0]">
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        currentItem.isFavourite
                          ? 'text-white fill-white'
                          : 'text-[#A0A0A0]'
                      }`}
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                    <span>Favourite</span>
                  </span>
                  <span className="text-[12px] font-medium text-white">
                    {currentItem.isFavourite ? 'Yes' : 'No'}
                  </span>
                </div>
              </section>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Secondary Flows (Albums, Rename, PDF, Wallpaper, Vault, Delete) */}
      <AnimatePresence>
        {modalMode && modalMode !== 'details' && (
          <ViewerSecondaryModals
            mode={modalMode}
            item={currentItem}
            dimensions={dimensionsMap[currentItem.id] || null}
            albums={albums}
            onClose={() => setModalMode(null)}
            onCopyToAlbum={(albumName) => {
              onCopyToAlbum(currentItem, albumName);
              showToast(`Copied to ${albumName}`);
            }}
            onMoveToAlbum={(albumName) => {
              onUpdateImage(currentItem.id, { albumName });
              showToast(`Moved to ${albumName}`);
            }}
            onCreateAlbum={onCreateAlbum}
            onRename={async (newFullName) => {
              const result = await renamePersistedMediaItem(
                currentItem,
                newFullName
              );
              if (result.ok === false) {
                return { ok: false, error: result.error };
              }
              onUpdateImage(currentItem.id, { name: result.updatedItem.name });
              showToast('Renamed image');
              return { ok: true };
            }}
            onMoveToVault={() => {
              onMoveToVault(currentItem);
              showToast('Moved to Secure Vault');
            }}
            onRemoveFromGalleryX={() => {
              onRemoveFromGalleryX(currentItem);
            }}
            onNotify={showToast}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
