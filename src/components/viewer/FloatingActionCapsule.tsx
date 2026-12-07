import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { CapsuleActionItem, CapsuleMode } from '../../types/editor';

interface FloatingActionCapsuleProps {
  mode: CapsuleMode;
  actions: CapsuleActionItem[];
  visible?: boolean;
  ariaLabel?: string;
}

export const FloatingActionCapsule: React.FC<FloatingActionCapsuleProps> = ({
  mode,
  actions,
  visible = true,
  ariaLabel = 'Image actions',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const prevModeRef = useRef<CapsuleMode>(mode);
  const holdingIdRef = useRef<string | null>(null);
  const holdCallbacksRef = useRef<Map<string, (holding: boolean) => void>>(
    new Map()
  );

  useEffect(() => {
    prevModeRef.current = mode;
    // Ensure any active hold-to-compare state resets cleanly if mode changes
    if (holdingIdRef.current) {
      const cb = holdCallbacksRef.current.get(holdingIdRef.current);
      cb?.(false);
      holdingIdRef.current = null;
    }
  }, [mode]);

  useEffect(() => {
    const map = new Map<string, (holding: boolean) => void>();
    actions.forEach((a) => {
      if (a.holdToActivate && a.onHoldChange) {
        map.set(a.id, a.onHoldChange);
      }
    });
    holdCallbacksRef.current = map;
  }, [actions]);

  useEffect(() => {
    const releaseActiveHold = () => {
      if (holdingIdRef.current) {
        const cb = holdCallbacksRef.current.get(holdingIdRef.current);
        cb?.(false);
        holdingIdRef.current = null;
      }
    };
    window.addEventListener('pointerup', releaseActiveHold);
    window.addEventListener('pointercancel', releaseActiveHold);
    window.addEventListener('blur', releaseActiveHold);
    return () => {
      window.removeEventListener('pointerup', releaseActiveHold);
      window.removeEventListener('pointercancel', releaseActiveHold);
      window.removeEventListener('blur', releaseActiveHold);
    };
  }, []);

  const isModeTransition = prevModeRef.current !== mode;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="floating-action-capsule-shell"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.05 : 0.18 }}
          className="absolute bottom-0 inset-x-0 z-30 flex justify-center pointer-events-none px-4 pb-3 min-[420px]:pb-7"
        >
          {/* Stationary Outer Capsule Shell (dimensions & position stay rock-steady across all modes) */}
          <div
            role="toolbar"
            aria-label={ariaLabel}
            className="pointer-events-auto w-full max-w-[332px] h-[50px] rounded-full bg-[#0A0A0A] border border-[#555555] px-1.5 py-1 overflow-hidden flex items-center"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={mode}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        y: isModeTransition ? 6 : 0,
                      }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        y: -6,
                      }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0.06 }
                    : {
                        type: 'spring',
                        stiffness: 420,
                        damping: 34,
                        mass: 0.72,
                      }
                }
                className="w-full grid grid-cols-4 items-center divide-x divide-white/15"
              >
                {actions.map((action, index) => {
                  const Icon = action.icon;
                  const isFirst = index === 0;
                  const isLast = index === actions.length - 1;
                  const cornerClass = isFirst
                    ? 'rounded-l-full'
                    : isLast
                      ? 'rounded-r-full'
                      : '';

                  const startHold = () => {
                    if (action.disabled || !action.holdToActivate) return;
                    holdingIdRef.current = action.id;
                    action.onHoldChange?.(true);
                  };

                  const endHold = () => {
                    if (holdingIdRef.current === action.id) {
                      holdingIdRef.current = null;
                      action.onHoldChange?.(false);
                    }
                  };

                  return (
                    <button
                      key={action.id}
                      type="button"
                      disabled={action.disabled}
                      aria-label={action.ariaLabel || action.label}
                      aria-pressed={
                        action.active !== undefined ? action.active : undefined
                      }
                      onClick={() => {
                        if (action.disabled || action.holdToActivate) return;
                        action.onClick?.();
                      }}
                      onPointerDown={
                        action.holdToActivate ? startHold : undefined
                      }
                      onPointerUp={action.holdToActivate ? endHold : undefined}
                      onPointerLeave={
                        action.holdToActivate ? endHold : undefined
                      }
                      onPointerCancel={
                        action.holdToActivate ? endHold : undefined
                      }
                      onKeyDown={
                        action.holdToActivate
                          ? (e) => {
                              if (
                                (e.key === ' ' || e.key === 'Enter') &&
                                !e.repeat
                              ) {
                                e.preventDefault();
                                startHold();
                              }
                            }
                          : undefined
                      }
                      onKeyUp={
                        action.holdToActivate
                          ? (e) => {
                              if (e.key === ' ' || e.key === 'Enter') {
                                e.preventDefault();
                                endHold();
                              }
                            }
                          : undefined
                      }
                      className={`relative flex flex-col items-center justify-center min-h-[40px] py-0.5 ${cornerClass} touch-manipulation select-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                        action.disabled
                          ? 'opacity-35 cursor-not-allowed text-white/60'
                          : action.active && !action.filledIcon
                            ? 'bg-white text-black active:scale-[0.95]'
                            : 'text-white hover:bg-white/[0.06] active:scale-[0.95]'
                      }`}
                    >
                      <Icon
                        className={`w-[15px] h-[15px] transition-transform duration-150 ${
                          action.active && !action.filledIcon
                            ? 'text-black'
                            : 'text-white'
                        }`}
                        strokeWidth={1.85}
                        fill={action.filledIcon ? 'currentColor' : 'none'}
                        aria-hidden="true"
                      />
                      <span
                        className={`mt-0.5 text-[10px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap ${
                          action.active && !action.filledIcon
                            ? 'text-black font-semibold'
                            : 'text-white'
                        }`}
                      >
                        {action.label}
                      </span>
                    </button>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
