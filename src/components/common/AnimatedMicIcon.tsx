import React, { useId } from 'react';

interface AnimatedMicIconProps {
  reducedMotion?: boolean;
  className?: string;
}

const MIC_CAPSULE_PATH =
  'M12 2A3 3 0 0 1 15 5V12A3 3 0 0 1 12 15A3 3 0 0 1 9 12V5A3 3 0 0 1 12 2';
const MIC_BASE_PATH = 'M5 10V12A7 7 0 0 0 19 12V10';
const MIC_STEM_PATH = 'M12 19V22';

export const AnimatedMicIcon: React.FC<AnimatedMicIconProps> = ({
  reducedMotion = false,
  className = 'w-[19px] h-[19px]',
}) => {
  const rawId = useId();
  const filterId = `mic-outline-beam-${rawId.replace(/:/g, '')}`;

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`${className} overflow-visible`}
      aria-hidden="true"
    >
      <defs>
        <filter
          id={filterId}
          x="-35%"
          y="-35%"
          width="170%"
          height="170%"
        >
          <feGaussianBlur stdDeviation="0.85" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Steady white microphone base outline */}
      <g
        stroke={reducedMotion ? '#FFFFFF' : 'rgba(255, 255, 255, 0.48)'}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={MIC_CAPSULE_PATH} />
        <path d={MIC_BASE_PATH} />
        <path d={MIC_STEM_PATH} />
      </g>

      {/* Bright white light beam travelling directly along the microphone's SVG outline */}
      {!reducedMotion && (
        <g
          stroke="#FFFFFF"
          strokeWidth="2.35"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={`url(#${filterId})`}
        >
          <path
            d={MIC_CAPSULE_PATH}
            pathLength={100}
            strokeDasharray="26 126"
            className="mic-beam-capsule"
          />
          <path
            d={MIC_BASE_PATH}
            pathLength={100}
            strokeDasharray="30 130"
            className="mic-beam-base"
          />
          <path
            d={MIC_STEM_PATH}
            pathLength={100}
            strokeDasharray="45 145"
            className="mic-beam-stem"
          />
        </g>
      )}
    </svg>
  );
};
