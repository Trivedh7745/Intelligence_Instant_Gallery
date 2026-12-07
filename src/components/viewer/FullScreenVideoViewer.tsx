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
  AlertCircle,
  ArrowLeft,
  Film,
  FolderInput,
  FolderPlus,
  Info,
  Loader2,
  Maximize2,
  Minimize2,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Share2,
  Shield,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { shareMediaItem } from '../../utils/nativeShare';
import { WishlistButton } from '../common/WishlistButton';
import { FloatingActionCapsule } from './FloatingActionCapsule';
import { getCapsuleActionsForMode } from './capsuleActions';
import {
  ViewerSecondaryModals,
  type ViewerModalMode,
} from './ViewerSecondaryModals';
import {
  formatImportDateHeading,
} from '../../utils/importClassifier';
import {
  getTransientMediaBlob,
  loadPersistedMediaBlob,
  registerTransientMediaBlob,
} from '../../utils/mediaStorage';
import type { ImportedMediaItem } from '../../types/navigation';

interface FullScreenVideoViewerProps {
  media?: ImportedMediaItem;
  videos: ImportedMediaItem[];
  initialVideoId: string;
  albums: string[];
  wishlistIds?: Set<string>;
  onClose: () => void;
  onUpdateVideo: (id: string, patch: Partial<ImportedMediaItem>) => void;
  onToggleWishlist?: (item: ImportedMediaItem) => void;
  onCopyToAlbum: (item: ImportedMediaItem, albumName: string) => void;
  onCreateAlbum: (albumName: string) => void;
  onMoveToVault: (item: ImportedMediaItem) => void;
  onRemoveFromGalleryX: (item: ImportedMediaItem) => void;
}

const SPEED_OPTIONS = [0.5, 1, 1.5, 2] as const;
type PlaybackSpeed = (typeof SPEED_OPTIONS)[number];

const DOUBLE_TAP_DELAY_MS = 240;
const AUTO_HIDE_DELAY_MS = 3000;
const SLIDE_GAP = 16;

function formatMediaTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const FullScreenVideoViewer: React.FC<FullScreenVideoViewerProps> = ({
  media,
  videos: rawVideos,
  initialVideoId,
  albums,
  wishlistIds,
  onClose,
  onUpdateVideo,
  onToggleWishlist,
  onCopyToAlbum,
  onCreateAlbum,
  onMoveToVault,
  onRemoveFromGalleryX,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const videos = useMemo(() => {
    if (!media) return rawVideos;
    if (rawVideos.some((v) => v.id === media.id)) {
      return rawVideos;
    }
    return [media, ...rawVideos];
  }, [media, rawVideos]);

  const [currentId, setCurrentId] = useState(initialVideoId || media?.id || '');
  const currentIndex = Math.max(
    0,
    videos.findIndex((v) => v.id === currentId)
  );
  const currentItem = videos[currentIndex] || videos[0] || media || null;
  const prevItem = currentIndex > 0 ? videos[currentIndex - 1] : null;
  const nextItem =
    currentIndex < videos.length - 1 ? videos[currentIndex + 1] : null;

  // Playback & UI state
  const [resolvedSrc, setResolvedSrc] = useState<string | undefined>(
    currentItem?.previewUrl
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPercent, setBufferedPercent] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [isSpeedMenuOpen, setIsSpeedMenuOpen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ViewerModalMode>(null);
  const [isEditPlaceholderOpen, setIsEditPlaceholderOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [videoDimensions, setVideoDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLandscapeRotated, setIsLandscapeRotated] = useState(false);
  const [stageBounds, setStageBounds] = useState({ width: 393, height: 852 });
  const [seekOverlay, setSeekOverlay] = useState<{
    direction: 'back' | 'forward';
    seq: number;
  } | null>(null);

  // Refs for direct native <video> access & cleanup
  const viewerRootRef = useRef<HTMLDivElement | null>(null);
  const videoStageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);

  const trackX = useMotionValue(0);
  const trackAnimRef = useRef<AnimationPlaybackControls | null>(null);
  const pendingTrackResetRef = useRef(false);
  const swipeActiveRef = useRef(false);
  const swipeMovedRef = useRef(false);
  const swipeMouseDownRef = useRef(false);
  const swipeStartPointRef = useRef({ x: 0, y: 0 });
  const swipeStartTrackXRef = useRef(0);
  const swipeVelocitySamplesRef = useRef<{ x: number; t: number }[]>([]);
  const lastTouchTimeRef = useRef(0);

  const fallbackUrlRef = useRef<string | null>(null);
  const recoveryAttemptedForIdRef = useRef<string | null>(null);
  const autoPlayAttemptedForIdRef = useRef<string | null>(null);
  const isScrubbingRef = useRef(false);
  const wasPlayingBeforeScrubRef = useRef(false);
  const pushedHistoryRef = useRef(false);
  const isClosingRef = useRef(false);
  const autoHideTimerRef = useRef<number | null>(null);
  const tapTimerRef = useRef<number | null>(null);
  const seekOverlayTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; x: number }>({ time: 0, x: 0 });

  const modalModeRef = useRef(modalMode);
  modalModeRef.current = modalMode;
  const isEditPlaceholderOpenRef = useRef(isEditPlaceholderOpen);
  isEditPlaceholderOpenRef.current = isEditPlaceholderOpen;
  const isMenuOpenRef = useRef(isMenuOpen);
  isMenuOpenRef.current = isMenuOpen;
  const isSpeedMenuOpenRef = useRef(isSpeedMenuOpen);
  isSpeedMenuOpenRef.current = isSpeedMenuOpen;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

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

  const clearFallbackUrl = useCallback(() => {
    if (fallbackUrlRef.current) {
      URL.revokeObjectURL(fallbackUrlRef.current);
      fallbackUrlRef.current = null;
    }
  }, []);

  const releaseVideoResources = useCallback(() => {
    const vid = videoRef.current;
    if (vid) {
      try {
        vid.pause();
        vid.removeAttribute('src');
        vid.load();
      } catch {
        // Ignore teardown errors
      }
    }
    clearFallbackUrl();
  }, [clearFallbackUrl]);

  const triggerClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsMenuOpen(false);
    setModalMode(null);
    setIsEditPlaceholderOpen(false);
    setIsSpeedMenuOpen(false);

    if (document.fullscreenElement === viewerRootRef.current) {
      document.exitFullscreen().catch(() => {});
    }
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        unlock?: () => void;
      };
      orientation?.unlock?.();
    } catch {
      // Orientation unlock optional
    }

    releaseVideoResources();
    onCloseRef.current();
  }, [releaseVideoResources]);

  const triggerCloseRef = useRef(triggerClose);
  triggerCloseRef.current = triggerClose;

  // Keep currentId synchronized if caller switches video selection
  useEffect(() => {
    const targetId = initialVideoId || media?.id;
    if (targetId) {
      setCurrentId(targetId);
    }
  }, [initialVideoId, media?.id]);

  // Synchronously reset carousel trackX on the exact frame currentId commits
  useLayoutEffect(() => {
    if (pendingTrackResetRef.current) {
      pendingTrackResetRef.current = false;
      trackX.set(0);
    }
  }, [currentId, trackX]);

  // Sync if current video was removed from gallery (e.g., Delete or Vault move)
  useEffect(() => {
    if (videos.length === 0) {
      triggerCloseRef.current();
      return;
    }
    const exists = videos.some((v) => v.id === currentId);
    if (!exists) {
      const clampedIdx = Math.min(currentIndex, videos.length - 1);
      setCurrentId(videos[Math.max(0, clampedIdx)].id);
      trackX.set(0);
    }
  }, [currentId, currentIndex, trackX, videos]);

  // Reset playback state and resolve genuine imported video URI whenever selected video changes
  useEffect(() => {
    if (!currentItem) return;
    let active = true;

    clearFallbackUrl();
    recoveryAttemptedForIdRef.current = null;
    autoPlayAttemptedForIdRef.current = null;
    setIsLoading(true);
    setIsBuffering(false);
    setIsPlaying(false);
    setHasEnded(false);
    setPlaybackError(null);
    setCurrentTime(0);
    setDuration(0);
    setBufferedPercent(0);
    setVideoDimensions(
      currentItem.width && currentItem.height
        ? { width: currentItem.width, height: currentItem.height }
        : null
    );
    setControlsVisible(true);

    if (currentItem.previewUrl) {
      setResolvedSrc(currentItem.previewUrl);
    } else {
      setResolvedSrc(undefined);
      loadPersistedMediaBlob(currentItem.id).then((blob) => {
        if (!active) return;
        if (blob) {
          const freshUrl = URL.createObjectURL(blob);
          fallbackUrlRef.current = freshUrl;
          setResolvedSrc(freshUrl);
        } else {
          setIsLoading(false);
          setPlaybackError('Video file is unavailable in app storage.');
        }
      });
    }

    return () => {
      active = false;
    };
  }, [clearFallbackUrl, currentItem?.id, currentItem?.previewUrl]);

  // Apply volume, muted & speed settings onto the <video> element
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.volume = volume;
    vid.muted = isMuted;
  }, [volume, isMuted, resolvedSrc]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.playbackRate = playbackSpeed;
  }, [playbackSpeed, resolvedSrc]);

  // Measure video stage size for responsive landscape-rotation fallback
  useEffect(() => {
    const el = videoStageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBounds({ width: rect.width, height: rect.height });
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(measure);
      obs.observe(el);
      return () => obs.disconnect();
    }
  }, []);

  // Track native Fullscreen API state
  useEffect(() => {
    const handleFsChange = () => {
      const active = document.fullscreenElement === viewerRootRef.current;
      setIsFullscreen(active);
      if (!active) {
        try {
          const orientation = screen.orientation as ScreenOrientation & {
            unlock?: () => void;
          };
          orientation?.unlock?.();
        } catch {
          // Ignore unlock unsupported errors
        }
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Cleanup timers and media playback resources on unmount
  useEffect(() => {
    return () => {
      if (autoHideTimerRef.current !== null) {
        window.clearTimeout(autoHideTimerRef.current);
      }
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
      }
      if (seekOverlayTimerRef.current !== null) {
        window.clearTimeout(seekOverlayTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      releaseVideoResources();
    };
  }, [releaseVideoResources]);

  // Android system back button (popstate) & Escape key handling
  useEffect(() => {
    try {
      window.history.pushState({ galleryxVideoViewer: true }, '');
      pushedHistoryRef.current = true;
    } catch {
      pushedHistoryRef.current = false;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (modalModeRef.current) {
          setModalMode(null);
          return;
        }
        if (isEditPlaceholderOpenRef.current) {
          setIsEditPlaceholderOpen(false);
          return;
        }
        if (isSpeedMenuOpenRef.current) {
          setIsSpeedMenuOpen(false);
          return;
        }
        if (isMenuOpenRef.current) {
          setIsMenuOpen(false);
          return;
        }
        if (document.fullscreenElement === viewerRootRef.current) {
          document.exitFullscreen().catch(() => {});
          return;
        }
        triggerCloseRef.current();
      }
    };

    const handlePopState = () => {
      if (modalModeRef.current) {
        setModalMode(null);
        try {
          window.history.pushState({ galleryxVideoViewer: true }, '');
          pushedHistoryRef.current = true;
        } catch {
          pushedHistoryRef.current = false;
        }
        return;
      }
      if (isEditPlaceholderOpenRef.current) {
        setIsEditPlaceholderOpen(false);
        try {
          window.history.pushState({ galleryxVideoViewer: true }, '');
          pushedHistoryRef.current = true;
        } catch {
          pushedHistoryRef.current = false;
        }
        return;
      }
      if (isMenuOpenRef.current) {
        setIsMenuOpen(false);
        try {
          window.history.pushState({ galleryxVideoViewer: true }, '');
          pushedHistoryRef.current = true;
        } catch {
          pushedHistoryRef.current = false;
        }
        return;
      }
      pushedHistoryRef.current = false;
      triggerCloseRef.current();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        try {
          if (window.history.state?.galleryxVideoViewer) {
            window.history.back();
          }
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  // Auto-hide controls while playing; keep controls visible when paused/ended/menus open
  const scheduleAutoHide = useCallback(() => {
    if (autoHideTimerRef.current !== null) {
      window.clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
    if (
      !isPlaying ||
      hasEnded ||
      isBuffering ||
      Boolean(playbackError) ||
      isScrubbingRef.current ||
      isMenuOpen ||
      isSpeedMenuOpen ||
      Boolean(modalMode) ||
      isEditPlaceholderOpen
    ) {
      return;
    }
    autoHideTimerRef.current = window.setTimeout(() => {
      autoHideTimerRef.current = null;
      setControlsVisible(false);
      setIsSpeedMenuOpen(false);
    }, AUTO_HIDE_DELAY_MS);
  }, [
    hasEnded,
    isBuffering,
    isEditPlaceholderOpen,
    isMenuOpen,
    isPlaying,
    isSpeedMenuOpen,
    modalMode,
    playbackError,
  ]);

  useEffect(() => {
    if (controlsVisible) {
      scheduleAutoHide();
    } else if (autoHideTimerRef.current !== null) {
      window.clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
    return () => {
      if (autoHideTimerRef.current !== null) {
        window.clearTimeout(autoHideTimerRef.current);
      }
    };
  }, [controlsVisible, scheduleAutoHide]);

  // Keep controls visible immediately on pause, end, or playback error
  useEffect(() => {
    if (!isPlaying || hasEnded || playbackError) {
      setControlsVisible(true);
    }
  }, [hasEnded, isPlaying, playbackError]);

  const togglePlayPause = useCallback(async () => {
    const vid = videoRef.current;
    if (!vid || !resolvedSrc || playbackError) return;

    setControlsVisible(true);
    if (vid.paused || vid.ended) {
      if (vid.ended) {
        vid.currentTime = 0;
        setHasEnded(false);
      }
      try {
        await vid.play();
      } catch {
        setIsPlaying(false);
        showToast('Tap play to start video');
      }
    } else {
      vid.pause();
    }
  }, [playbackError, resolvedSrc, showToast]);

  const seekBySeconds = useCallback(
    (deltaSeconds: number) => {
      const vid = videoRef.current;
      if (!vid || !Number.isFinite(vid.duration) || vid.duration <= 0) return;

      const targetTime = Math.max(
        0,
        Math.min(vid.duration, vid.currentTime + deltaSeconds)
      );
      vid.currentTime = targetTime;
      setCurrentTime(targetTime);
      setHasEnded(targetTime >= vid.duration - 0.05);

      if (seekOverlayTimerRef.current !== null) {
        window.clearTimeout(seekOverlayTimerRef.current);
      }
      setSeekOverlay({
        direction: deltaSeconds < 0 ? 'back' : 'forward',
        seq: Date.now(),
      });
      seekOverlayTimerRef.current = window.setTimeout(() => {
        setSeekOverlay(null);
        seekOverlayTimerRef.current = null;
      }, 650);

      if (controlsVisible) {
        scheduleAutoHide();
      }
    },
    [controlsVisible, scheduleAutoHide]
  );

  // Stage tap & double-tap handler (single tap toggles controls; double tap left/right seeks ±10s)
  const handleStageTap = useCallback(
    (clientX: number) => {
      if (isMenuOpen) {
        setIsMenuOpen(false);
        return;
      }
      if (isSpeedMenuOpen) {
        setIsSpeedMenuOpen(false);
        return;
      }

      const now = Date.now();
      const stageRect = videoStageRef.current?.getBoundingClientRect();
      const elapsed = now - lastTapRef.current.time;
      const dist = Math.abs(clientX - lastTapRef.current.x);

      if (elapsed > 0 && elapsed <= DOUBLE_TAP_DELAY_MS && dist < 80) {
        if (tapTimerRef.current !== null) {
          window.clearTimeout(tapTimerRef.current);
          tapTimerRef.current = null;
        }
        lastTapRef.current = { time: 0, x: 0 };

        if (stageRect && stageRect.width > 0) {
          const relX = (clientX - stageRect.left) / stageRect.width;
          seekBySeconds(relX < 0.5 ? -10 : 10);
        }
        return;
      }

      lastTapRef.current = { time: now, x: clientX };
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
      }
      tapTimerRef.current = window.setTimeout(() => {
        tapTimerRef.current = null;
        setControlsVisible((prev) => !prev);
      }, DOUBLE_TAP_DELAY_MS + 10);
    },
    [isMenuOpen, isSpeedMenuOpen, seekBySeconds]
  );

  // Horizontal swipe switching helpers (matching FullScreenImageViewer physics)
  const recordSwipeVelocitySample = (x: number) => {
    const now = performance.now();
    const samples = swipeVelocitySamplesRef.current;
    samples.push({ x, t: now });
    while (samples.length > 0 && now - samples[0].t > 90) {
      samples.shift();
    }
  };

  const getSwipeVelocityX = (): number => {
    const samples = swipeVelocitySamplesRef.current;
    if (samples.length < 2) return 0;
    const first = samples[0];
    const last = samples[samples.length - 1];
    const dt = last.t - first.t;
    if (dt <= 0) return 0;
    return (last.x - first.x) / dt;
  };

  const finishHorizontalSwipe = useCallback(() => {
    const slideStep = stageBounds.width + SLIDE_GAP;
    const currentOffset = trackX.get();
    const vx = getSwipeVelocityX();

    let delta: -1 | 0 | 1 = 0;
    if (
      currentIndex < videos.length - 1 &&
      (currentOffset < -stageBounds.width * 0.22 || vx < -0.32)
    ) {
      delta = 1;
    } else if (
      currentIndex > 0 &&
      (currentOffset > stageBounds.width * 0.22 || vx > 0.32)
    ) {
      delta = -1;
    }

    const targetTrackX = -delta * slideStep;
    trackAnimRef.current?.stop();

    const commitSwitch = () => {
      if (delta === 0) return;
      try {
        videoRef.current?.pause();
      } catch {
        // Ignore pause errors
      }
      pendingTrackResetRef.current = true;
      setIsLandscapeRotated(false);
      setIsSpeedMenuOpen(false);
      setIsMenuOpen(false);
      setCurrentId(videos[currentIndex + delta].id);
    };

    if (prefersReducedMotion) {
      if (delta !== 0) {
        commitSwitch();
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
          commitSwitch();
        }
      },
    });
  }, [
    currentIndex,
    prefersReducedMotion,
    stageBounds.width,
    trackX,
    videos,
  ]);

  const handleStageTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    lastTouchTimeRef.current = Date.now();
    if (modalMode || isEditPlaceholderOpen || isClosingRef.current) return;
    if (e.touches.length !== 1) return;

    trackAnimRef.current?.stop();
    swipeActiveRef.current = true;
    swipeMovedRef.current = false;
    const tx = e.touches[0].clientX;
    const ty = e.touches[0].clientY;
    swipeStartPointRef.current = { x: tx, y: ty };
    swipeStartTrackXRef.current = trackX.get();
    swipeVelocitySamplesRef.current = [{ x: tx, t: performance.now() }];
  };

  const handleStageTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    lastTouchTimeRef.current = Date.now();
    if (
      !swipeActiveRef.current ||
      modalMode ||
      isEditPlaceholderOpen ||
      isClosingRef.current ||
      e.touches.length !== 1
    ) {
      return;
    }

    const tx = e.touches[0].clientX;
    const ty = e.touches[0].clientY;
    const dx = tx - swipeStartPointRef.current.x;
    const dy = ty - swipeStartPointRef.current.y;

    if (Math.hypot(dx, dy) > 8) {
      swipeMovedRef.current = true;
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
    }

    recordSwipeVelocitySample(tx);
    const atStart = currentIndex === 0 && dx > 0;
    const atEnd = currentIndex === videos.length - 1 && dx < 0;
    const effectiveDx =
      videos.length <= 1 || atStart || atEnd ? dx * 0.28 : dx;
    trackX.set(swipeStartTrackXRef.current + effectiveDx);
  };

  const handleStageTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    lastTouchTimeRef.current = Date.now();
    if (!swipeActiveRef.current || modalMode || isEditPlaceholderOpen || isClosingRef.current) {
      return;
    }
    if (e.touches.length > 0) return;
    swipeActiveRef.current = false;

    if (swipeMovedRef.current || trackX.get() !== 0) {
      finishHorizontalSwipe();
    } else if (e.changedTouches.length === 1) {
      handleStageTap(e.changedTouches[0].clientX);
    }
  };

  const handleStageMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() - lastTouchTimeRef.current < 700) return;
    if (e.button !== 0 || modalMode || isEditPlaceholderOpen || isClosingRef.current) return;

    trackAnimRef.current?.stop();
    swipeMouseDownRef.current = true;
    swipeMovedRef.current = false;
    swipeStartPointRef.current = { x: e.clientX, y: e.clientY };
    swipeStartTrackXRef.current = trackX.get();
    swipeVelocitySamplesRef.current = [{ x: e.clientX, t: performance.now() }];
  };

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() - lastTouchTimeRef.current < 700) return;
    if (!swipeMouseDownRef.current || modalMode || isEditPlaceholderOpen || isClosingRef.current) return;

    const dx = e.clientX - swipeStartPointRef.current.x;
    const dy = e.clientY - swipeStartPointRef.current.y;

    if (Math.hypot(dx, dy) > 6) {
      swipeMovedRef.current = true;
    }

    recordSwipeVelocitySample(e.clientX);
    const atStart = currentIndex === 0 && dx > 0;
    const atEnd = currentIndex === videos.length - 1 && dx < 0;
    const effectiveDx =
      videos.length <= 1 || atStart || atEnd ? dx * 0.28 : dx;
    trackX.set(swipeStartTrackXRef.current + effectiveDx);
  };

  const handleStageMouseUp = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() - lastTouchTimeRef.current < 700) return;
    if (!swipeMouseDownRef.current) return;
    swipeMouseDownRef.current = false;

    if (swipeMovedRef.current || trackX.get() !== 0) {
      finishHorizontalSwipe();
    } else {
      handleStageTap(e.clientX);
    }
  };

  // Interactive scrub timeline pointer handlers
  const updateSeekFromClientX = useCallback((clientX: number) => {
    const track = timelineRef.current;
    const vid = videoRef.current;
    if (!track || !vid) return;
    const total = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration;
    if (total <= 0) return;

    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const nextTime = ratio * total;
    vid.currentTime = nextTime;
    setCurrentTime(nextTime);
    setHasEnded(nextTime >= total - 0.05);
  }, [duration]);

  const handleTimelinePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const vid = videoRef.current;
    if (!vid) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
    isScrubbingRef.current = true;
    wasPlayingBeforeScrubRef.current = !vid.paused && !vid.ended;
    if (wasPlayingBeforeScrubRef.current) {
      vid.pause();
    }
    if (autoHideTimerRef.current !== null) {
      window.clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
    updateSeekFromClientX(e.clientX);
  };

  const handleTimelinePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    e.stopPropagation();
    updateSeekFromClientX(e.clientX);
  };

  const finishTimelineScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    e.stopPropagation();
    isScrubbingRef.current = false;
    updateSeekFromClientX(e.clientX);
    const vid = videoRef.current;
    if (vid && wasPlayingBeforeScrubRef.current && !vid.ended) {
      vid.play().catch(() => {});
    }
    scheduleAutoHide();
  };

  const handleToggleFullscreenOrientation = useCallback(async () => {
    setControlsVisible(true);
    const root = viewerRootRef.current;
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (o: string) => Promise<void>;
      unlock?: () => void;
    };

    // If native fullscreen is active or our rotated landscape mode is active -> exit back to normal
    if (document.fullscreenElement === root || isLandscapeRotated) {
      setIsLandscapeRotated(false);
      if (document.fullscreenElement === root) {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore exit errors
        }
      }
      try {
        orientation?.unlock?.();
      } catch {
        // Ignore unlock errors
      }
      return;
    }

    // Try native fullscreen + landscape orientation lock (works on Android Chrome/PWA)
    if (root && typeof root.requestFullscreen === 'function') {
      try {
        await root.requestFullscreen();
        try {
          await orientation?.lock?.('landscape');
        } catch {
          // Many browsers allow fullscreen without orientation lock
        }
        return;
      } catch {
        // Fallback smoothly to in-stage landscape presentation inside preview frame
      }
    }

    setIsLandscapeRotated(true);
  }, [isLandscapeRotated]);

  const handleVideoError = async () => {
    if (!currentItem) return;
    // Try recovering persisted Blob once if initial URI was invalidated
    if (recoveryAttemptedForIdRef.current !== currentItem.id) {
      recoveryAttemptedForIdRef.current = currentItem.id;
      try {
        const blob = await loadPersistedMediaBlob(currentItem.id);
        if (blob) {
          clearFallbackUrl();
          const freshUrl = URL.createObjectURL(blob);
          fallbackUrlRef.current = freshUrl;
          setPlaybackError(null);
          setIsLoading(true);
          setResolvedSrc(freshUrl);
          return;
        }
      } catch {
        // Fall through to error message
      }
    }
    setIsLoading(false);
    setIsBuffering(false);
    setIsPlaying(false);
    setPlaybackError('This video format could not be played on this device.');
    setControlsVisible(true);
  };

  const handleShare = async () => {
    if (!currentItem) return;
    const result = await shareMediaItem(currentItem);
    if (result.message) {
      showToast(result.message);
    }
  };

  if (!currentItem) return null;

  const isFavourite = wishlistIds
    ? wishlistIds.has(currentItem.id) || Boolean(currentItem.isFavourite)
    : Boolean(currentItem.isFavourite);
  const importDateLabel = formatImportDateHeading(currentItem.importedAt);
  const progressPercent =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  const handleToggleWishlistAction = () => {
    setIsMenuOpen(false);
    setIsSpeedMenuOpen(false);
    const nextFav = !isFavourite;
    if (onToggleWishlist) {
      onToggleWishlist(currentItem);
    } else {
      onUpdateVideo(currentItem.id, { isFavourite: nextFav });
    }
    showToast(nextFav ? 'Saved to Wishlist' : 'Removed from Wishlist');
  };

  // Compute capsule actions via shared Image Viewer action factory so icon/label/order remain identical
  const capsuleActions = getCapsuleActionsForMode('viewer', {
    isFavourite,
    onEdit: () => {
      setIsMenuOpen(false);
      setIsSpeedMenuOpen(false);
      setIsEditPlaceholderOpen(true);
    },
    onShare: () => {
      setIsMenuOpen(false);
      setIsSpeedMenuOpen(false);
      void handleShare();
    },
    onToggleFavourite: handleToggleWishlistAction,
    onDelete: () => {
      setIsMenuOpen(false);
      setIsSpeedMenuOpen(false);
      setModalMode('delete');
    },
    // Unused editor properties for viewer mode
    hasEditorChanges: false,
    isSavingEdit: false,
    onResetAllEdits: () => {},
    onSaveEdits: () => {},
    onExitEditor: () => {},
    isComparing: false,
    onCompareChange: () => {},
    isRatioOpen: false,
    onApplyCrop: () => {},
    onRotateCrop: () => {},
    onToggleRatioPanel: () => {},
    onCancelCrop: () => {},
    isIntensityFocused: false,
    onApplyFilters: () => {},
    onFocusFilterIntensity: () => {},
    onCancelFilters: () => {},
    onApplyAdjust: () => {},
    onResetCurrentAdjustGroup: () => {},
    onCancelAdjust: () => {},
    canUndoMarkup: false,
    canRedoMarkup: false,
    isEraserActive: false,
    onUndoMarkup: () => {},
    onRedoMarkup: () => {},
    onToggleEraser: () => {},
    onDoneMarkup: () => {},
  });

  // Video overflow menu excludes image-only actions (Set as wallpaper / Convert to PDF)
  const menuOptions = [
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
      id: 'move-vault',
      label: 'Move to Secure Vault',
      icon: Shield,
      onSelect: () => setModalMode('vault'),
    },
  ];

  const slideStep = stageBounds.width + SLIDE_GAP;

  // When landscape rotation fallback is active inside a portrait container, size video to stage height × width cleanly
  const rotatedVideoStyle: React.CSSProperties | undefined = isLandscapeRotated
    ? {
        width: stageBounds.height,
        height: stageBounds.width,
        transform: 'rotate(90deg)',
        maxWidth: 'none',
        maxHeight: 'none',
      }
    : undefined;

  return (
    <div
      ref={viewerRootRef}
      key="fullscreen-video-viewer"
      className="fixed inset-0 z-50 bg-black text-white flex flex-col select-none overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Video viewer: ${currentItem.name}`}
    >
      {/* Full-Screen Horizontal Video Carousel Stage (supports swipe between videos + tap toggle + ±10s double-tap seek) */}
      <div
        ref={videoStageRef}
        onTouchStart={handleStageTouchStart}
        onTouchMove={handleStageTouchMove}
        onTouchEnd={handleStageTouchEnd}
        onTouchCancel={() => {
          swipeActiveRef.current = false;
          if (swipeMovedRef.current || trackX.get() !== 0) {
            finishHorizontalSwipe();
          }
        }}
        onMouseDown={handleStageMouseDown}
        onMouseMove={handleStageMouseMove}
        onMouseUp={handleStageMouseUp}
        onMouseLeave={() => {
          if (swipeMouseDownRef.current) {
            swipeMouseDownRef.current = false;
            if (swipeMovedRef.current || trackX.get() !== 0) {
              finishHorizontalSwipe();
            }
          }
        }}
        className="absolute inset-0 bg-black overflow-hidden touch-none"
      >
        <motion.div
          style={{ x: trackX }}
          className="relative w-full h-full will-change-transform"
        >
          {prevItem && (
            <div
              key={`video-slide-prev-${prevItem.id}`}
              style={{
                left: -slideStep,
                width: stageBounds.width,
              }}
              className="absolute top-0 bottom-0 flex items-center justify-center overflow-hidden bg-black"
            >
              {prevItem.previewUrl && (
                <video
                  src={prevItem.previewUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-contain pointer-events-none select-none opacity-95"
                />
              )}
            </div>
          )}

          <div
            key={`video-slide-curr-${currentItem.id}`}
            style={{
              left: 0,
              width: stageBounds.width,
            }}
            className="absolute top-0 bottom-0 flex items-center justify-center overflow-hidden bg-black"
          >
        {resolvedSrc && !playbackError ? (
          <video
            key={`${currentItem.id}-${resolvedSrc}`}
            ref={videoRef}
            src={resolvedSrc}
            playsInline
            preload="auto"
            onLoadStart={() => {
              setIsLoading(true);
              setPlaybackError(null);
            }}
            onLoadedMetadata={(e) => {
              const vid = e.currentTarget;
              setIsLoading(false);
              if (Number.isFinite(vid.duration) && vid.duration > 0) {
                setDuration(vid.duration);
              }
              if (vid.videoWidth && vid.videoHeight) {
                setVideoDimensions({
                  width: vid.videoWidth,
                  height: vid.videoHeight,
                });
                if (
                  currentItem.width !== vid.videoWidth ||
                  currentItem.height !== vid.videoHeight
                ) {
                  onUpdateVideo(currentItem.id, {
                    width: vid.videoWidth,
                    height: vid.videoHeight,
                  });
                }
              }
              vid.volume = volume;
              vid.muted = isMuted;
              vid.playbackRate = playbackSpeed;
              if (autoPlayAttemptedForIdRef.current !== currentItem.id) {
                autoPlayAttemptedForIdRef.current = currentItem.id;
                vid.play().catch(() => {
                  setIsPlaying(false);
                  setControlsVisible(true);
                });
              }
            }}
            onCanPlay={() => {
              setIsLoading(false);
              setIsBuffering(false);
            }}
            onWaiting={() => setIsBuffering(true)}
            onPlaying={() => {
              setIsLoading(false);
              setIsBuffering(false);
              setIsPlaying(true);
              setHasEnded(false);
            }}
            onPause={() => {
              setIsPlaying(false);
            }}
            onEnded={() => {
              setIsPlaying(false);
              setIsBuffering(false);
              setHasEnded(true);
              setControlsVisible(true);
            }}
            onTimeUpdate={(e) => {
              if (isScrubbingRef.current) return;
              const vid = e.currentTarget;
              setCurrentTime(vid.currentTime || 0);
              if (Number.isFinite(vid.duration) && vid.duration > 0) {
                setDuration(vid.duration);
                if (vid.buffered.length > 0) {
                  const bufEnd = vid.buffered.end(vid.buffered.length - 1);
                  setBufferedPercent(
                    Math.min(100, Math.max(0, (bufEnd / vid.duration) * 100))
                  );
                }
              }
            }}
            onProgress={(e) => {
              const vid = e.currentTarget;
              if (
                Number.isFinite(vid.duration) &&
                vid.duration > 0 &&
                vid.buffered.length > 0
              ) {
                const bufEnd = vid.buffered.end(vid.buffered.length - 1);
                setBufferedPercent(
                  Math.min(100, Math.max(0, (bufEnd / vid.duration) * 100))
                );
              }
            }}
            onError={handleVideoError}
            style={rotatedVideoStyle}
            className="w-full h-full object-contain pointer-events-none select-none transition-transform duration-200"
          />
        ) : playbackError ? (
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            className="px-6 max-w-[300px] text-center flex flex-col items-center"
          >
            <div className="w-12 h-12 rounded-full border border-[#555555] bg-[#0A0A0A] flex items-center justify-center text-white mb-3">
              <AlertCircle className="w-6 h-6" strokeWidth={1.75} />
            </div>
            <p className="text-[14px] font-semibold text-white">
              Unable to play video
            </p>
            <p className="mt-1.5 text-[12px] text-[#A0A0A0] leading-relaxed">
              {playbackError}
            </p>
            <button
              type="button"
              onClick={async () => {
                setPlaybackError(null);
                setIsLoading(true);
                const blob = await loadPersistedMediaBlob(currentItem.id);
                if (blob) {
                  registerTransientMediaBlob(currentItem.id, blob);
                  clearFallbackUrl();
                  const freshUrl = URL.createObjectURL(blob);
                  fallbackUrlRef.current = freshUrl;
                  setResolvedSrc(freshUrl);
                } else if (currentItem.previewUrl) {
                  setResolvedSrc(currentItem.previewUrl);
                } else {
                  setIsLoading(false);
                  setPlaybackError('Video source could not be loaded.');
                }
              }}
              className="mt-4 h-9 px-5 rounded-full bg-white text-black text-[12.5px] font-semibold active:scale-95 transition-transform"
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* Loading / Buffering Indicator */}
        {(isLoading || isBuffering) && !playbackError && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="w-12 h-12 rounded-full bg-[#0A0A0A] border border-white/25 flex items-center justify-center text-white">
              <Loader2 className="w-5 h-5 animate-spin" strokeWidth={2} />
            </span>
          </div>
        )}

        {/* Center Replay Icon Overlay on Video Completion */}
        {hasEnded && !isLoading && !playbackError && (
          <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
            <button
              type="button"
              onTouchStart={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                const vid = videoRef.current;
                if (!vid) return;
                vid.currentTime = 0;
                setCurrentTime(0);
                setHasEnded(false);
                vid.play().catch(() => {});
              }}
              aria-label="Replay video"
              className="pointer-events-auto w-14 h-14 rounded-full bg-[#0A0A0A]/90 border border-white/55 flex items-center justify-center text-white hover:bg-white hover:text-black active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <RotateCcw className="w-6 h-6" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Center Quick Play Indicator Overlay when paused (and controls visible) */}
        {!hasEnded &&
          !isLoading &&
          !isBuffering &&
          !playbackError &&
          controlsVisible &&
          !isPlaying && (
            <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
              <button
                type="button"
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onMouseUp={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  void togglePlayPause();
                }}
                aria-label="Play video"
                className="pointer-events-auto w-14 h-14 rounded-full bg-[#0A0A0A]/90 border border-white/45 flex items-center justify-center text-white hover:bg-white hover:text-black active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <Play
                  className="w-6 h-6 translate-x-[1.5px]"
                  strokeWidth={2}
                  fill="currentColor"
                  aria-hidden="true"
                />
              </button>
            </div>
          )}

        {/* Double-tap ±10s Seek Visual Feedback */}
        <AnimatePresence>
          {seekOverlay && (
            <motion.div
              key={seekOverlay.seq}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: prefersReducedMotion ? 0.05 : 0.16 }}
              className={`absolute top-1/2 -translate-y-1/2 z-20 px-4 py-2 rounded-full bg-black/80 border border-white/30 text-[13px] font-semibold text-white pointer-events-none ${
                seekOverlay.direction === 'back' ? 'left-7' : 'right-7'
              }`}
            >
              {seekOverlay.direction === 'back' ? '-10s' : '+10s'}
            </motion.div>
          )}
        </AnimatePresence>
          </div>

          {nextItem && (
            <div
              key={`video-slide-next-${nextItem.id}`}
              style={{
                left: slideStep,
                width: stageBounds.width,
              }}
              className="absolute top-0 bottom-0 flex items-center justify-center overflow-hidden bg-black"
            >
              {nextItem.previewUrl && (
                <video
                  src={nextItem.previewUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-contain pointer-events-none select-none opacity-95"
                />
              )}
            </div>
          )}
        </motion.div>
      </div>

      {/* Top Navigation Header (Back Arrow + 3-Dot Overflow Menu + Import Date) */}
      <AnimatePresence>
        {controlsVisible && (
          <motion.header
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.05 : 0.18 }}
            onClick={(e) => e.stopPropagation()}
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
                  onClick={() => {
                    setIsSpeedMenuOpen(false);
                    setIsMenuOpen(false);
                    void handleShare();
                  }}
                  aria-label="Share video"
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
                  onClick={() => {
                    setIsSpeedMenuOpen(false);
                    setIsMenuOpen((prev) => !prev);
                  }}
                  aria-label="Video options"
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

            {/* Selected video import date positioned cleanly above video */}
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

      {/* Top-Right Overflow Menu (no image-only actions) */}
      <AnimatePresence>
        {isMenuOpen && controlsVisible && (
          <>
            <div
              className="absolute inset-0 z-[35]"
              onClick={() => setIsMenuOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              role="menu"
              aria-label="Video actions"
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
              className="absolute top-[58px] min-[420px]:top-[98px] right-4 z-40 w-[224px] max-h-[calc(100%-220px)] overflow-y-auto no-scrollbar rounded-2xl bg-[#0A0A0A] border border-[#555555] divide-y divide-white/10"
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
                    className="w-full min-h-[42px] px-3.5 py-2 flex items-center gap-2.5 text-left text-white hover:bg-white/[0.08] active:bg-white active:text-black group transition-colors focus-visible:outline-none focus-visible:bg-white/[0.1]"
                  >
                    <Icon
                      className="w-[15px] h-[15px] text-white group-active:text-black shrink-0"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                    <span className="text-[13px] font-medium truncate">
                      {option.label}
                    </span>
                  </button>
                );
              })}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Video Playback Control Bar (docked above the shared FloatingActionCapsule) */}
      <AnimatePresence>
        {controlsVisible && !playbackError && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: prefersReducedMotion ? 0.05 : 0.16 }}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-[68px] min-[420px]:bottom-[84px] z-30 px-4 flex justify-center pointer-events-none"
          >
            <div className="pointer-events-auto w-full max-w-[360px] rounded-2xl bg-[#0A0A0A] border border-[#555555]/85 px-3 py-2">
              {/* Timeline Scrub Row */}
              <div className="flex items-center gap-2">
                <span className="text-[10.5px] text-white tabular-nums w-9 shrink-0">
                  {formatMediaTime(currentTime)}
                </span>

                <div
                  ref={timelineRef}
                  role="slider"
                  tabIndex={0}
                  aria-label="Seek video timeline"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(duration)}
                  aria-valuenow={Math.round(currentTime)}
                  onPointerDown={handleTimelinePointerDown}
                  onPointerMove={handleTimelinePointerMove}
                  onPointerUp={finishTimelineScrub}
                  onPointerCancel={finishTimelineScrub}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      seekBySeconds(-5);
                    } else if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      seekBySeconds(5);
                    }
                  }}
                  className="relative flex-1 h-7 flex items-center cursor-pointer touch-none"
                >
                  <div className="relative w-full h-[4px] rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="absolute inset-y-0 left-0 bg-white/35 pointer-events-none"
                      style={{ width: `${bufferedPercent}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 bg-white pointer-events-none"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <span
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.9)] pointer-events-none"
                    style={{ left: `${progressPercent}%` }}
                  />
                </div>

                <span className="text-[10.5px] text-[#A0A0A0] tabular-nums w-9 text-right shrink-0">
                  {formatMediaTime(duration)}
                </span>
              </div>

              {/* Transport + Volume + Speed + Fullscreen Row */}
              <div className="mt-1 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {/* Play / Pause */}
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? 'Pause video' : 'Play video'}
                    className="w-8 h-8 rounded-full border border-white/25 bg-black flex items-center justify-center text-white hover:border-white/65 active:scale-95 transition-all shrink-0"
                  >
                    {isPlaying ? (
                      <Pause className="w-3.5 h-3.5" strokeWidth={2.1} />
                    ) : (
                      <Play
                        className="w-3.5 h-3.5 translate-x-[0.5px]"
                        strokeWidth={2.1}
                        fill="currentColor"
                      />
                    )}
                  </button>

                  {/* Mute + Volume Slider */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMuted((prev) => !prev);
                        scheduleAutoHide();
                      }}
                      aria-label={isMuted || volume === 0 ? 'Unmute video' : 'Mute video'}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-white hover:bg-white/10 active:scale-95 transition-all shrink-0"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-3.5 h-3.5 text-[#A0A0A0]" strokeWidth={1.9} />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-white" strokeWidth={1.9} />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume}
                      aria-label="Volume"
                      onChange={(e) => {
                        const nextVol = Number(e.target.value);
                        setVolume(nextVol);
                        setIsMuted(nextVol === 0);
                        scheduleAutoHide();
                      }}
                      className="w-16 accent-white h-1 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="relative flex items-center gap-1.5 shrink-0">
                  {/* Speed Selector (0.5x, 1x, 1.5x, 2x) */}
                  <button
                    type="button"
                    onClick={() => setIsSpeedMenuOpen((prev) => !prev)}
                    aria-label="Playback speed"
                    aria-expanded={isSpeedMenuOpen}
                    className={`h-7 px-2.5 rounded-full border text-[11px] font-semibold tabular-nums transition-colors ${
                      isSpeedMenuOpen || playbackSpeed !== 1
                        ? 'border-white bg-white text-black'
                        : 'border-[#555555] bg-black text-white hover:border-white/60'
                    }`}
                  >
                    {playbackSpeed}x
                  </button>

                  {isSpeedMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Playback speed options"
                      className="absolute bottom-9 right-9 z-40 rounded-xl bg-[#0A0A0A] border border-[#555555] p-1 flex items-center gap-1"
                    >
                      {SPEED_OPTIONS.map((spd) => {
                        const isSelected = playbackSpeed === spd;
                        return (
                          <button
                            key={spd}
                            type="button"
                            role="menuitemradio"
                            aria-checked={isSelected}
                            onClick={() => {
                              setPlaybackSpeed(spd);
                              setIsSpeedMenuOpen(false);
                              scheduleAutoHide();
                            }}
                            className={`px-2 py-1 rounded-lg text-[11px] font-semibold tabular-nums transition-colors ${
                              isSelected
                                ? 'bg-white text-black'
                                : 'text-white hover:bg-white/10'
                            }`}
                          >
                            {spd}x
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Fullscreen / Landscape Toggle */}
                  <button
                    type="button"
                    onClick={handleToggleFullscreenOrientation}
                    aria-label={
                      isFullscreen || isLandscapeRotated
                        ? 'Exit landscape fullscreen'
                        : 'Enter landscape fullscreen'
                    }
                    className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors ${
                      isFullscreen || isLandscapeRotated
                        ? 'border-white bg-white text-black'
                        : 'border-[#555555] bg-black text-white hover:border-white/60'
                    }`}
                  >
                    {isFullscreen || isLandscapeRotated ? (
                      <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Transient Feedback Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.16 }}
            className="absolute bottom-[156px] min-[420px]:bottom-[172px] left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#111111] border border-[#555555] text-[12px] font-medium text-white whitespace-nowrap pointer-events-none"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reuse Existing Shared Floating Action Capsule (Edit, Share, Favourite, Delete) */}
      <FloatingActionCapsule
        mode="viewer"
        actions={capsuleActions}
        visible={controlsVisible}
        ariaLabel="Video actions"
      />

      {/* Video Editor Placeholder Modal (decoupled from Photo Editor) */}
      <AnimatePresence>
        {isEditPlaceholderOpen && (
          <div
            className="fixed inset-0 z-[70] flex items-end justify-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="video-editor-placeholder-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsEditPlaceholderOpen(false)}
              className="fixed inset-0 bg-black/75 backdrop-blur-[2px]"
            />
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
              animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full bg-black border-t border-x border-[#555555] rounded-t-[28px] px-4 pt-3 pb-6 shadow-2xl"
              style={{
                paddingBottom: 'max(22px, env(safe-area-inset-bottom))',
              }}
            >
              <div
                className="w-10 h-1 rounded-full bg-white/30 mx-auto mb-3.5"
                aria-hidden="true"
              />
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-full border border-[#555555] flex items-center justify-center text-white shrink-0">
                    <Film className="w-5 h-5" strokeWidth={1.75} />
                  </span>
                  <div>
                    <h2
                      id="video-editor-placeholder-title"
                      className="text-[16px] font-semibold text-white"
                    >
                      Video Editor
                    </h2>
                    <p className="mt-1 text-[13px] leading-[1.45] text-[#A0A0A0]">
                      Non-destructive video trimming, frame extraction, and audio
                      controls are planned for a future update.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditPlaceholderOpen(false)}
                  aria-label="Close video editor notice"
                  className="w-8 h-8 rounded-full border border-[#555555] flex items-center justify-center text-white shrink-0"
                >
                  <X className="w-4 h-4" strokeWidth={1.9} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsEditPlaceholderOpen(false)}
                className="mt-5 w-full min-h-[44px] rounded-full bg-white text-black text-[13px] font-semibold active:scale-[0.985] transition-transform"
              >
                Got it
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Secondary Flows (Albums, Rename, Details, Vault, Delete) */}
      <AnimatePresence>
        {modalMode && (
          <ViewerSecondaryModals
            mode={modalMode}
            item={currentItem}
            dimensions={videoDimensions}
            durationLabel={duration > 0 ? formatMediaTime(duration) : undefined}
            albums={albums}
            onClose={() => setModalMode(null)}
            onCopyToAlbum={(albumName) => {
              onCopyToAlbum(currentItem, albumName);
              showToast(`Copied to ${albumName}`);
            }}
            onMoveToAlbum={(albumName) => {
              onUpdateVideo(currentItem.id, { albumName });
              showToast(`Moved to ${albumName}`);
            }}
            onCreateAlbum={onCreateAlbum}
            onRename={(newFullName) => {
              onUpdateVideo(currentItem.id, { name: newFullName });
              showToast('Renamed video');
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
