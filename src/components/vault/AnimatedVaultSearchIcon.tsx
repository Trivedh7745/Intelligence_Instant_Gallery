import React from 'react';
import { Lock, Sparkles } from 'lucide-react';

interface AnimatedVaultSearchIconProps {
  reducedMotion?: boolean;
  className?: string;
}

export const AnimatedVaultSearchIcon: React.FC<AnimatedVaultSearchIconProps> = ({
  reducedMotion = false,
  className = 'w-[16px] h-[16px]',
}) => {
  if (reducedMotion) {
    return (
      <span
        className={`relative inline-flex items-center justify-center shrink-0 text-white ${className}`}
        aria-hidden="true"
      >
        <Sparkles className="w-full h-full" strokeWidth={1.75} />
      </span>
    );
  }

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 text-white ${className}`}
      style={{ perspective: '240px' }}
      aria-hidden="true"
    >
      <span className="relative w-full h-full block vault-search-icon-flip">
        {/* Front Face: AI Sparkle */}
        <span
          className="absolute inset-0 flex items-center justify-center"
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: 'rotateY(0deg)',
          }}
        >
          <Sparkles className="w-full h-full" strokeWidth={1.75} />
        </span>

        {/* Back Face: Vault Lock */}
        <span
          className="absolute inset-0 flex items-center justify-center"
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: 'rotateY(180deg)',
          }}
        >
          <Lock className="w-full h-full" strokeWidth={1.75} />
        </span>
      </span>
    </span>
  );
};
