import React, { useEffect, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from 'motion/react';
import { Folder, FolderPlus, Home, ChevronRight } from 'lucide-react';
import { validateFolderName } from '../../utils/folderStorage';
import type { GalleryFolder } from '../../types/navigation';

interface MoveToFolderSheetProps {
  isOpen: boolean;
  currentFolderId: string;
  selectedCount: number;
  folders: GalleryFolder[];
  onClose: () => void;
  onMoveToFolder: (targetFolderId: string) => void;
  onMoveToHomeGallery: () => void;
  onCreateFolderAndMove: (folderName: string) => void;
}

export const MoveToFolderSheet: React.FC<MoveToFolderSheetProps> = ({
  isOpen,
  currentFolderId,
  selectedCount,
  folders,
  onClose,
  onMoveToFolder,
  onMoveToHomeGallery,
  onCreateFolderAndMove,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [showNewInput, setShowNewInput] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setShowNewInput(false);
      setNewName('');
      setError(null);
    }
  }, [isOpen]);

  const otherFolders = folders.filter((f) => f.id !== currentFolderId);

  const handleDragEnd = (
    _: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.y > 70 || info.velocity.y > 420) {
      onClose();
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateFolderName(newName, folders);
    if (validation.ok === false) {
      setError(validation.error);
      return;
    }
    onCreateFolderAndMove(validation.name);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[75] flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="move-folder-sheet-title"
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
            className="relative z-10 w-full max-h-[82dvh] overflow-y-auto no-scrollbar bg-black border-t border-x border-white/20 rounded-t-[28px] px-4 pt-2.5 pb-6 shadow-2xl touch-pan-y"
            style={{
              paddingBottom: 'max(22px, env(safe-area-inset-bottom))',
            }}
          >
            <div
              className="w-10 h-1 rounded-full bg-white/30 mx-auto mb-3.5"
              aria-hidden="true"
            />

            <div className="px-0.5">
              <h2
                id="move-folder-sheet-title"
                className="text-[17px] font-semibold text-white tracking-[-0.015em]"
              >
                Move {selectedCount} {selectedCount === 1 ? 'item' : 'items'}
              </h2>
              <p className="mt-1 text-[12.5px] text-[#A0A0A0]">
                Choose a destination folder or move to Home gallery.
              </p>
            </div>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  onMoveToHomeGallery();
                  onClose();
                }}
                className="w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl border border-white/20 bg-black text-white flex items-center gap-3 text-left hover:border-white/45 active:scale-[0.985] transition-all"
              >
                <span className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center shrink-0">
                  <Home className="w-[17px] h-[17px]" strokeWidth={1.75} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13.5px] font-medium">
                    Home Gallery
                  </span>
                  <span className="block text-[11.5px] text-[#A0A0A0]">
                    Move out of this folder to Home
                  </span>
                </span>
                <ChevronRight
                  className="w-4 h-4 text-[#A0A0A0] shrink-0"
                  strokeWidth={1.85}
                />
              </button>

              {otherFolders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => {
                    onMoveToFolder(folder.id);
                    onClose();
                  }}
                  className="w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl border border-white/20 bg-black text-white flex items-center gap-3 text-left hover:border-white/45 active:scale-[0.985] transition-all"
                >
                  <span className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center shrink-0">
                    <Folder className="w-[17px] h-[17px]" strokeWidth={1.75} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13.5px] font-medium truncate">
                      {folder.name}
                    </span>
                    <span className="block text-[11.5px] text-[#A0A0A0] tabular-nums">
                      {folder.itemIds.length}{' '}
                      {folder.itemIds.length === 1 ? 'item' : 'items'}
                    </span>
                  </span>
                  <ChevronRight
                    className="w-4 h-4 text-[#A0A0A0] shrink-0"
                    strokeWidth={1.85}
                  />
                </button>
              ))}

              {!showNewInput ? (
                <button
                  type="button"
                  onClick={() => setShowNewInput(true)}
                  className="w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl border border-dashed border-white/25 bg-black text-white flex items-center gap-3 text-left hover:border-white/50 active:scale-[0.985] transition-all"
                >
                  <span className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center shrink-0">
                    <FolderPlus
                      className="w-[17px] h-[17px]"
                      strokeWidth={1.75}
                    />
                  </span>
                  <span className="text-[13.5px] font-medium">
                    Create new folder & move
                  </span>
                </button>
              ) : (
                <form
                  onSubmit={handleCreateSubmit}
                  className="rounded-2xl border border-white/25 bg-[#0B0B0B] p-3 space-y-2.5"
                >
                  <input
                    type="text"
                    autoFocus
                    value={newName}
                    maxLength={60}
                    onChange={(e) => {
                      setNewName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="New folder name"
                    className="w-full h-[42px] rounded-xl bg-black border border-white/20 px-3 text-[13.5px] text-white placeholder:text-[#7A7A7A] focus:outline-none focus:border-white/75"
                  />
                  {error && (
                    <p role="alert" className="text-[11.5px] text-white/90">
                      {error}
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewInput(false);
                        setError(null);
                      }}
                      className="min-h-[38px] rounded-full border border-white/20 text-[12.5px] text-[#A0A0A0] hover:text-white"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="min-h-[38px] rounded-full bg-white text-black text-[12.5px] font-semibold hover:bg-[#EAEAEA]"
                    >
                      Create & Move
                    </button>
                  </div>
                </form>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-3.5 w-full min-h-[44px] rounded-full border border-white/15 bg-black text-[#A0A0A0] text-[13px] font-medium hover:text-white hover:border-white/35 active:scale-[0.985] transition-all"
            >
              Cancel
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
