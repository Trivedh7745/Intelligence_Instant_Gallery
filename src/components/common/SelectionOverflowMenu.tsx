import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MoreVertical, Share2, Trash2 } from 'lucide-react';

interface SelectionOverflowMenuProps {
  selectedCount: number;
  onShare: () => void | Promise<void>;
  onDelete: () => void;
  testId?: string;
}

export const SelectionOverflowMenu: React.FC<SelectionOverflowMenuProps> = ({
  selectedCount,
  onShare,
  onDelete,
  testId = 'selection-overflow-trigger',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (selectedCount === 0) {
      setIsOpen(false);
    }
  }, [selectedCount]);

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        disabled={selectedCount === 0}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={
          selectedCount > 0
            ? `More actions for ${selectedCount} selected items`
            : 'More actions for selected items'
        }
        aria-expanded={isOpen}
        aria-haspopup="menu"
        data-testid={testId}
        className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 shrink-0 ${
          selectedCount > 0
            ? 'border-[#555555] bg-[#0B0B0B] text-white hover:border-white/70'
            : 'border-[#555555] bg-[#0B0B0B] text-white/40 opacity-45'
        }`}
      >
        <MoreVertical
          className="w-[17px] h-[17px]"
          strokeWidth={1.9}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {isOpen && selectedCount > 0 && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setIsOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              role="menu"
              aria-label="Selected item actions"
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -4 }
              }
              animate={{ opacity: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -4 }
              }
              transition={{
                duration: prefersReducedMotion ? 0.06 : 0.15,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="absolute right-0 top-[44px] z-40 w-[196px] rounded-2xl bg-[#0B0B0B] border border-[#555555] divide-y divide-white/10 shadow-2xl overflow-hidden"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  void onShare();
                }}
                className="w-full min-h-[42px] px-3.5 py-2.5 flex items-center gap-2.5 text-left text-[13px] font-medium text-white hover:bg-white/[0.08] active:bg-white active:text-black group transition-colors focus-visible:outline-none focus-visible:bg-white/[0.1]"
              >
                <Share2
                  className="w-4 h-4 text-[#A0A0A0] group-hover:text-white group-active:text-black shrink-0"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <span>Share</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  onDelete();
                }}
                className="w-full min-h-[42px] px-3.5 py-2.5 flex items-center gap-2.5 text-left text-[13px] font-medium text-white hover:bg-white/[0.08] active:bg-white active:text-black group transition-colors focus-visible:outline-none focus-visible:bg-white/[0.1]"
              >
                <Trash2
                  className="w-4 h-4 text-[#A0A0A0] group-hover:text-white group-active:text-black shrink-0"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <span>Delete</span>
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
