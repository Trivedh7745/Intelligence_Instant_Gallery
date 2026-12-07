import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, Clock, ArrowUpLeft, RotateCcw, X } from 'lucide-react';
import type { SearchContextItem } from '../types/navigation';

interface SearchHistoryScreenProps {
  history: SearchContextItem[];
  onBack: () => void;
  onSelectQuery: (query: string) => void;
  onRemoveItem: (id: string) => void;
  onResetDefaults: () => void;
}

export const SearchHistoryScreen: React.FC<SearchHistoryScreenProps> = ({
  history,
  onBack,
  onSelectQuery,
  onRemoveItem,
  onResetDefaults,
}) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      key="search-history-screen"
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: 14 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="flex-1 min-h-full w-full bg-black text-white flex flex-col overflow-x-clip no-scrollbar"
    >
      <div className="w-full flex-1 min-h-full flex flex-col px-4 pt-2 pb-6">
        {/* Top Navigation */}
        <header className="flex items-center justify-between py-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to AI Search"
              className="min-w-[44px] min-h-[44px] -ml-2.5 flex items-center justify-center rounded-full text-white hover:bg-white/[0.08] active:scale-[0.95] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <ArrowLeft className="w-5 h-5" strokeWidth={1.9} />
            </button>

            <h1 className="text-[20px] leading-none font-semibold tracking-[-0.02em] text-white select-none">
              Search History
            </h1>
          </div>

          <button
            type="button"
            onClick={onResetDefaults}
            title="Restore sample contexts"
            aria-label="Restore default search contexts"
            className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/20 text-[11.5px] font-medium text-[#A0A0A0] hover:text-white hover:border-white/45 transition-colors"
          >
            <RotateCcw className="w-3 h-3" strokeWidth={1.8} />
            <span>Reset</span>
          </button>
        </header>

        <p className="mt-3 text-[12.5px] text-[#A0A0A0]">
          Tap any recent memory context to search again.
        </p>

        {history.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-10">
            <Clock
              className="w-10 h-10 text-[#A0A0A0]"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <h2 className="mt-4 text-base font-semibold text-white">
              No search history
            </h2>
            <p className="mt-1.5 max-w-[26ch] text-[13px] text-[#A0A0A0]">
              Your recent memory searches will appear here.
            </p>
            <button
              type="button"
              onClick={onResetDefaults}
              className="mt-5 min-h-[40px] px-5 rounded-full bg-white text-black text-xs font-semibold hover:bg-[#EAEAEA] transition-colors"
            >
              Load sample contexts
            </button>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-white/10">
            {history.map((item) => (
              <li key={item.id} className="flex items-center gap-2 py-1.5">
                <button
                  type="button"
                  onClick={() => onSelectQuery(item.query)}
                  className="flex-1 min-w-0 min-h-[46px] px-1 flex items-center gap-3 text-left rounded-xl hover:bg-white/[0.04] active:scale-[0.99] transition-all"
                >
                  <Clock
                    className="w-4 h-4 text-[#A0A0A0] shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="flex-1 min-w-0 text-[13.5px] leading-[1.35] text-white break-words">
                    {item.query}
                  </span>
                  <ArrowUpLeft
                    className="w-4 h-4 text-[#A0A0A0] shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={() => onRemoveItem(item.id)}
                  aria-label={`Remove ${item.query}`}
                  className="min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center text-[#A0A0A0] hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.8} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </motion.div>
  );
};
