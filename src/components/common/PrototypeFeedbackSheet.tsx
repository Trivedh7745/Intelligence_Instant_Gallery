import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, CheckCircle2, ArrowUpRight } from 'lucide-react';
import type { PrototypeFeedback } from '../../types/navigation';

interface PrototypeFeedbackSheetProps {
  feedback: PrototypeFeedback | null;
  onClose: () => void;
  onReplaySplash?: () => void;
}

export const PrototypeFeedbackSheet: React.FC<PrototypeFeedbackSheetProps> = ({
  feedback,
  onClose,
  onReplaySplash,
}) => {
  useEffect(() => {
    if (!feedback) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [feedback, onClose]);

  return (
    <AnimatePresence>
      {feedback && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="prototype-sheet-title"
        >
          {/* Scrim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          {/* Bottom sheet (mobile) / Centered modal (desktop) */}
          <motion.div
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[420px] bg-[#0B0B0B] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-2xl px-6 pt-3 pb-7 sm:p-6 shadow-2xl"
          >
            {/* Mobile drag handle */}
            <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-5 sm:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-9 h-9 rounded-full border border-white/15 bg-white/[0.04] text-white shrink-0">
                  <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                </span>
                <div>
                  <h2
                    id="prototype-sheet-title"
                    className="text-base font-semibold text-white tracking-[-0.01em]"
                  >
                    {feedback.title}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-full text-[#A0A0A0] hover:text-white hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-[#A0A0A0]">
              {feedback.description}
            </p>

            {feedback.detailValue && (
              <div className="mt-4 px-3.5 py-3 rounded-xl border border-white/12 bg-white/[0.03] flex items-center justify-between gap-3">
                <span className="text-xs text-[#A0A0A0]">
                  {feedback.detailLabel}
                </span>
                <span className="text-xs font-medium text-white truncate max-w-[210px]">
                  {feedback.detailValue}
                </span>
              </div>
            )}

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[48px] rounded-xl bg-white text-black text-sm font-semibold hover:bg-[#E8E8E8] active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
              >
                Done
              </button>

              {onReplaySplash && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onReplaySplash();
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-white/15 text-[#A0A0A0] hover:text-white hover:border-white/30 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                >
                  <span>Replay Splash Animation</span>
                  <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
