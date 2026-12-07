import React from 'react';

interface GalleryXLogoProps {
  size?: 'splash' | 'login';
  withSheen?: boolean;
  className?: string;
}

export const GalleryXLogo: React.FC<GalleryXLogoProps> = ({
  size = 'login',
  withSheen = false,
  className = '',
}) => {
  const sizeClasses =
    size === 'splash'
      ? 'text-[40px] sm:text-[46px] tracking-[-0.03em]'
      : 'text-[34px] sm:text-[38px] tracking-[-0.025em]';

  return (
    <span
      className={`inline-flex items-baseline select-none leading-none font-semibold ${sizeClasses} ${className}`}
      aria-label="GalleryX"
    >
      <span
        className={
          withSheen
            ? 'galleryx-light-sheen text-transparent'
            : 'text-white'
        }
      >
        Gallery
      </span>
      <span className="font-medium text-[#BDBDBD] ml-[1px]">X</span>
    </span>
  );
};
