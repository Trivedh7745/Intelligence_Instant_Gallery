import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  X,
  Sparkles,
  Mic,
  Image as ImageIcon,
  Video,
  FileText,
  FolderOpen,
  ArrowRight,
  Check,
} from 'lucide-react';

export type HomeModalType = 'ai-search' | 'voice-search' | 'import' | null;

interface HomeModalsProps {
  activeModal: HomeModalType;
  onClose: () => void;
  onSwitchToVoice: () => void;
}

const SAMPLE_PROMPTS = [
  'Receipt from last Tuesday',
  'Sunset photo from July trip',
  'Signed lease agreement PDF',
];

const IMPORT_SOURCES = [
  {
    id: 'photos',
    title: 'Photo Library',
    subtitle: 'Import JPG, PNG, HEIC & RAW images',
    icon: ImageIcon,
  },
  {
    id: 'videos',
    title: 'Video Clips',
    subtitle: 'Import MP4, MOV & recorded moments',
    icon: Video,
  },
  {
    id: 'documents',
    title: 'Documents & Scans',
    subtitle: 'Import PDFs, receipts & notes',
    icon: FileText,
  },
  {
    id: 'device',
    title: 'Device Files',
    subtitle: 'Browse folders on your Android device',
    icon: FolderOpen,
  },
];

