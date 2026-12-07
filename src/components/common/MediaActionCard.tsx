import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Heart, Trash2 } from 'lucide-react';

export type MediaActionCardState = 'wishlist' | 'delete' | 'transition';

interface MediaActionCardProps {
  mediaId: string;
  mediaName?: string;
  mode: MediaActionCardState;
  isWishlisted?: boolean;
  onToggleWishlist?: () => void;
  onRequestDelete?: () => void;
  animateFromWishlist?: boolean;
  ariaLabel?: string;
  className?: string;
}

export const MediaActionCard: React.FC<MediaActionCardProps> = ({
  mediaId,
  mediaName,
  mode,
  isWishlisted = false,
  onToggleWishlist,
  onRequestDelete,
  animateFromWishlist = false,
  ariaLabel,
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();

  const isDelete = mode === 'delete';
  const isTransition = mode === 'transition';

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDelete) {
      onRequestDelete?.();
    } else if (mode === 'wishlist') {
      onToggleWishlist?.();
    }
  };

  const resolvedAriaLabel =
    ariaLabel ||
    (isDelete
      ? mediaName
        ? `Delete ${mediaName}`
        : 'Delete selected item'
      : mediaName
        ? isWishlisted
          ? `Remove ${mediaName} from wishlist`
          : `Add ${mediaName} to wishlist`
        : isWishlisted
          ? 'Remove from wishlist'
          : 'Add to wishlist');

  const transitionConfig = prefersReducedMotion
    ? { duration: 0.01 }
    : { type: 'spring' as const, stiffness: 460, damping: 26 };

  return (
    <button
      type="button"
      data-testid="media-action-card"
      data-media-id={mediaId}
      data-action-mode={mode}
      onClick={handleClick}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      aria-pressed={mode === 'wishlist' ? isWishlisted : undefined}
      aria-label={resolvedAriaLabel}
      className={`pointer-events-auto relative w-10 h-10 rounded-full border flex items-center justify-center text-white active:scale-[0.94] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 shrink-0 ${
        isDelete
          ? 'border-white/80 bg-[#141414] hover:border-white'
          : 'border-[#555555] bg-[#0B0B0B] hover:border-white/70'
      } ${className}`}
    >
      {/* Subtle ghost Heart fade-out when morphing from Heart to Trash on 3s gallery hold */}
      {isDelete && animateFromWishlist && !prefersReducedMotion && (
        <motion.span
          key={`morph-heart-out-${mediaId}`}
          initial={{ opacity: 0.95, scale: 1 }}
          animate={{ opacity: 0, scale: 0.45 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <Heart
            className="w-[18px] h-[18px] text-white"
            strokeWidth={1.9}
            fill={isWishlisted ? 'currentColor' : 'none'}
          />
        </motion.span>
      )}

      <AnimatePresence mode="wait" initial={false}>
        {isDelete ? (
          <motion.span
            key={`delete-${mediaId}`}
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, scale: 0.6, rotate: -14 }
            }
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.65, rotate: 10 }
            }
            transition={transitionConfig}
            className="flex items-center justify-center"
          >
            <Trash2
              className="w-[18px] h-[18px] text-white"
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </motion.span>
        ) : (
          <motion.span
            key={
              isTransition
                ? `transition-heart-${mediaId}`
                : isWishlisted
                  ? `wish-filled-${mediaId}`
                  : `wish-empty-${mediaId}`
            }
            initial={
              prefersReducedMotion
                ? false
                : { scale: isTransition ? 0.7 : isWishlisted ? 0.78 : 0.9, opacity: 0.6 }
            }
            animate={{ scale: 1, opacity: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { scale: 0.75, opacity: 0 }
            }
            transition={transitionConfig}
            className="flex items-center justify-center"
          >
            <Heart
              className="w-[18px] h-[18px] text-white"
              strokeWidth={1.9}
              fill={isWishlisted && !isTransition ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
};
