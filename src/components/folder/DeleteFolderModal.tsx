import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Trash2, Check, Loader2 } from 'lucide-react';
import type { GalleryFolder } from '../../types/navigation';

interface DeleteFolderModalProps {
  folders: GalleryFolder[] | null;
  totalMediaCount: number;
  onCancel: () => void;
  onConfirmDelete: (
    folders: GalleryFolder[],
    deleteMediaFiles: boolean
  ) => Promise<void> | void;
}

export const DeleteFolderModal: React.FC<DeleteFolderModalProps> = ({
  folders,
  totalMediaCount,
  onCancel,
  onConfirmDelete,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [deleteFiles, setDeleteFiles] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const count = folders?.length ?? 0;
  const resetKey = folders ? folders.map((f) => f.id).join(',') : '';

  useEffect(() => {
    setDeleteFiles(false);
    setIsDeleting(false);
  }, [resetKey]);

  const singleFolder = count === 1 ? folders![0] : null;

  const handleConfirm = async () => {
    if (!folders || folders.length === 0 || isDeleting) return;
    setIsDeleting(true);
    try {
      await onConfirmDelete(folders, deleteFiles);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AnimatePresence>
      {folders && folders.length > 0 && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-folder-title"
        >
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
            className="relative z-10 w-full max-w-[336px] rounded-[22px] bg-[#0B0B0B] border border-[#555555] p-4"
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
                  id="delete-folder-title"
                  className="text-[15.5px] font-semibold tracking-[-0.01em] text-white"
                >
                  {count === 1
                    ? `Delete "${singleFolder?.name}"?`
                    : `Delete ${count} folders?`}
                </h2>
                <p className="mt-1.5 text-[12.5px] leading-[1.45] text-[#A0A0A0]">
                  Deleting {count === 1 ? 'this folder' : 'these folders'} only
                  removes the folder organization. Your original photos, videos,
                  and files are preserved in GalleryX unless you choose to
                  delete them below.
                </p>
              </div>
            </div>

            {totalMediaCount > 0 && (
              <button
                type="button"
                role="checkbox"
                aria-checked={deleteFiles}
                onClick={() => setDeleteFiles((prev) => !prev)}
                className="mt-3.5 w-full rounded-xl border border-white/15 bg-black/70 px-3 py-2.5 flex items-start gap-2.5 text-left hover:border-white/35 transition-colors"
              >
                <span
                  className={`mt-0.5 w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors ${
                    deleteFiles
                      ? 'bg-white border-white text-black'
                      : 'border-white/40 bg-transparent'
                  }`}
                >
                  {deleteFiles && <Check className="w-3 h-3" strokeWidth={2.8} />}
                </span>
                <span className="text-[12px] leading-snug text-white/90">
                  Also permanently delete{' '}
                  <span className="font-semibold tabular-nums">
                    {totalMediaCount}
                  </span>{' '}
                  {totalMediaCount === 1 ? 'file' : 'files'} inside from
                  GalleryX and local storage
                </span>
              </button>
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
                  <span>Delete Folder</span>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