export const HomeModals: React.FC<HomeModalsProps> = ({
  activeModal,
  onClose,
  onSwitchToVoice,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFeedback, setSearchFeedback] = useState<string | null>(null);
  const [selectedImportSource, setSelectedImportSource] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!activeModal) {
      setSearchFeedback(null);
      setSelectedImportSource(null);
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeModal, onClose]);

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    setSearchFeedback(
      `Prototype preview: AI retrieval for "${trimmed}" will surface matching photos, videos, and documents once media is imported.`
    );
  };

  return (
    <AnimatePresence>
      {activeModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-label={
            activeModal === 'ai-search'
              ? 'AI Search'
              : activeModal === 'voice-search'
              ? 'Voice Search'
              : 'Import Media'
          }
        >
          {/* Scrim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
          />

          {/* Bottom sheet / dialog */}
          <motion.div
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[440px] bg-[#0B0B0B] border-t sm:border border-white/20 rounded-t-3xl sm:rounded-3xl px-5 pt-3 pb-7 sm:p-6 shadow-2xl"
            style={{
              paddingBottom: 'max(28px, env(safe-area-inset-bottom))',
            }}
          >
            {/* Mobile drag handle */}
            <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-4 sm:hidden" />

            {activeModal === 'ai-search' && (
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Sparkles
                      className="w-4 h-4 text-white"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <h2 className="text-base font-semibold text-white">
                      AI Memory Search
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close AI search"
                    className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-[#A0A0A0] hover:text-white hover:bg-white/[0.06] transition-colors"
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>

                <form onSubmit={handleSearchSubmit} className="mt-4">
                  <div className="flex items-center h-[48px] rounded-full border border-white/30 bg-black pl-4 pr-1.5 focus-within:border-white">
                    <Sparkles
                      className="w-4 h-4 text-white/80 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      autoFocus
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        if (searchFeedback) setSearchFeedback(null);
                      }}
                      placeholder="Describe a photo, place, or document..."
                      className="w-full h-full bg-transparent pl-3 pr-2 text-sm text-white placeholder:text-[#A0A0A0] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={onSwitchToVoice}
                      aria-label="Switch to voice search"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#A0A0A0] hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
                    >
                      <Mic className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>

                  {searchFeedback && (
                    <div className="mt-3 rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-3 text-xs leading-relaxed text-[#D4D4D4]">
                      {searchFeedback}
                    </div>
                  )}

                  <div className="mt-4">
                    <p className="text-xs font-medium text-[#A0A0A0] mb-2">
                      Try describing what you remember
                    </p>
                    <div className="flex flex-col gap-1.5">
                      {SAMPLE_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => {
                            setSearchQuery(prompt);
                            setSearchFeedback(
                              `Prototype preview: AI retrieval for "${prompt}" will surface matching memories once imported.`
                            );
                          }}
                          className="w-full min-h-[44px] px-3.5 rounded-xl border border-white/12 bg-black hover:border-white/35 hover:bg-white/[0.04] flex items-center justify-between text-left text-xs text-white transition-colors"
                        >
                          <span className="truncate pr-3">{prompt}</span>
                          <ArrowRight
                            className="w-3.5 h-3.5 text-[#A0A0A0] shrink-0"
                            strokeWidth={1.75}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="mt-5 w-full min-h-[48px] rounded-full bg-white text-black text-sm font-semibold hover:bg-[#EAEAEA] active:scale-[0.98] transition-all"
                  >
                    Search Memories
                  </button>
                </form>
              </div>
            )}

            {activeModal === 'voice-search' && (
              <div className="flex flex-col items-center text-center pt-1">
                <div className="w-full flex items-center justify-between">
                  <span className="text-xs font-medium text-[#A0A0A0]">
                    Voice Search
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close voice search"
                    className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-[#A0A0A0] hover:text-white hover:bg-white/[0.06] transition-colors"
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>

                <div className="relative my-6 flex items-center justify-center">
                  {!prefersReducedMotion && (
                    <motion.span
                      animate={{ scale: [1, 1.45, 1], opacity: [0.35, 0, 0.35] }}
                      transition={{
                        repeat: Infinity,
                        duration: 1.8,
                        ease: 'easeInOut',
                      }}
                      className="absolute w-20 h-20 rounded-full border border-white/40"
                      aria-hidden="true"
                    />
                  )}
                  <div className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center shadow-lg">
                    <Mic className="w-6 h-6" strokeWidth={1.9} />
                  </div>
                </div>

                <h2 className="text-base font-semibold text-white">
                  Listening...
                </h2>
                <p className="mt-1.5 max-w-[28ch] text-xs leading-relaxed text-[#A0A0A0]">
                  Speak what you remember. Voice transcription will connect in a
                  later GalleryX build.
                </p>

                <button
                  type="button"
                  onClick={onClose}
                  className="mt-6 w-full min-h-[48px] rounded-full border border-white/25 text-white text-sm font-medium hover:border-white/55 hover:bg-white/[0.04] active:scale-[0.98] transition-all"
                >
                  Cancel
                </button>
              </div>
            )}

            {activeModal === 'import' && (
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Import to GalleryX
                    </h2>
                    <p className="mt-0.5 text-xs text-[#A0A0A0]">
                      Choose a source for your photos, videos, or documents.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close import picker"
                    className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-[#A0A0A0] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>

                <div className="mt-4 space-y-2">
                  {IMPORT_SOURCES.map((source) => {
                    const Icon = source.icon;
                    const isPicked = selectedImportSource === source.title;
                    return (
                      <button
                        key={source.id}
                        type="button"
                        onClick={() => setSelectedImportSource(source.title)}
                        className={`w-full min-h-[60px] px-4 py-3 rounded-2xl border flex items-center gap-3.5 text-left transition-colors ${
                          isPicked
                            ? 'border-white bg-white/[0.08]'
                            : 'border-white/15 bg-black hover:border-white/40 hover:bg-white/[0.03]'
                        }`}
                      >
                        <span className="w-10 h-10 rounded-full border border-white/20 bg-white/[0.04] flex items-center justify-center text-white shrink-0">
                          <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium text-white">
                            {source.title}
                          </span>
                          <span className="block text-xs text-[#A0A0A0] truncate">
                            {source.subtitle}
                          </span>
                        </span>
                        {isPicked && (
                          <Check
                            className="w-4 h-4 text-white shrink-0"
                            strokeWidth={2}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedImportSource && (
                  <p className="mt-3 text-xs text-[#D4D4D4] px-1">
                    Prototype preview: {selectedImportSource} picker selected.
                    File import pipeline will connect in the next phase.
                  </p>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="mt-5 w-full min-h-[48px] rounded-full bg-white text-black text-sm font-semibold hover:bg-[#EAEAEA] active:scale-[0.98] transition-all"
                >
                  Done
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
