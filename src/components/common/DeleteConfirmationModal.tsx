import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Trash2, Loader2 } from 'lucide-react';
import type { ImportedMediaItem } from '../../types/navigation';

export interface BulkDeleteResult {
  ok: boolean;
  deletedIds: string[];
  failedIds: string[];
  error?: string;
}

interface DeleteConfirmationModalProps {
  items: ImportedMediaItem[] | null;
  onCancel: () => void;
  onConfirmBulkDelete: (
    items: ImportedMediaItem[]
  ) => Promise<BulkDeleteResult>;
  onDeletedIds?: (deletedIds: string[]) => void;
}

export const DeleteConfirmationModal: React.FC<
  DeleteConfirmationModalProps
> = ({ items, onCancel, onConfirmBulkDelete, onDeletedIds }) => {
  const prefersReducedMotion = useReducedMotion();
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const count = items?.length ?? 0;
  const resetKey = items ? items.map((i) => i.id).join(',') : '';

  useEffect(() => {
    setIsDeleting(false);
    setErrorMsg(null);
  }, [resetKey]);

  const singleItem = count === 1 ? items![0] : null;
  const singleNoun =
    singleItem?.category === 'videos'
      ? 'video'
      : singleItem?.category === 'documents'
        ? 'document'
        : 'image';

  const handleConfirm = async () => {
    if (!items || items.length === 0 || isDeleting) return;
    setIsDeleting(true);
    setErrorMsg(null);
    try {
      const result = await onConfirmBulkDelete(items);
      if (result.deletedIds.length > 0) {
        onDeletedIds?.(result.deletedIds);
      }
      if (!result.ok || result.failedIds.length > 0) {
        setErrorMsg(
          result.error ||
            'Could not delete selected media. Please check storage permissions and try again.'
        );
        setIsDeleting(false);
        return;
      }
      setIsDeleting(false);
      onCancel();
    } catch {
      setErrorMsg(
        'Could not delete selected media. Please check storage permissions and try again.'
      );
      setIsDeleting(false);
    }
  };

  return (
    <AnimatePresence>
      {items && items.length > 0 && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
        >
          {/* Dimmed backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.05 : 0.16 }}
            onClick={() => {
              if (!isDeleting) onCancel();
            }}
            className="fixed inset-0 bg-black/75"
          />

          {/* Monochrome Confirmation Card */}
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94 }
            }
            animate={{ opacity: 1, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.95 }
            }
            transition={{
              duration: prefersReducedMotion ? 0.06 : 0.18,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative z-10 w-full max-w-[330px] rounded-[22px] bg-[#0B0B0B] border border-[#555555] p-4"
          >
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full border border-[#555555] bg-black flex items-center justify-center text-white shrink-0">
                <Trash2
                  className="w-[18px] h-[18px]"
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
              </span>
              <div className="flex-1 min-w-0">
                <h2
                  id="delete-confirm-title"
                  className="text-[15.5px] font-semibold tracking-[-0.01em] text-white"
                >
                  {count === 1
                    ? `Delete 1 ${singleNoun}?`
                    : `Delete ${count} selected items?`}
                </h2>
                <p className="mt-1.5 text-[12.5px] leading-[1.45] text-[#A0A0A0]">
                  {count === 1 ? (
                    <>
                      <span className="text-white font-medium break-all">
                        {singleItem?.name}
                      </span>{' '}
                      will be permanently deleted from GalleryX, Wishlist, and
                      local storage.
                    </>
                  ) : (
                    <>
                      All{' '}
                      <span className="text-white font-semibold tabular-nums">
                        {count}
                      </span>{' '}
                      selected media items will be permanently deleted from
                      GalleryX, Wishlist, and local storage.
                    </>
                  )}
                </p>
              </div>
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-white/25 bg-white/[0.06] px-3 py-2 text-[12px] leading-snug text-white"
              >
                {errorMsg}
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={onCancel}
                className="min-h-[44px] rounded-full border border-[#555555] bg-black text-white text-[13px] font-medium hover:border-white/60 active:scale-[0.98] transition-all disabled:opacity-45"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirm()}
                className="min-h-[44px] rounded-full bg-white text-black text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#EAEAEA] active:scale-[0.98] transition-all disabled:opacity-55"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting</span>
                  </>
                ) : (
                  <span>Delete</span>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
