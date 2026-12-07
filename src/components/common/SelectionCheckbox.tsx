import React from 'react';
import { Check } from 'lucide-react';

interface SelectionCheckboxProps {
  checked: boolean;
  onToggle?: () => void;
  ariaLabel?: string;
  className?: string;
}

export const SelectionCheckbox: React.FC<SelectionCheckboxProps> = ({
  checked,
  onToggle,
  ariaLabel,
  className = '',
}) => {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel || (checked ? 'Selected' : 'Not selected')}
      onClick={(e) => {
        e.stopPropagation();
        onToggle?.();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className={`w-[22px] h-[22px] rounded-full border-[1.75px] flex items-center justify-center transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
        checked
          ? 'border-white bg-white text-black shadow-[0_1px_6px_rgba(0,0,0,0.85)]'
          : 'border-white/90 bg-black/55 text-transparent shadow-[0_1px_6px_rgba(0,0,0,0.85)]'
      } ${className}`}
    >
      {checked && (
        <Check
          className="w-3.5 h-3.5 text-black"
          strokeWidth={3}
          aria-hidden="true"
        />
      )}
    </button>
  );
};
