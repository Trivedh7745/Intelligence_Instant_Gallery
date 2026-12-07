import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

export interface DocumentZoomPanHandle {
  setScale: (targetScale: number) => void;
  resetView: () => void;
  scrollToElement: (selector: string) => void;
}

interface DocumentZoomPanStageProps {
  children: React.ReactNode;
  layoutMode?: 'fit-width' | 'intrinsic' | 'exact';
  centerVertically?: boolean;
  minScale?: number;
  pinchMinScale?: number;
  maxScale?: number;
  doubleTapScale?: number;
  allowHorizontalScrollAtRest?: boolean;
  resetKey?: string | number;
  onViewportResize?: (size: { width: number; height: number }) => void;
  onSettledScaleChange?: (scale: number) => void;
  onHorizontalSwipeAtRest?: (direction: 'prev' | 'next') => void;
  onScroll?: (viewportEl: HTMLDivElement) => void;
  className?: string;
}

interface PinchAnchor {
  startDist: number;
  startScale: number;
  docX: number;
  docY: number;
  layoutLeft0: number;
  layoutTop0: number;
  lastMidX: number;
  lastMidY: number;
}

const INTERACTIVE_SELECTOR =
  'button, a, input, select, textarea, audio, video, [role="button"]';
const DOUBLE_TAP_MAX_DELAY_MS = 280;
const DOUBLE_TAP_MAX_DIST_PX = 38;

