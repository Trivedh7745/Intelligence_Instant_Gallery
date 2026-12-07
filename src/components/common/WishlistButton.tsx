import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Heart } from 'lucide-react';

interface WishlistButtonProps {
  isWishlisted: boolean;
  onToggle: () => void;
  variant?: 'card' | 'toolbar';
  ariaLabel?: string;
}

export const WishlistButton: React.FC<WishlistButtonProps> = ({
  isWishlisted,
  onToggle,
  variant = 'card',
  ariaLabel,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const buttonClass =
    variant === 'toolbar'
      ? 'pointer-events-auto w-10 h-10 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white hover:border-white/70 active:scale-[0.94] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 shrink-0'
      : 'w-9 h-9 rounded-full border border-white/15 bg-white/[0.04] flex items-center justify-center text-white hover:border-white/45 active:scale-[0.92] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 shrink-0';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      onTouchStart={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      aria-pressed={isWishlisted}
      aria-label={
        ariaLabel ||
        (isWishlisted ? 'Remove from wishlist' : 'Add to wishlist')
      }
      className={buttonClass}
    >
      <motion.span
        key={isWishlisted ? 'wish-filled' : 'wish-empty'}
        initial={
          prefersReducedMotion ? false : { scale: isWishlisted ? 0.78 : 0.9 }
        }
        animate={{ scale: 1 }}
        transition={
          prefersReducedMotion
            ? { duration: 0.01 }
            : { type: 'spring', stiffness: 480, damping: 24 }
        }
        className="flex items-center justify-center"
      >
        <Heart
          className={
            variant === 'toolbar'
              ? 'w-[18px] h-[18px] text-white'
              : 'w-[16px] h-[16px] text-white'
          }
          strokeWidth={1.9}
          fill={isWishlisted ? 'currentColor' : 'none'}
          aria-hidden="true"
        />
      </motion.span>
    </button>
  );
};
