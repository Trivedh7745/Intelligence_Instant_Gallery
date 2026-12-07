import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from 'motion/react';
import { FolderPlus, Pencil } from 'lucide-react';
import { validateFolderName } from '../../utils/folderStorage';
import type { GalleryFolder } from '../../types/navigation';

interface FolderFormBottomSheetProps {
  isOpen: boolean;
  mode: 'create' | 'rename';
  initialName?: string;
  excludeFolderId?: string;
  existingFolders: GalleryFolder[];
  onClose: () => void;
  onSubmitName: (validName: string) => void;
}

export const FolderFormBottomSheet: React.FC<FolderFormBottomSheetProps> = ({
  isOpen,
  mode,
  initialName = '',
  excludeFolderId,
  existingFolders,
  onClose,
  onSubmitName,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const actionsRef = useRef<HTMLDivElement | null>(null);

  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(initialName);
    setError(null);
    const timer = window.setTimeout(() => {
      const el = inputRef.current;
      if (el) {
        el.focus({ preventScroll: true });
        if (mode === 'rename') {
          el.select();
        }
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [initialName, isOpen, mode]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleDragEnd = (
    _: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.y > 70 || info.velocity.y > 420) {
      onClose();
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateFolderName(
      name,
      existingFolders,
      excludeFolderId
    );
    if (validation.ok === false) {
      setError(validation.error);
      inputRef.current?.focus();
      return;
    }
    setError(null);
    onSubmitName(validation.name);
    onClose();
  };

  const isCreate = mode === 'create';

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[75] flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="folder-form-sheet-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.05 : 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75"
          />

          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
            animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
            transition={{
              duration: prefersReducedMotion ? 0.1 : 0.28,
              ease: [0.22, 1, 0.36, 1],
            }}
            drag={prefersReducedMotion ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.45 }}
            onDragEnd={handleDragEnd}
            className="relative z-10 w-full max-h-[88dvh] overflow-y-auto no-scrollbar bg-black border-t border-x border-white/20 rounded-t-[28px] px-4 pt-2.5 pb-6 shadow-2xl touch-pan-y"
            style={{
              paddingBottom: 'max(22px, env(safe-area-inset-bottom))',
            }}
          >
            <div
              className="w-10 h-1 rounded-full bg-white/30 mx-auto mb-3.5"
              aria-hidden="true"
            />

            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full border border-white/20 bg-white/[0.04] flex items-center justify-center text-white shrink-0">
                {isCreate ? (
                  <FolderPlus
                    className="w-[18px] h-[18px]"
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                ) : (
                  <Pencil
                    className="w-[17px] h-[17px]"
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <h2
                  id="folder-form-sheet-title"
                  className="text-[17px] font-semibold text-white tracking-[-0.015em]"
                >
                  {isCreate ? 'Create folder' : 'Rename folder'}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#A0A0A0]">
                  {isCreate
                    ? 'Create a space to organize your media.'
                    : 'Enter a new name for this folder.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-4">
              <label htmlFor="folder-name-input" className="sr-only">
                Folder name
              </label>
              <input
                id="folder-name-input"
                ref={inputRef}
                type="text"
                value={name}
                maxLength={60}
                onFocus={() => {
                  window.setTimeout(() => {
                    actionsRef.current?.scrollIntoView({
                      block: 'nearest',
                      behavior: 'smooth',
                    });
                  }, 120);
                }}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Folder name"
                aria-invalid={Boolean(error)}
                className={`w-full h-[46px] rounded-2xl bg-[#0B0B0B] border px-3.5 text-[14px] text-white placeholder:text-[#7A7A7A] focus:outline-none caret-white transition-colors ${
                  error
                    ? 'border-white/75'
                    : 'border-white/20 focus:border-white/75'
                }`}
              />

              {error && (
                <p
                  role="alert"
                  className="mt-2 text-[12px] leading-snug text-white/90 px-1"
                >
                  {error}
                </p>
              )}

              <div ref={actionsRef} className="mt-4 space-y-2">
                <button
                  type="submit"
                  className="w-full min-h-[46px] rounded-full bg-white text-black text-[13.5px] font-semibold hover:bg-[#EAEAEA] active:scale-[0.985] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
                >
                  {isCreate ? 'Create Folder' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full min-h-[44px] rounded-full border border-white/15 bg-black text-[#A0A0A0] text-[13px] font-medium hover:text-white hover:border-white/35 active:scale-[0.985] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  Cancel
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
