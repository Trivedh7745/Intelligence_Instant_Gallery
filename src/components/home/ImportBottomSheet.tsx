import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from 'motion/react';
import {
  FileUp,
  Image as ImageIcon,
  Video,
  ChevronRight,
  Loader2,
} from 'lucide-react';

import {
  createImportedItems,
  type ImportSourceType,
} from '../../utils/importClassifier';
import type { ImportedMediaItem } from '../../types/navigation';

interface ImportBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onImportItems: (items: ImportedMediaItem[]) => void;
  variant?: 'gallery' | 'folder';
}

export const ImportBottomSheet: React.FC<ImportBottomSheetProps> = ({
  isOpen,
  onClose,
  onImportItems,
  variant = 'gallery',
}) => {
  const prefersReducedMotion = useReducedMotion();

  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const photosInputRef = useRef<HTMLInputElement | null>(null);
  const videosInputRef = useRef<HTMLInputElement | null>(null);
  const pushedHistoryRef = useRef(false);
  const clearTriggerTimerRef = useRef<number | null>(null);
  const importDismissTimerRef = useRef<number | null>(null);
  const pendingImportItemsRef = useRef<ImportedMediaItem[]>([]);
  const windowListenersCleanupRef = useRef<(() => void) | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onImportItemsRef = useRef(onImportItems);
  onImportItemsRef.current = onImportItems;

  const [triggeredOption, setTriggeredOption] =
    useState<ImportSourceType | null>(null);
  const [loadingOption, setLoadingOption] =
    useState<ImportSourceType | null>(null);
  const [importingCount, setImportingCount] = useState(0);
  const [isCancelTriggered, setIsCancelTriggered] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const revokePendingPreviews = () => {
    pendingImportItemsRef.current.forEach((item) => {
      if (item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
      }
    });
    pendingImportItemsRef.current = [];
  };

  const cleanupTriggerListeners = () => {
    if (clearTriggerTimerRef.current !== null) {
      window.clearTimeout(clearTriggerTimerRef.current);
      clearTriggerTimerRef.current = null;
    }
    if (windowListenersCleanupRef.current) {
      windowListenersCleanupRef.current();
      windowListenersCleanupRef.current = null;
    }
  };

  const cleanupImportTimer = () => {
    if (importDismissTimerRef.current !== null) {
      window.clearTimeout(importDismissTimerRef.current);
      importDismissTimerRef.current = null;
    }
    revokePendingPreviews();
  };

  // Cleanup timers and listeners on unmount
  useEffect(() => {
    return () => {
      cleanupTriggerListeners();
      cleanupImportTimer();
    };
  }, []);

  // Reset states when opening, and cancel pending timers when closing
  useEffect(() => {
    if (isOpen) {
      setTriggeredOption(null);
      setLoadingOption(null);
      setImportingCount(0);
      setIsCancelTriggered(false);
      setImportError(null);
    } else {
      cleanupTriggerListeners();
      cleanupImportTimer();
    }
  }, [isOpen]);

  // Dismiss via Escape key or Android back navigation (popstate)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    };

    const handlePopState = () => {
      pushedHistoryRef.current = false;
      onCloseRef.current();
    };

    try {
      window.history.pushState({ galleryxImportSheet: true }, '');
      pushedHistoryRef.current = true;
    } catch {
      pushedHistoryRef.current = false;
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);

      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        try {
          if (window.history.state?.galleryxImportSheet) {
            window.history.back();
          }
        } catch {
          // Ignore history cleanup errors
        }
      }
    };
  }, [isOpen]);

  const handleDragEnd = (
    _: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.y > 70 || info.velocity.y > 420) {
      onClose();
    }
  };

  const triggerOptionPicker = (
    source: ImportSourceType,
    inputRef: React.RefObject<HTMLInputElement | null>
  ) => {
    if (loadingOption !== null) return;

    cleanupTriggerListeners();
    setTriggeredOption(source);
    setImportError(null);

    let didBlur = false;

    const handleBlur = () => {
      didBlur = true;
      if (clearTriggerTimerRef.current !== null) {
        window.clearTimeout(clearTriggerTimerRef.current);
        clearTriggerTimerRef.current = null;
      }
    };

    const handleFocus = () => {
      cleanupTriggerListeners();
      clearTriggerTimerRef.current = window.setTimeout(() => {
        setTriggeredOption((prev) => (prev === source ? null : prev));
        clearTriggerTimerRef.current = null;
      }, 220);
    };

    window.addEventListener('blur', handleBlur, { once: true });
    window.addEventListener('focus', handleFocus, { once: true });
    windowListenersCleanupRef.current = () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };

    clearTriggerTimerRef.current = window.setTimeout(() => {
      if (!didBlur) {
        cleanupTriggerListeners();
        setTriggeredOption((prev) => (prev === source ? null : prev));
      }
    }, 450);

    inputRef.current?.click();
  };

  const handleFilesSelected = (
    source: ImportSourceType,
    fileList: FileList | null
  ) => {
    if (!fileList || fileList.length === 0) return;

    cleanupTriggerListeners();
    cleanupImportTimer();
    setImportError(null);

    try {
      const candidateFiles = Array.from(fileList);
      const validFiles = candidateFiles.filter((file) => {
        if (file.size === 0) return false;
        if (source === 'photos') {
          const mime = (file.type || '').toLowerCase();
          const hasImageExt = /\.(jpe?g|png|gif|webp|heic|heif|bmp|svg|avif|ico|tiff?)$/i.test(
            file.name
          );
          return mime.startsWith('image/') || hasImageExt;
        }
        if (source === 'videos') {
          const mime = (file.type || '').toLowerCase();
          const hasVideoExt = /\.(mp4|mov|m4v|webm|mkv|avi|3gp|3g2|wmv|flv|mpe?g|ogv)$/i.test(
            file.name
          );
          return mime.startsWith('video/') || hasVideoExt;
        }
        return true;
      });

      if (validFiles.length === 0) {
        setTriggeredOption(null);
        setLoadingOption(null);
        setImportError(
          source === 'photos'
            ? 'No supported image files were found in your selection.'
            : source === 'videos'
              ? 'No supported video files were found in your selection.'
              : 'Selected file is empty or cannot be imported.'
        );
        return;
      }

      const dataTransfer =
        typeof DataTransfer !== 'undefined' ? new DataTransfer() : null;
      let normalizedList: FileList = fileList;
      if (dataTransfer && validFiles.length !== candidateFiles.length) {
        validFiles.forEach((f) => dataTransfer.items.add(f));
        normalizedList = dataTransfer.files;
      }

      const mappedItems = createImportedItems(normalizedList, source);
      if (mappedItems.length === 0) {
        setTriggeredOption(null);
        setImportError('Could not prepare the selected files for import.');
        return;
      }

      pendingImportItemsRef.current = mappedItems;
      setTriggeredOption(source);
      setLoadingOption(source);
      setImportingCount(mappedItems.length);

      const dismissDelayMs = prefersReducedMotion ? 450 : 1200;
      importDismissTimerRef.current = window.setTimeout(() => {
        importDismissTimerRef.current = null;
        const itemsToCommit = pendingImportItemsRef.current;
        pendingImportItemsRef.current = [];
        onImportItemsRef.current(itemsToCommit);
        onCloseRef.current();
      }, dismissDelayMs);
    } catch {
      setTriggeredOption(null);
      setLoadingOption(null);
      setImportError('Unable to import the selected files. Please try again.');
    }
  };

  const getImportingDescription = (source: ImportSourceType, count: number) => {
    const nounMap: Record<ImportSourceType, [string, string]> = {
      files: ['file', 'files'],
      photos: ['photo', 'photos'],
      videos: ['video', 'videos'],
    };
    const [singular, plural] = nounMap[source];
    return `Importing ${count} ${count === 1 ? singular : plural}...`;
  };

  const options: {
    id: ImportSourceType;
    label: string;
    description: string;
    icon: React.FC<{ className?: string; strokeWidth?: number }>;
    onClick: () => void;
  }[] =
    variant === 'folder'
      ? [
          {
            id: 'photos',
            label: 'Photos',
            description: 'Choose images from your device',
            icon: ImageIcon,
            onClick: () => triggerOptionPicker('photos', photosInputRef),
          },
          {
            id: 'videos',
            label: 'Videos',
            description: 'Choose videos from your device',
            icon: Video,
            onClick: () => triggerOptionPicker('videos', videosInputRef),
          },
          {
            id: 'files',
            label: 'Files',
            description: 'Choose documents and other files',
            icon: FileUp,
            onClick: () => triggerOptionPicker('files', filesInputRef),
          },
        ]
      : [
          {
            id: 'files',
            label: 'Upload Files',
            description: 'PDFs, documents and other files',
            icon: FileUp,
            onClick: () => triggerOptionPicker('files', filesInputRef),
          },
          {
            id: 'photos',
            label: 'Photos',
            description: 'Import images from your device',
            icon: ImageIcon,
            onClick: () => triggerOptionPicker('photos', photosInputRef),
          },
          {
            id: 'videos',
            label: 'Videos',
            description: 'Import videos from your device',
            icon: Video,
            onClick: () => triggerOptionPicker('videos', videosInputRef),
          },
        ];

  return (
    <>
      {/* Hidden native Android/browser pickers */}
      <input
        ref={filesInputRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.txt,.csv,.xls,.xlsx,.ppt,.pptx,.md,.json,application/pdf,text/*,application/*"
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          handleFilesSelected('files', e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={photosInputRef}
        type="file"
        multiple
        accept="image/*"
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          handleFilesSelected('photos', e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={videosInputRef}
        type="file"
        multiple
        accept="video/*"
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          handleFilesSelected('videos', e.target.files);
          e.target.value = '';
        }}
      />

      <AnimatePresence>
        {isOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-sheet-heading"
          >
            {/* Dimmed backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0.05 : 0.22 }}
              onClick={onClose}
              className="fixed inset-0 bg-black/72"
            />

            {/* Pure black Android-style bottom sheet */}
            <motion.div
              initial={
                prefersReducedMotion ? { opacity: 0 } : { y: '100%' }
              }
              animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
              transition={{
                duration: prefersReducedMotion ? 0.1 : 0.3,
                ease: [0.22, 1, 0.36, 1],
              }}
              drag={prefersReducedMotion ? false : 'y'}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.45 }}
              onDragEnd={handleDragEnd}
              className="relative z-10 w-full bg-black border-t border-x border-white/20 rounded-t-[28px] px-4 pt-2.5 pb-5 shadow-2xl touch-pan-y"
              style={{
                paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
              }}
            >
              {/* Small horizontal drag handle */}
              <div
                className="w-10 h-1 rounded-full bg-white/30 mx-auto mb-3.5"
                aria-hidden="true"
              />

              <div>
                <div className="px-0.5">
                  <h2
                    id="import-sheet-heading"
                    className="text-[17px] font-semibold text-white tracking-[-0.015em]"
                  >
                    {variant === 'folder' ? 'Add media' : 'Import to GalleryX'}
                  </h2>
                  <p className="mt-1 text-[12.5px] text-[#A0A0A0]">
                    {variant === 'folder'
                      ? 'Choose a media type to add to this folder.'
                      : 'Choose what you\u2019d like to import'}
                  </p>
                </div>

                {importError && (
                  <p
                    role="alert"
                    className="mt-3 rounded-xl border border-white/25 bg-white/[0.06] px-3 py-2 text-[12px] leading-snug text-white"
                  >
                    {importError}
                  </p>
                )}

                <div className="mt-4 space-y-2.5">
                  {options.map((option) => {
                    const Icon = option.icon;
                    const isLoading = loadingOption === option.id;
                    const isTriggered =
                      triggeredOption === option.id || isLoading;
                    const isOtherDisabled =
                      loadingOption !== null && !isLoading;

                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={loadingOption !== null}
                        aria-busy={isLoading}
                        onClick={option.onClick}
                        className={`group relative overflow-hidden w-full min-h-[58px] px-3.5 py-2.5 rounded-2xl border flex items-center gap-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                          isOtherDisabled
                            ? 'opacity-45 cursor-not-allowed'
                            : 'active:scale-[0.985]'
                        } ${
                          isTriggered
                            ? 'border-white bg-white text-black'
                            : 'border-white/20 bg-black text-white hover:border-white/45 active:border-white active:bg-white active:text-black'
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            isTriggered
                              ? 'border-black/20 text-black'
                              : 'border-white/15 text-white group-active:border-black/20 group-active:text-black'
                          }`}
                        >
                          <Icon
                            className="w-[18px] h-[18px]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </span>

                        <span className="flex-1 min-w-0">
                          <span
                            className={`block text-[14px] font-medium leading-tight transition-colors ${
                              isTriggered
                                ? 'text-black'
                                : 'text-white group-active:text-black'
                            }`}
                          >
                            {option.label}
                          </span>
                          <span
                            className={`block mt-0.5 text-[12px] truncate transition-colors ${
                              isTriggered
                                ? 'text-black/65'
                                : 'text-[#A0A0A0] group-active:text-black/65'
                            }`}
                          >
                            {isLoading
                              ? getImportingDescription(
                                  option.id,
                                  importingCount
                                )
                              : option.description}
                          </span>
                        </span>

                        {isLoading ? (
                          <Loader2
                            className="w-4 h-4 text-black/80 shrink-0 animate-spin"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        ) : (
                          <ChevronRight
                            className={`w-4 h-4 shrink-0 transition-colors ${
                              isTriggered
                                ? 'text-black'
                                : 'text-[#A0A0A0] group-active:text-black'
                            }`}
                            strokeWidth={1.85}
                            aria-hidden="true"
                          />
                        )}

                        {/* Subtle inline progress animation inside the tapped row */}
                        {isLoading && (
                          <div
                            className="absolute inset-x-0 bottom-0 h-[3px] bg-black/10 pointer-events-none"
                            aria-hidden="true"
                          >
                            <motion.div
                              initial={{ width: '0%' }}
                              animate={{ width: '100%' }}
                              transition={{
                                duration: prefersReducedMotion ? 0.25 : 1.05,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                              className="h-full bg-black"
                            />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsCancelTriggered(true);
                    onClose();
                  }}
                  className={`mt-3.5 w-full min-h-[44px] rounded-full border text-[13px] font-medium active:scale-[0.985] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                    isCancelTriggered
                      ? 'border-white bg-white text-black'
                      : 'border-white/15 bg-black text-[#A0A0A0] hover:text-white hover:border-white/35 active:border-white active:bg-white active:text-black'
                  }`}
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
