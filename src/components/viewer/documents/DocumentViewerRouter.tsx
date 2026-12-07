import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Share2, Loader2, AlertCircle } from 'lucide-react';
import { WishlistButton } from '../../common/WishlistButton';
import { classifyFileType } from '../../../utils/fileTypeClassifier';
import { resolveMediaBlob, shareMediaItem } from '../../../utils/nativeShare';
import { PDFViewer } from './PDFViewer';
import { WordViewer } from './WordViewer';
import { SpreadsheetViewer } from './SpreadsheetViewer';
import { PresentationViewer } from './PresentationViewer';
import { OtherDocumentViewer } from './OtherDocumentViewer';
import type { ImportedMediaItem } from '../../../types/navigation';

interface DocumentViewerRouterProps {
  item: ImportedMediaItem;
  isWishlisted?: boolean;
  onToggleWishlist?: (item: ImportedMediaItem) => void;
  onClose: () => void;
}

export const DocumentViewerRouter: React.FC<DocumentViewerRouterProps> = ({
  item,
  isWishlisted = false,
  onToggleWishlist,
  onClose,
}) => {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [isLoadingBlob, setIsLoadingBlob] = useState(true);
  const [missingBlobError, setMissingBlobError] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const pushedHistoryRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const fileInfo = classifyFileType(item.name, item.mimeType, item.extension);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Android system back button (popstate) and Escape key handling
  useEffect(() => {
    try {
      window.history.pushState({ galleryxDocumentViewer: true }, '');
      pushedHistoryRef.current = true;
    } catch {
      pushedHistoryRef.current = false;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };

    const handlePopState = () => {
      pushedHistoryRef.current = false;
      onCloseRef.current();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        try {
          if (window.history.state?.galleryxDocumentViewer) {
            window.history.back();
          }
        } catch {
          // Ignore history cleanup errors
        }
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadFileBlob = async () => {
      setIsLoadingBlob(true);
      setMissingBlobError(false);
      const resolved = await resolveMediaBlob(item);
      if (!active) return;
      if (!resolved) {
        setBlob(null);
        setMissingBlobError(true);
      } else {
        setBlob(resolved);
      }
      setIsLoadingBlob(false);
    };

    void loadFileBlob();
    return () => {
      active = false;
    };
  }, [item]);

  const handleShare = async () => {
    const result = await shareMediaItem(item);
    if (result.message) {
      showToast(result.message);
    }
  };

  const renderViewerBody = () => {
    if (isLoadingBlob) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[#A0A0A0]">
          <Loader2 className="w-6 h-6 animate-spin text-white" strokeWidth={2} />
          <p className="text-[13px]">Opening {fileInfo.badgeText}...</p>
        </div>
      );
    }

    if (missingBlobError || !blob) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
          <div className="w-12 h-12 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white mb-3">
            <AlertCircle className="w-5 h-5" strokeWidth={1.8} />
          </div>
          <p className="text-[14px] font-semibold text-white">
            File content unavailable
          </p>
          <p className="mt-1.5 text-[12.5px] text-[#A0A0A0] max-w-[30ch]">
            The original file data could not be loaded from local storage.
          </p>
        </div>
      );
    }

    switch (fileInfo.format) {
      case 'pdf':
        return (
          <PDFViewer
            blob={blob}
            fileName={item.name}
            onShareFallback={() => void handleShare()}
          />
        );
      case 'word':
        return (
          <WordViewer
            blob={blob}
            fileName={item.name}
            extension={item.extension}
            onShareFallback={() => void handleShare()}
          />
        );
      case 'spreadsheet':
        return (
          <SpreadsheetViewer
            blob={blob}
            fileName={item.name}
            onShareFallback={() => void handleShare()}
          />
        );
      case 'presentation':
        return (
          <PresentationViewer
            blob={blob}
            fileName={item.name}
            extension={item.extension}
            onShareFallback={() => void handleShare()}
          />
        );
      default:
        return (
          <OtherDocumentViewer
            item={item}
            blob={blob}
            fileInfo={fileInfo}
            onShare={() => void handleShare()}
          />
        );
    }
  };

  return (
    <div
      key={`document-viewer-${item.id}`}
      className="fixed inset-0 z-50 bg-black text-white flex flex-col select-none overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Document viewer: ${item.name}`}
    >
      {/* Unified Document Top Toolbar: Back (left), Wishlist Heart IMMEDIATELY LEFT of Share (right) */}
      <header className="shrink-0 bg-black border-b border-white/10 px-4 pt-3 min-[420px]:pt-[52px] pb-3 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to documents"
            className="w-10 h-10 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white hover:border-white/70 active:scale-[0.94] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 shrink-0"
          >
            <ArrowLeft
              className="w-[18px] h-[18px]"
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </button>

          <div className="min-w-0 flex-1">
            <h1 className="text-[14px] font-semibold text-white truncate">
              {item.name}
            </h1>
            <p className="text-[11px] text-[#A0A0A0] tabular-nums truncate">
              {fileInfo.badgeText} · {item.sizeLabel}
            </p>
          </div>
        </div>

        {/* Right toolbar: Wishlist heart immediately LEFT of Share action */}
        <div className="flex items-center gap-2 shrink-0">
          <WishlistButton
            isWishlisted={Boolean(isWishlisted)}
            onToggle={() => {
              const nextSaved = !isWishlisted;
              onToggleWishlist?.(item);
              showToast(
                nextSaved ? 'Saved to Wishlist' : 'Removed from Wishlist'
              );
            }}
            variant="toolbar"
            ariaLabel={
              isWishlisted
                ? `Remove ${item.name} from wishlist`
                : `Add ${item.name} to wishlist`
            }
          />
          <button
            type="button"
            onClick={() => void handleShare()}
            aria-label={`Share ${item.name}`}
            className="w-10 h-10 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white hover:border-white/70 active:scale-[0.94] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 shrink-0"
          >
            <Share2
              className="w-[17px] h-[17px]"
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </button>
        </div>
      </header>

      {/* Active Document Content Stage */}
      {renderViewerBody()}

      {/* Transient Feedback Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.16 }}
            className="absolute bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#111111] border border-[#555555] text-[12px] font-medium text-white whitespace-nowrap pointer-events-none"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
