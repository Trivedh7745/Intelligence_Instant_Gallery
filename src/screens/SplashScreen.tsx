import React, { useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { GalleryXLogo } from '../components/common/GalleryXLogo';

interface SplashScreenProps {
  onComplete: () => void;
}

const LIGHT_CURVE_PATH = 'M 10 22 C 62 3, 134 40, 210 15';

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const durationMs = prefersReducedMotion ? 1100 : 3100;
    const timer = window.setTimeout(() => {
      onComplete();
    }, durationMs);

    return () => window.clearTimeout(timer);
  }, [onComplete, prefersReducedMotion]);

  return (
    <motion.main
      key="splash-screen"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: prefersReducedMotion ? 1 : 1.02 }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      className="relative flex-1 min-h-full w-full bg-black flex flex-col items-center justify-center px-6 overflow-hidden"
      aria-label="GalleryX loading"
    >
      {/* Center Apple-inspired Hello Title + Flowing Light */}
      <div className="relative flex flex-col items-center justify-center">
        <motion.div
          initial={
            prefersReducedMotion
              ? { opacity: 1, scale: 1 }
              : { opacity: 0, scale: 0.95 }
          }
          animate={{ opacity: 1, scale: 1 }}
          transition={{
            duration: 0.9,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="relative z-10"
        >
          <GalleryXLogo size="splash" withSheen={!prefersReducedMotion} />
        </motion.div>

        {/* Flowing white light curve beneath the title */}
        <div
          className="relative mt-2 w-[220px] sm:w-[240px] h-[42px] pointer-events-none"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 220 42"
            fill="none"
            className="w-full h-full overflow-visible"
          >
            <defs>
              <linearGradient
                id="galleryx-light-gradient"
                x1="0%"
                y1="50%"
                x2="100%"
                y2="50%"
              >
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="28%" stopColor="#FFFFFF" stopOpacity="0.45" />
                <stop offset="78%" stopColor="#FFFFFF" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
              </linearGradient>

              <filter
                id="galleryx-light-glow"
                x="-25%"
                y="-60%"
                width="150%"
                height="220%"
              >
                <feGaussianBlur stdDeviation="2.6" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Soft diffused glow beam */}
            <motion.path
              d={LIGHT_CURVE_PATH}
              stroke="url(#galleryx-light-gradient)"
              strokeWidth="3.5"
              strokeLinecap="round"
              filter="url(#galleryx-light-glow)"
              initial={{ pathLength: 0, pathOffset: 0, opacity: 0 }}
              animate={
                prefersReducedMotion
                  ? { pathLength: 1, pathOffset: 0, opacity: 0.65 }
                  : {
                      pathLength: [0, 0.72, 0.9, 1],
                      pathOffset: [0, 0, 0.08, 0.14],
                      opacity: [0, 0.75, 0.85, 0.35],
                    }
              }
              transition={{
                duration: 2.0,
                delay: 0.4,
                ease: [0.22, 1, 0.36, 1],
              }}
            />

            {/* Crisp white core filament */}
            <motion.path
              d={LIGHT_CURVE_PATH}
              stroke="url(#galleryx-light-gradient)"
              strokeWidth="1.5"
              strokeLinecap="round"
              initial={{ pathLength: 0, pathOffset: 0, opacity: 0 }}
              animate={
                prefersReducedMotion
                  ? { pathLength: 1, pathOffset: 0, opacity: 0.9 }
                  : {
                      pathLength: [0, 0.72, 0.9, 1],
                      pathOffset: [0, 0, 0.08, 0.14],
                      opacity: [0, 1, 1, 0.55],
                    }
              }
              transition={{
                duration: 2.0,
                delay: 0.4,
                ease: [0.22, 1, 0.36, 1],
              }}
            />

            {/* Subtle luminous leading point */}
            {!prefersReducedMotion && (
              <motion.circle
                cx="210"
                cy="15"
                r="2.2"
                fill="#FFFFFF"
                filter="url(#galleryx-light-glow)"
                initial={{ opacity: 0, scale: 0.4 }}
                animate={{ opacity: [0, 0, 1, 0], scale: [0.4, 0.8, 1.15, 0.6] }}
                transition={{
                  duration: 2.0,
                  delay: 0.45,
                  times: [0, 0.65, 0.88, 1],
                  ease: 'easeOut',
                }}
              />
            )}
          </svg>
        </div>
      </div>

      {/* Minimalist monochrome hold indicator */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.85 }}
        transition={{ delay: prefersReducedMotion ? 0.1 : 1.05, duration: 0.5 }}
        className="absolute bottom-20 sm:bottom-16 flex items-center justify-center"
        aria-hidden="true"
      >
        <motion.svg
          viewBox="0 0 24 24"
          className="w-5 h-5 text-white"
          animate={prefersReducedMotion ? undefined : { rotate: 360 }}
          transition={
            prefersReducedMotion
              ? undefined
              : { repeat: Infinity, duration: 1.05, ease: 'linear' }
          }
        >
          <circle
            cx="12"
            cy="12"
            r="9"
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="2"
          />
          <path
            d="M12 3a9 9 0 0 1 9 9"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </motion.svg>
      </motion.div>
    </motion.main>
  );
};