function getTouchDistance(touches: TouchList | React.TouchList): number {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

function getTouchMidpoint(
  touches: TouchList | React.TouchList,
  viewportRect: DOMRect
): { x: number; y: number } {
  return {
    x: (touches[0].clientX + touches[1].clientX) / 2 - viewportRect.left,
    y: (touches[0].clientY + touches[1].clientY) / 2 - viewportRect.top,
  };
}

function clampValue(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export const DocumentZoomPanStage = React.forwardRef<
  DocumentZoomPanHandle,
  DocumentZoomPanStageProps
>(
  (
    {
      children,
      layoutMode = 'fit-width',
      centerVertically = false,
      minScale = 1,
      pinchMinScale = 1,
      maxScale = 4,
      doubleTapScale = 2,
      allowHorizontalScrollAtRest = false,
      resetKey,
      onViewportResize,
      onSettledScaleChange,
      onHorizontalSwipeAtRest,
      onScroll,
      className = '',
    },
    ref
  ) => {
    const viewportRef = useRef<HTMLDivElement | null>(null);
    const layoutBoxRef = useRef<HTMLDivElement | null>(null);
    const contentRef = useRef<HTMLDivElement | null>(null);

    const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
    const [contentSize, setContentSize] = useState({ width: 0, height: 0 });
    const [commitState, setCommitState] = useState({ scale: 1, tick: 0 });
    const [isGesturing, setIsGesturing] = useState(false);
    const [isMouseDragging, setIsMouseDragging] = useState(false);

    const settledScale = commitState.scale;
    const isZoomed = settledScale > 1.02;

    const viewportSizeRef = useRef(viewportSize);
    viewportSizeRef.current = viewportSize;
    const contentSizeRef = useRef(contentSize);
    contentSizeRef.current = contentSize;
    const settledScaleRef = useRef(settledScale);
    settledScaleRef.current = settledScale;

    const liveScaleRef = useRef(1);
    const liveTxRef = useRef(0);
    const liveTyRef = useRef(0);

    const activeTouchGestureRef = useRef<
      'none' | 'tap-or-scroll' | 'pinch' | 'post-pinch-pan'
    >('none');
    const pinchAnchorRef = useRef<PinchAnchor | null>(null);
    const pinchOccurredRef = useRef(false);
    const lastPinchEndTimeRef = useRef(0);
    const lastTouchTimeRef = useRef(0);

    const singleTouchStartRef = useRef({
      x: 0,
      y: 0,
      t: 0,
      moved: false,
      targetInteractive: false,
    });
    const lastTapRef = useRef<{ x: number; y: number; t: number } | null>(null);
    const postPinchPanRef = useRef({
      clientX: 0,
      clientY: 0,
      startLeft: 0,
      startTop: 0,
      layoutLeft0: 0,
      layoutTop0: 0,
    });

    const pendingScrollCommitRef = useRef<{
      scrollLeft: number;
      scrollTop: number;
    } | null>(null);
    const animFrameRef = useRef<number | null>(null);
    const mouseDragCleanupRef = useRef<(() => void) | null>(null);

    const onViewportResizeRef = useRef(onViewportResize);
    onViewportResizeRef.current = onViewportResize;
    const onSettledScaleChangeRef = useRef(onSettledScaleChange);
    onSettledScaleChangeRef.current = onSettledScaleChange;
    const onHorizontalSwipeRef = useRef(onHorizontalSwipeAtRest);
    onHorizontalSwipeRef.current = onHorizontalSwipeAtRest;
    const onScrollRef = useRef(onScroll);
    onScrollRef.current = onScroll;

    const cancelAnimation = useCallback(() => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    }, []);

    const getBoundsForScale = useCallback(
      (scale: number) => {
        const { width: vw, height: vh } = viewportSizeRef.current;
        const { width: cw, height: ch } = contentSizeRef.current;
        const sw = cw * scale;
        const sh = ch * scale;

        let minLeft: number;
        let maxLeft: number;
        if (sw <= vw || vw <= 0) {
          const centeredX = (vw - sw) / 2;
          minLeft = centeredX;
          maxLeft = centeredX;
        } else {
          minLeft = vw - sw;
          maxLeft = 0;
        }

        let minTop: number;
        let maxTop: number;
        if (sh <= vh || vh <= 0) {
          const centeredY = centerVertically ? (vh - sh) / 2 : 0;
          minTop = centeredY;
          maxTop = centeredY;
        } else {
          minTop = vh - sh;
          maxTop = 0;
        }

        return { minLeft, maxLeft, minTop, maxTop };
      },
      [centerVertically]
    );

    const applyLiveTransform = useCallback(
      (tx: number, ty: number, scale: number) => {
        const el = contentRef.current;
        if (!el) return;
        el.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
      },
      []
    );

    const commitScaleAndPosition = useCallback(
      (
        targetScale: number,
        targetLeft: number,
        targetTop: number,
        clampMin: number = minScale
      ) => {
        const clampedScale =
          Math.abs(targetScale - 1) <= 0.03
            ? 1
            : clampValue(targetScale, clampMin, maxScale);
        const bounds = getBoundsForScale(clampedScale);
        const clampedLeft = clampValue(targetLeft, bounds.minLeft, bounds.maxLeft);
        const clampedTop = clampValue(targetTop, bounds.minTop, bounds.maxTop);

        pendingScrollCommitRef.current = {
          scrollLeft: Math.max(0, -clampedLeft),
          scrollTop: Math.max(0, -clampedTop),
        };
        setIsGesturing(false);
        setCommitState((prev) => ({
          scale: clampedScale,
          tick: prev.tick + 1,
        }));
      },
      [getBoundsForScale, maxScale, minScale]
    );

    const animateToScaleAndPoint = useCallback(
      (
        targetScale: number,
        focalClientX: number,
        focalClientY: number,
        clampMin: number = minScale
      ) => {
        const vp = viewportRef.current;
        const layoutEl = layoutBoxRef.current;
        if (!vp || !layoutEl) return;

        cancelAnimation();
        const vpRect = vp.getBoundingClientRect();
        const layoutRect = layoutEl.getBoundingClientRect();
        const layoutLeft0 = layoutRect.left - vpRect.left;
        const layoutTop0 = layoutRect.top - vpRect.top;

        const currentScale = liveScaleRef.current;
        const currentLeft = layoutLeft0 + liveTxRef.current;
        const currentTop = layoutTop0 + liveTyRef.current;

        const clampedScale =
          Math.abs(targetScale - 1) <= 0.03
            ? 1
            : clampValue(targetScale, clampMin, maxScale);

        const vx = focalClientX - vpRect.left;
        const vy = focalClientY - vpRect.top;
        const docX = (vx - currentLeft) / Math.max(0.1, currentScale);
        const docY = (vy - currentTop) / Math.max(0.1, currentScale);

        const bounds = getBoundsForScale(clampedScale);
        const targetLeft = clampValue(
          vx - docX * clampedScale,
          bounds.minLeft,
          bounds.maxLeft
        );
        const targetTop = clampValue(
          vy - docY * clampedScale,
          bounds.minTop,
          bounds.maxTop
        );

        const endTx = targetLeft - layoutLeft0;
        const endTy = targetTop - layoutTop0;
        const startScale = currentScale;
        const startTx = liveTxRef.current;
        const startTy = liveTyRef.current;

        if (
          Math.abs(clampedScale - startScale) < 0.01 &&
          Math.abs(endTx - startTx) < 2 &&
          Math.abs(endTy - startTy) < 2
        ) {
          commitScaleAndPosition(clampedScale, targetLeft, targetTop, clampMin);
          return;
        }

        setIsGesturing(true);
        const startTime = performance.now();
        const durationMs = 210;

        const step = (now: number) => {
          const progress = Math.min(1, (now - startTime) / durationMs);
          const eased = 1 - Math.pow(1 - progress, 3);
          const s = startScale + (clampedScale - startScale) * eased;
          const tx = startTx + (endTx - startTx) * eased;
          const ty = startTy + (endTy - startTy) * eased;

          liveScaleRef.current = s;
          liveTxRef.current = tx;
          liveTyRef.current = ty;
          applyLiveTransform(tx, ty, s);

          if (progress < 1) {
            animFrameRef.current = requestAnimationFrame(step);
          } else {
            animFrameRef.current = null;
            commitScaleAndPosition(clampedScale, targetLeft, targetTop, clampMin);
          }
        };

        animFrameRef.current = requestAnimationFrame(step);
      },
      [
        applyLiveTransform,
        cancelAnimation,
        commitScaleAndPosition,
        getBoundsForScale,
        maxScale,
        minScale,
      ]
    );

    const toggleDoubleTapAt = useCallback(
      (clientX: number, clientY: number) => {
        const current = liveScaleRef.current;
        const nextScale = current > 1.05 ? 1 : doubleTapScale;
        animateToScaleAndPoint(nextScale, clientX, clientY, 1);
      },
      [animateToScaleAndPoint, doubleTapScale]
    );

    const resetView = useCallback(() => {
      cancelAnimation();
      activeTouchGestureRef.current = 'none';
      pinchAnchorRef.current = null;
      pinchOccurredRef.current = false;
      liveScaleRef.current = 1;
      liveTxRef.current = 0;
      liveTyRef.current = 0;
      pendingScrollCommitRef.current = { scrollLeft: 0, scrollTop: 0 };
      setIsGesturing(false);
      setCommitState((prev) => ({ scale: 1, tick: prev.tick + 1 }));
    }, [cancelAnimation]);

    useImperativeHandle(
      ref,
      () => ({
        setScale: (targetScale: number) => {
          const vp = viewportRef.current;
          if (!vp) return;
          const rect = vp.getBoundingClientRect();
          animateToScaleAndPoint(
            targetScale,
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
            minScale
          );
        },
        resetView,
        scrollToElement: (selector: string) => {
          const vp = viewportRef.current;
          if (!vp) return;
          const node = vp.querySelector<HTMLElement>(selector);
          if (!node) return;
          const vpRect = vp.getBoundingClientRect();
          const nodeRect = node.getBoundingClientRect();
          const targetTop = Math.max(0, vp.scrollTop + (nodeRect.top - vpRect.top) - 12);
          const centeredScrollLeft = Math.max(
            0,
            (vp.scrollWidth - vp.clientWidth) / 2
          );
          vp.scrollTo({
            top: targetTop,
            left: centeredScrollLeft,
            behavior: 'smooth',
          });
        },
      }),
      [animateToScaleAndPoint, minScale, resetView]
    );

    const prevResetKeyRef = useRef(resetKey);
    useEffect(() => {
      if (prevResetKeyRef.current !== resetKey) {
        prevResetKeyRef.current = resetKey;
        resetView();
      }
    }, [resetKey, resetView]);

    // Observe viewport and unscaled content size
    useEffect(() => {
      const vp = viewportRef.current;
      const content = contentRef.current;
      if (!vp || !content) return;

      const updateViewport = () => {
        const w = vp.clientWidth;
        const h = vp.clientHeight;
        if (w > 0 && h > 0) {
          setViewportSize((prev) =>
            prev.width === w && prev.height === h ? prev : { width: w, height: h }
          );
          onViewportResizeRef.current?.({ width: w, height: h });
        }
      };

      const updateContent = () => {
        const w = content.offsetWidth;
        const h = content.offsetHeight;
        if (w > 0 && h > 0) {
          setContentSize((prev) =>
            prev.width === w && prev.height === h ? prev : { width: w, height: h }
          );
        }
      };

      updateViewport();
      updateContent();

      if (typeof ResizeObserver !== 'undefined') {
        const vpObserver = new ResizeObserver(updateViewport);
        const contentObserver = new ResizeObserver(updateContent);
        vpObserver.observe(vp);
        contentObserver.observe(content);
        return () => {
          vpObserver.disconnect();
          contentObserver.disconnect();
        };
      }
    }, []);

    useLayoutEffect(() => {
      const vp = viewportRef.current;
      const content = contentRef.current;
      liveScaleRef.current = settledScale;
      liveTxRef.current = 0;
      liveTyRef.current = 0;

      if (content) {
        content.style.transform =
          Math.abs(settledScale - 1) < 0.001
            ? 'none'
            : `translate3d(0px, 0px, 0) scale(${settledScale})`;
      }

      if (vp && pendingScrollCommitRef.current) {
        const { scrollLeft, scrollTop } = pendingScrollCommitRef.current;
        pendingScrollCommitRef.current = null;
        vp.scrollLeft = scrollLeft;
        vp.scrollTop = scrollTop;
      }

      onSettledScaleChangeRef.current?.(settledScale);
    }, [commitState, settledScale]);

    const beginPinchAnchor = useCallback(
      (touches: TouchList | React.TouchList) => {
        const vp = viewportRef.current;
        const layoutBox = layoutBoxRef.current;
        if (!vp || !layoutBox || touches.length < 2) return;

        cancelAnimation();
        const vpRect = vp.getBoundingClientRect();
        const layoutRect = layoutBox.getBoundingClientRect();
        const layoutLeft0 = layoutRect.left - vpRect.left;
        const layoutTop0 = layoutRect.top - vpRect.top;
        const mid = getTouchMidpoint(touches, vpRect);
        const currentScale = liveScaleRef.current;
        const contentLeft0 = layoutLeft0 + liveTxRef.current;
        const contentTop0 = layoutTop0 + liveTyRef.current;

        pinchAnchorRef.current = {
          startDist: Math.max(12, getTouchDistance(touches)),
          startScale: currentScale,
          docX: (mid.x - contentLeft0) / Math.max(0.1, currentScale),
          docY: (mid.y - contentTop0) / Math.max(0.1, currentScale),
          layoutLeft0,
          layoutTop0,
          lastMidX: mid.x,
          lastMidY: mid.y,
        };

        activeTouchGestureRef.current = 'pinch';
        pinchOccurredRef.current = true;
        setIsGesturing(true);
      },
      [cancelAnimation]
    );

    const finishActivePinchOrPan = useCallback(() => {
      cancelAnimation();
      const vpEl = viewportRef.current;
      const layoutEl = layoutBoxRef.current;
      if (!vpEl || !layoutEl) {
        activeTouchGestureRef.current = 'none';
        setIsGesturing(false);
        return;
      }

      const layoutRect = layoutEl.getBoundingClientRect();
      const vpRect = vpEl.getBoundingClientRect();
      const currentLeft = layoutRect.left - vpRect.left + liveTxRef.current;
      const currentTop = layoutRect.top - vpRect.top + liveTyRef.current;
      const currentScale = liveScaleRef.current;

      const targetScale =
        currentScale <= pinchMinScale + 0.03
          ? pinchMinScale
          : clampValue(currentScale, pinchMinScale, maxScale);

      const anchor = pinchAnchorRef.current;
      let targetLeft = currentLeft;
      let targetTop = currentTop;
      if (anchor && Math.abs(targetScale - currentScale) > 0.005) {
        targetLeft = anchor.lastMidX - anchor.docX * targetScale;
        targetTop = anchor.lastMidY - anchor.docY * targetScale;
      }

      const bounds = getBoundsForScale(targetScale);
      targetLeft = clampValue(targetLeft, bounds.minLeft, bounds.maxLeft);
      targetTop = clampValue(targetTop, bounds.minTop, bounds.maxTop);

      activeTouchGestureRef.current = 'none';
      pinchAnchorRef.current = null;
      lastPinchEndTimeRef.current = Date.now();

      const needsSnap =
        Math.abs(targetScale - currentScale) > 0.015 ||
        Math.abs(targetLeft - currentLeft) > 3 ||
        Math.abs(targetTop - currentTop) > 3;

      if (!needsSnap) {
        commitScaleAndPosition(targetScale, targetLeft, targetTop, pinchMinScale);
        return;
      }

      const startScale = currentScale;
      const startTx = liveTxRef.current;
      const startTy = liveTyRef.current;
      const endTx = targetLeft - (layoutRect.left - vpRect.left);
      const endTy = targetTop - (layoutRect.top - vpRect.top);
      const startTime = performance.now();
      const durationMs = 170;

      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - progress, 3);
        const s = startScale + (targetScale - startScale) * eased;
        const tx = startTx + (endTx - startTx) * eased;
        const ty = startTy + (endTy - startTy) * eased;

        liveScaleRef.current = s;
        liveTxRef.current = tx;
        liveTyRef.current = ty;
        applyLiveTransform(tx, ty, s);

        if (progress < 1) {
          animFrameRef.current = requestAnimationFrame(step);
        } else {
          animFrameRef.current = null;
          commitScaleAndPosition(
            targetScale,
            targetLeft,
            targetTop,
            pinchMinScale
          );
        }
      };

      animFrameRef.current = requestAnimationFrame(step);
    }, [
      applyLiveTransform,
      cancelAnimation,
      commitScaleAndPosition,
      getBoundsForScale,
      maxScale,
      pinchMinScale,
    ]);

    useEffect(() => {
      const vp = viewportRef.current;
      if (!vp) return;

      const handleNativeTouchMove = (e: TouchEvent) => {
        if (
          e.touches.length >= 2 ||
          activeTouchGestureRef.current === 'pinch' ||
          activeTouchGestureRef.current === 'post-pinch-pan'
        ) {
          e.preventDefault();
        }
      };

      const handleWheel = (e: WheelEvent) => {
        if (!e.ctrlKey) return;
        e.preventDefault();
        const layoutEl = layoutBoxRef.current;
        if (!layoutEl) return;

        cancelAnimation();
        const vpRect = vp.getBoundingClientRect();
        const layoutRect = layoutEl.getBoundingClientRect();
        const prevScale = settledScaleRef.current;
        const factor = Math.exp(-e.deltaY * 0.008);
        const rawNext = prevScale * factor;
        const nextScale =
          Math.abs(rawNext - 1) <= 0.02
            ? 1
            : clampValue(rawNext, minScale, maxScale);

        const vx = e.clientX - vpRect.left;
        const vy = e.clientY - vpRect.top;
        const docX =
          (vx - (layoutRect.left - vpRect.left)) / Math.max(0.1, prevScale);
        const docY =
          (vy - (layoutRect.top - vpRect.top)) / Math.max(0.1, prevScale);

        commitScaleAndPosition(
          nextScale,
          vx - docX * nextScale,
          vy - docY * nextScale,
          minScale
        );
      };

      const preventGesture = (e: Event) => e.preventDefault();

      const handleWindowBlur = () => {
        if (
          activeTouchGestureRef.current === 'pinch' ||
          activeTouchGestureRef.current === 'post-pinch-pan'
        ) {
          finishActivePinchOrPan();
        }
      };

      vp.addEventListener('touchmove', handleNativeTouchMove, { passive: false });
      vp.addEventListener('wheel', handleWheel, { passive: false });
      vp.addEventListener('gesturestart', preventGesture, { passive: false });
      vp.addEventListener('gesturechange', preventGesture, { passive: false });
      vp.addEventListener('gestureend', preventGesture, { passive: false });
      window.addEventListener('blur', handleWindowBlur);

      return () => {
        vp.removeEventListener('touchmove', handleNativeTouchMove);
        vp.removeEventListener('wheel', handleWheel);
        vp.removeEventListener('gesturestart', preventGesture);
        vp.removeEventListener('gesturechange', preventGesture);
        vp.removeEventListener('gestureend', preventGesture);
        window.removeEventListener('blur', handleWindowBlur);
      };
    }, [
      cancelAnimation,
      commitScaleAndPosition,
      finishActivePinchOrPan,
      maxScale,
      minScale,
    ]);

    useEffect(() => {
      return () => {
        cancelAnimation();
        mouseDragCleanupRef.current?.();
      };
    }, [cancelAnimation]);

    // Mouse hover/drag-to-pan (never interferes with touch or interactive controls)
    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest(INTERACTIVE_SELECTOR)) return;

      const vp = viewportRef.current;
      if (!vp) return;

      mouseDragCleanupRef.current?.();

      const startX = e.clientX;
      const startY = e.clientY;
      const startScrollLeft = vp.scrollLeft;
      const startScrollTop = vp.scrollTop;
      let hasDragged = false;

      setIsMouseDragging(true);

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        if (!hasDragged && Math.hypot(dx, dy) > 3) {
          hasDragged = true;
        }
        if (hasDragged) {
          vp.scrollLeft = startScrollLeft - dx;
          vp.scrollTop = startScrollTop - dy;
        }
      };

      const endMouseDrag = () => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', endMouseDrag);
        window.removeEventListener('pointercancel', endMouseDrag);
        window.removeEventListener('blur', endMouseDrag);
        mouseDragCleanupRef.current = null;
        setIsMouseDragging(false);
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', endMouseDrag);
      window.addEventListener('pointercancel', endMouseDrag);
      window.addEventListener('blur', endMouseDrag);
      mouseDragCleanupRef.current = endMouseDrag;
    };

    const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
      if (Date.now() - lastTouchTimeRef.current < 500) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest(INTERACTIVE_SELECTOR)) return;
      toggleDoubleTapAt(e.clientX, e.clientY);
    };

    const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
      lastTouchTimeRef.current = Date.now();
      if (e.touches.length >= 2) {
        lastTapRef.current = null;
        beginPinchAnchor(e.touches);
        return;
      }

      if (e.touches.length === 1) {
        if (animFrameRef.current !== null) {
          cancelAnimation();
        }
        const target = e.target as HTMLElement | null;
        pinchOccurredRef.current = false;
        activeTouchGestureRef.current = 'tap-or-scroll';
        singleTouchStartRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          t: performance.now(),
          moved: false,
          targetInteractive: Boolean(target?.closest(INTERACTIVE_SELECTOR)),
        };
      }
    };

    const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
      lastTouchTimeRef.current = Date.now();
      const vp = viewportRef.current;
      if (!vp) return;

      if (e.touches.length >= 2) {
        if (
          activeTouchGestureRef.current !== 'pinch' ||
          !pinchAnchorRef.current
        ) {
          beginPinchAnchor(e.touches);
          return;
        }

        const anchor = pinchAnchorRef.current;
        const vpRect = vp.getBoundingClientRect();
        const dist = getTouchDistance(e.touches);
        const rawScale = anchor.startScale * (dist / anchor.startDist);

        let nextScale = rawScale;
        if (rawScale < pinchMinScale) {
          nextScale = Math.max(
            Math.max(0.7, pinchMinScale - 0.14),
            pinchMinScale - (pinchMinScale - rawScale) * 0.35
          );
        } else if (rawScale > maxScale) {
          nextScale = Math.min(
            maxScale + 0.55,
            maxScale + (rawScale - maxScale) * 0.25
          );
        }

        const mid = getTouchMidpoint(e.touches, vpRect);
        anchor.lastMidX = mid.x;
        anchor.lastMidY = mid.y;

        const bounds = getBoundsForScale(nextScale);
        const desiredLeft = clampValue(
          mid.x - anchor.docX * nextScale,
          bounds.minLeft,
          bounds.maxLeft
        );
        const desiredTop = clampValue(
          mid.y - anchor.docY * nextScale,
          bounds.minTop,
          bounds.maxTop
        );

        const tx = desiredLeft - anchor.layoutLeft0;
        const ty = desiredTop - anchor.layoutTop0;
        liveScaleRef.current = nextScale;
        liveTxRef.current = tx;
        liveTyRef.current = ty;
        applyLiveTransform(tx, ty, nextScale);
        return;
      }

      if (e.touches.length === 1) {
        if (activeTouchGestureRef.current === 'post-pinch-pan') {
          const dx = e.touches[0].clientX - postPinchPanRef.current.clientX;
          const dy = e.touches[0].clientY - postPinchPanRef.current.clientY;
          const scale = liveScaleRef.current;
          const bounds = getBoundsForScale(scale);
          const clampedLeft = clampValue(
            postPinchPanRef.current.startLeft + dx,
            bounds.minLeft,
            bounds.maxLeft
          );
          const clampedTop = clampValue(
            postPinchPanRef.current.startTop + dy,
            bounds.minTop,
            bounds.maxTop
          );

          const tx = clampedLeft - postPinchPanRef.current.layoutLeft0;
          const ty = clampedTop - postPinchPanRef.current.layoutTop0;
          liveTxRef.current = tx;
          liveTyRef.current = ty;
          applyLiveTransform(tx, ty, scale);
          return;
        }

        const dx = e.touches[0].clientX - singleTouchStartRef.current.x;
        const dy = e.touches[0].clientY - singleTouchStartRef.current.y;
        if (Math.hypot(dx, dy) > 10) {
          singleTouchStartRef.current.moved = true;
        }
      }
    };

    const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
      lastTouchTimeRef.current = Date.now();

      if (e.touches.length >= 2) {
        beginPinchAnchor(e.touches);
        return;
      }

      if (e.touches.length === 1) {
        if (activeTouchGestureRef.current === 'pinch') {
          const vp = viewportRef.current;
          const layoutEl = layoutBoxRef.current;
          if (vp && layoutEl) {
            const vpRect = vp.getBoundingClientRect();
            const layoutRect = layoutEl.getBoundingClientRect();
            const layoutLeft0 = layoutRect.left - vpRect.left;
            const layoutTop0 = layoutRect.top - vpRect.top;
            activeTouchGestureRef.current = 'post-pinch-pan';
            pinchAnchorRef.current = null;
            postPinchPanRef.current = {
              clientX: e.touches[0].clientX,
              clientY: e.touches[0].clientY,
              startLeft: layoutLeft0 + liveTxRef.current,
              startTop: layoutTop0 + liveTyRef.current,
              layoutLeft0,
              layoutTop0,
            };
          }
        }
        return;
      }

      // All fingers lifted
      if (
        activeTouchGestureRef.current === 'pinch' ||
        activeTouchGestureRef.current === 'post-pinch-pan'
      ) {
        finishActivePinchOrPan();
        return;
      }

      if (
        activeTouchGestureRef.current === 'tap-or-scroll' &&
        !pinchOccurredRef.current &&
        Date.now() - lastPinchEndTimeRef.current > 240 &&
        e.changedTouches.length > 0
      ) {
        const endTouch = e.changedTouches[0];
        const dx = endTouch.clientX - singleTouchStartRef.current.x;
        const dy = endTouch.clientY - singleTouchStartRef.current.y;
        const dt = performance.now() - singleTouchStartRef.current.t;

        if (
          !singleTouchStartRef.current.moved &&
          !singleTouchStartRef.current.targetInteractive &&
          Math.hypot(dx, dy) <= 12 &&
          dt < 320
        ) {
          const now = Date.now();
          const prevTap = lastTapRef.current;
          if (
            prevTap &&
            now - prevTap.t <= DOUBLE_TAP_MAX_DELAY_MS &&
            Math.hypot(endTouch.clientX - prevTap.x, endTouch.clientY - prevTap.y) <=
              DOUBLE_TAP_MAX_DIST_PX
          ) {
            lastTapRef.current = null;
            toggleDoubleTapAt(endTouch.clientX, endTouch.clientY);
          } else {
            lastTapRef.current = {
              x: endTouch.clientX,
              y: endTouch.clientY,
              t: now,
            };
          }
        } else if (
          settledScaleRef.current <= 1.02 &&
          onHorizontalSwipeRef.current &&
          dt < 650 &&
          Math.abs(dx) > 48 &&
          Math.abs(dx) > Math.abs(dy) * 1.25
        ) {
          lastTapRef.current = null;
          onHorizontalSwipeRef.current(dx < 0 ? 'next' : 'prev');
        }
      }

      activeTouchGestureRef.current = 'none';
      pinchOccurredRef.current = false;
    };

    const handleTouchCancel = () => {
      if (
        activeTouchGestureRef.current === 'pinch' ||
        activeTouchGestureRef.current === 'post-pinch-pan'
      ) {
        finishActivePinchOrPan();
      } else {
        activeTouchGestureRef.current = 'none';
        pinchOccurredRef.current = false;
      }
    };

    const hasMeasured =
      viewportSize.width > 0 &&
      viewportSize.height > 0 &&
      contentSize.width > 0 &&
      contentSize.height > 0;

    const scaledW = contentSize.width * settledScale;
    const scaledH = contentSize.height * settledScale;
    const isContentWider = hasMeasured && scaledW > viewportSize.width;
    const isContentTaller = hasMeasured && scaledH > viewportSize.height;

    const targetContentWidthStyle: React.CSSProperties = (() => {
      if (layoutMode === 'fit-width') {
        return {
          width: viewportSize.width > 0 ? `${viewportSize.width}px` : '100%',
        };
      }
      if (layoutMode === 'intrinsic') {
        return {
          width: 'max-content',
          minWidth: viewportSize.width > 0 ? `${viewportSize.width}px` : '100%',
        };
      }
      return { width: 'max-content' };
    })();

    const touchActionValue =
      isZoomed || allowHorizontalScrollAtRest ? 'pan-x pan-y' : 'pan-y';
    const cursorClass = isMouseDragging ? 'cursor-grabbing' : 'cursor-grab';

    return (
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onDoubleClick={handleDoubleClick}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        onScroll={(e) => onScrollRef.current?.(e.currentTarget)}
        className={`flex-1 min-h-0 overflow-auto no-scrollbar relative ${cursorClass} ${className}`}
        style={{
          touchAction: touchActionValue,
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain',
        }}
      >
        <div
          style={{
            minWidth: '100%',
            minHeight: '100%',
            width: hasMeasured
              ? `${Math.max(viewportSize.width, scaledW)}px`
              : '100%',
            height: hasMeasured
              ? `${Math.max(viewportSize.height, scaledH)}px`
              : undefined,
            display: 'flex',
            alignItems:
              centerVertically && !isContentTaller ? 'center' : 'flex-start',
            justifyContent: isContentWider ? 'flex-start' : 'center',
          }}
        >
          <div
            ref={layoutBoxRef}
            style={{
              width: hasMeasured ? `${scaledW}px` : '100%',
              height: hasMeasured ? `${scaledH}px` : undefined,
              position: 'relative',
              flexShrink: 0,
              display:
                hasMeasured || layoutMode === 'intrinsic' ? undefined : 'flex',
              justifyContent:
                hasMeasured || layoutMode === 'intrinsic' ? undefined : 'center',
            }}
          >
            <div
              ref={contentRef}
              style={{
                ...targetContentWidthStyle,
                transformOrigin: '0 0',
                willChange: isGesturing ? 'transform' : 'auto',
              }}
            >
              {children}
            </div>
          </div>
        </div>
      </div>
    );
  }
);

DocumentZoomPanStage.displayName = 'DocumentZoomPanStage';
