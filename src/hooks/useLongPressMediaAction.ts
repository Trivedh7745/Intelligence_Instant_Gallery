import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import type { ImportedMediaItem } from '../types/navigation';

const LONG_PRESS_THRESHOLD_MS = 600;
const MOVE_TOLERANCE_PX = 10;

export function useLongPressMediaAction(items: ImportedMediaItem[]) {
  const [pressingItemId, setPressingItemId] = useState<string | null>(null);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteItems, setConfirmDeleteItems] = useState<
    ImportedMediaItem[] | null
  >(null);

  const holdTimerRef = useRef<number | null>(null);
  const clearSuppressedTimerRef = useRef<number | null>(null);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pressedTargetRectRef = useRef<DOMRect | null>(null);
  const longPressTriggeredRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const isSelectionModeRef = useRef(isSelectionMode);
  isSelectionModeRef.current = isSelectionMode;

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const clearSuppressedTimer = useCallback(() => {
    if (clearSuppressedTimerRef.current !== null) {
      window.clearTimeout(clearSuppressedTimerRef.current);
      clearSuppressedTimerRef.current = null;
    }
  }, []);

  const scheduleSuppressReset = useCallback(() => {
    clearSuppressedTimer();
    clearSuppressedTimerRef.current = window.setTimeout(() => {
      clearSuppressedTimerRef.current = null;
      suppressNextClickRef.current = false;
    }, 350);
  }, [clearSuppressedTimer]);

  const cancelPendingPress = useCallback(
    (suppressClick = false) => {
      clearHoldTimer();
      activePointerIdRef.current = null;
      startPointRef.current = null;
      pressedTargetRectRef.current = null;
      setPressingItemId(null);
      if (suppressClick) {
        suppressNextClickRef.current = true;
        scheduleSuppressReset();
      }
    },
    [clearHoldTimer, scheduleSuppressReset]
  );

  // Cancel active long-press timer immediately if user starts scrolling
  useEffect(() => {
    if (!pressingItemId) return;
    const handleAnyScroll = () => {
      if (!longPressTriggeredRef.current) {
        cancelPendingPress(true);
      }
    };
    window.addEventListener('scroll', handleAnyScroll, true);
    return () => {
      window.removeEventListener('scroll', handleAnyScroll, true);
    };
  }, [cancelPendingPress, pressingItemId]);

  // Prune any selected IDs that no longer exist in items
  useEffect(() => {
    const validIds = new Set(items.map((item) => item.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    if (items.length === 0 && isSelectionModeRef.current) {
      setIsSelectionMode(false);
      setConfirmDeleteItems(null);
    }
  }, [items]);

  // Cleanup all timers on unmount
  useEffect(() => {
    return () => {
      clearHoldTimer();
      clearSuppressedTimer();
    };
  }, [clearHoldTimer, clearSuppressedTimer]);

  const toggleSelectId = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const selectAllIds = useCallback((targetIds: string[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of targetIds) {
        next.add(id);
      }
      return next;
    });
  }, []);

  const deselectAll = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const exitSelectionMode = useCallback(() => {
    clearHoldTimer();
    clearSuppressedTimer();
    activePointerIdRef.current = null;
    startPointRef.current = null;
    pressedTargetRectRef.current = null;
    longPressTriggeredRef.current = false;
    suppressNextClickRef.current = false;
    setPressingItemId(null);
    setSelectedIds(new Set());
    setConfirmDeleteItems(null);
    setIsSelectionMode(false);
  }, [clearHoldTimer, clearSuppressedTimer]);

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.has(item.id)),
    [items, selectedIds]
  );

  const openBulkDeleteConfirm = useCallback(() => {
    const toDelete = items.filter((item) => selectedIds.has(item.id));
    if (toDelete.length === 0) return;
    setConfirmDeleteItems(toDelete);
  }, [items, selectedIds]);

  const applyDeletedIds = useCallback((deletedIds: string[]) => {
    if (deletedIds.length === 0) return;
    const deletedSet = new Set(deletedIds);
    setSelectedIds((prev) => {
      const next = new Set<string>();
      for (const id of prev) {
        if (!deletedSet.has(id)) {
          next.add(id);
        }
      }
      if (next.size === 0) {
        setIsSelectionMode(false);
      }
      return next;
    });
  }, []);

  const getItemGestureProps = useCallback(
    (item: ImportedMediaItem) => ({
      'data-longpress-id': item.id,
      onContextMenu: (e: React.SyntheticEvent) => {
        e.preventDefault();
      },
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        // When selection mode is already active, taps toggle selection directly without long-press delay
        if (isSelectionModeRef.current) return;

        const target = e.target as HTMLElement | null;
        if (target?.closest('[role="checkbox"]')) return;

        clearHoldTimer();
        clearSuppressedTimer();

        activePointerIdRef.current = e.pointerId;
        startPointRef.current = { x: e.clientX, y: e.clientY };
        pressedTargetRectRef.current = e.currentTarget.getBoundingClientRect();
        longPressTriggeredRef.current = false;
        suppressNextClickRef.current = false;
        setPressingItemId(item.id);

        holdTimerRef.current = window.setTimeout(() => {
          holdTimerRef.current = null;
          longPressTriggeredRef.current = true;
          suppressNextClickRef.current = true;
          setPressingItemId(null);
          setIsSelectionMode(true);
          setSelectedIds((prev) => {
            const next = new Set(prev);
            next.add(item.id);
            return next;
          });
        }, LONG_PRESS_THRESHOLD_MS);
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        if (activePointerIdRef.current !== e.pointerId) return;
        if (longPressTriggeredRef.current) return;

        const start = startPointRef.current;
        if (start) {
          const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
          if (dist > MOVE_TOLERANCE_PX) {
            cancelPendingPress(true);
            return;
          }
        }

        const rect = pressedTargetRectRef.current;
        if (
          rect &&
          (e.clientX < rect.left ||
            e.clientX > rect.right ||
            e.clientY < rect.top ||
            e.clientY > rect.bottom)
        ) {
          cancelPendingPress(true);
        }
      },
      onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
        if (activePointerIdRef.current !== e.pointerId) return;
        if (!longPressTriggeredRef.current) {
          cancelPendingPress(false);
        }
      },
      onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
        if (activePointerIdRef.current !== e.pointerId) return;
        if (!longPressTriggeredRef.current) {
          cancelPendingPress(true);
        } else {
          setPressingItemId(null);
          activePointerIdRef.current = null;
          scheduleSuppressReset();
        }
      },
      onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
        if (activePointerIdRef.current !== e.pointerId) return;
        clearHoldTimer();
        activePointerIdRef.current = null;
        startPointRef.current = null;
        pressedTargetRectRef.current = null;
        setPressingItemId(null);

        if (longPressTriggeredRef.current) {
          suppressNextClickRef.current = true;
          scheduleSuppressReset();
        }
      },
    }),
    [cancelPendingPress, clearHoldTimer, clearSuppressedTimer, scheduleSuppressReset]
  );

  const consumeSuppressedClick = useCallback((): boolean => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      clearSuppressedTimer();
      return true;
    }
    return false;
  }, [clearSuppressedTimer]);

  return {
    pressingItemId,
    isSelectionMode,
    selectedIds,
    selectedCount: selectedIds.size,
    selectedItems,
    confirmDeleteItems,
    setConfirmDeleteItems,
    getItemGestureProps,
    consumeSuppressedClick,
    toggleSelectId,
    selectAllIds,
    deselectAll,
    exitSelectionMode,
    openBulkDeleteConfirm,
    applyDeletedIds,
  };
}
