import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Folder,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { SelectionCheckbox } from '../common/SelectionCheckbox';
import { FolderDetailView } from './FolderDetailView';
import { FolderFormBottomSheet } from './FolderFormBottomSheet';
import { DeleteFolderModal } from './DeleteFolderModal';
import type { BulkDeleteResult } from '../common/DeleteConfirmationModal';
import type { GalleryFolder, ImportedMediaItem } from '../../types/navigation';

interface FolderSectionProps {
  folders: GalleryFolder[];
  folderCoverUrls: Record<string, string>;
  openedFolderId: string | null;
  onOpenFolder: (folderId: string | null) => void;
  allAvailableMedia: ImportedMediaItem[];
  onCreateFolder: (name: string) => void;
  onRenameFolder: (folderId: string, newName: string) => void;
  onSetFolderCover: (folderId: string, file: File) => void;
  onResetFolderCover: (folderId: string) => void;
  onDeleteFolders: (
    folders: GalleryFolder[],
    deleteMediaFiles: boolean
  ) => Promise<void> | void;
  onImportToFolder: (folderId: string, items: ImportedMediaItem[]) => void;
  onRemoveItemsFromFolder: (folderId: string, itemIds: string[]) => void;
  onMoveItemsToFolder: (
    fromFolderId: string,
    toFolderId: string,
    itemIds: string[]
  ) => void;
  onMoveItemsToHomeGallery: (fromFolderId: string, itemIds: string[]) => void;
  onCreateFolderAndMoveItems: (
    fromFolderId: string,
    newFolderName: string,
    itemIds: string[]
  ) => void;
  onBulkDeleteItems: (items: ImportedMediaItem[]) => Promise<BulkDeleteResult>;
  onSelectImage?: (
    media: ImportedMediaItem,
    originRect?: DOMRect | null,
    aspectRatio?: number
  ) => void;
  onSelectVideo?: (media: ImportedMediaItem) => void;
  onSelectDocument?: (media: ImportedMediaItem) => void;
}

const LONG_PRESS_THRESHOLD_MS = 600;
const MOVE_TOLERANCE_PX = 10;

export const FolderSection: React.FC<FolderSectionProps> = ({
  folders,
  folderCoverUrls,
  openedFolderId,
  onOpenFolder,
  allAvailableMedia,
  onCreateFolder,
  onRenameFolder,
  onSetFolderCover,
  onResetFolderCover,
  onDeleteFolders,
  onImportToFolder,
  onRemoveItemsFromFolder,
  onMoveItemsToFolder,
  onMoveItemsToHomeGallery,
  onCreateFolderAndMoveItems,
  onBulkDeleteItems,
  onSelectImage,
  onSelectVideo,
  onSelectDocument,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const [folderSearch, setFolderSearch] = useState('');
  const [isCreateSheetOpen, setIsCreateSheetOpen] = useState(false);
  const [renamingFolder, setRenamingFolder] = useState<GalleryFolder | null>(
    null
  );
  const [confirmDeleteFolders, setConfirmDeleteFolders] = useState<
    GalleryFolder[] | null
  >(null);
  const [brokenCoverIds, setBrokenCoverIds] = useState<Set<string>>(
    () => new Set()
  );

  // Folder card multi-selection (600ms long press)
  const [isFolderSelectionMode, setIsFolderSelectionMode] = useState(false);
  const [selectedFolderIds, setSelectedFolderIds] = useState<Set<string>>(
    () => new Set()
  );
  const [pressingFolderId, setPressingFolderId] = useState<string | null>(null);

  const holdTimerRef = useRef<number | null>(null);
  const suppressResetTimerRef = useRef<number | null>(null);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const isSelectionRef = useRef(isFolderSelectionMode);
  isSelectionRef.current = isFolderSelectionMode;
  const prevFoldersCountRef = useRef(folders.length);

  useEffect(() => {
    prevFoldersCountRef.current = folders.length;
  }, [folders.length]);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const clearSuppressTimer = useCallback(() => {
    if (suppressResetTimerRef.current !== null) {
      window.clearTimeout(suppressResetTimerRef.current);
      suppressResetTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearHoldTimer();
      clearSuppressTimer();
    };
  }, [clearHoldTimer, clearSuppressTimer]);

  const mediaById = useMemo(() => {
    const map = new Map<string, ImportedMediaItem>();
    for (const item of allAvailableMedia) {
      map.set(item.id, item);
    }
    return map;
  }, [allAvailableMedia]);

  const getItemsForFolder = useCallback(
    (folder: GalleryFolder): ImportedMediaItem[] => {
      const resolved: ImportedMediaItem[] = [];
      for (const id of folder.itemIds) {
        const match = mediaById.get(id);
        if (match) resolved.push(match);
      }
      return resolved;
    },
    [mediaById]
  );

  const openedFolder = useMemo(
    () => folders.find((f) => f.id === openedFolderId) || null,
    [folders, openedFolderId]
  );

  // If the currently opened folder was deleted, return cleanly to Folder main screen
  useEffect(() => {
    if (openedFolderId && !openedFolder) {
      onOpenFolder(null);
    }
  }, [onOpenFolder, openedFolder, openedFolderId]);

  const filteredFolders = useMemo(() => {
    const trimmed = folderSearch.trim().toLowerCase();
    const sorted = [...folders].sort((a, b) => b.createdAt - a.createdAt);
    if (!trimmed) return sorted;
    return sorted.filter((folder) =>
      folder.name.toLowerCase().includes(trimmed)
    );
  }, [folderSearch, folders]);

  const exitFolderSelectionMode = useCallback(() => {
    clearHoldTimer();
    clearSuppressTimer();
    setPressingFolderId(null);
    setSelectedFolderIds(new Set());
    setIsFolderSelectionMode(false);
  }, [clearHoldTimer, clearSuppressTimer]);

  const toggleFolderSelect = (folderId: string) => {
    setSelectedFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  };

  const allVisibleFoldersSelected =
    filteredFolders.length > 0 &&
    filteredFolders.every((f) => selectedFolderIds.has(f.id));

  const getFolderCardGestureProps = (folder: GalleryFolder) => ({
    onContextMenu: (e: React.SyntheticEvent) => {
      e.preventDefault();
    },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (isSelectionRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[role="checkbox"]')) {
        return;
      }

      clearHoldTimer();
      clearSuppressTimer();
      activePointerIdRef.current = e.pointerId;
      startPointRef.current = { x: e.clientX, y: e.clientY };
      longPressTriggeredRef.current = false;
      suppressNextClickRef.current = false;
      setPressingFolderId(folder.id);

      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        longPressTriggeredRef.current = true;
        suppressNextClickRef.current = true;
        setPressingFolderId(null);
        setIsFolderSelectionMode(true);
        setSelectedFolderIds((prev) => {
          const next = new Set(prev);
          next.add(folder.id);
          return next;
        });
      }, LONG_PRESS_THRESHOLD_MS);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      if (longPressTriggeredRef.current) return;
      const start = startPointRef.current;
      if (
        start &&
        Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_TOLERANCE_PX
      ) {
        clearHoldTimer();
        activePointerIdRef.current = null;
        setPressingFolderId(null);
        suppressNextClickRef.current = true;
        clearSuppressTimer();
        suppressResetTimerRef.current = window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 350);
      }
    },
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      if (!longPressTriggeredRef.current) {
        clearHoldTimer();
        activePointerIdRef.current = null;
        setPressingFolderId(null);
      }
    },
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      clearHoldTimer();
      activePointerIdRef.current = null;
      setPressingFolderId(null);
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      clearHoldTimer();
      activePointerIdRef.current = null;
      startPointRef.current = null;
      setPressingFolderId(null);
      if (longPressTriggeredRef.current) {
        suppressNextClickRef.current = true;
        clearSuppressTimer();
        suppressResetTimerRef.current = window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 350);
      }
    },
  });

  const deleteModalTotalMedia = useMemo(() => {
    if (!confirmDeleteFolders) return 0;
    const uniqueIds = new Set<string>();
    for (const folder of confirmDeleteFolders) {
      for (const item of getItemsForFolder(folder)) {
        uniqueIds.add(item.id);
      }
    }
    return uniqueIds.size;
  }, [confirmDeleteFolders, getItemsForFolder]);

  const cardSpringTransition = useMemo(
    () =>
      prefersReducedMotion
        ? { duration: 0.14 }
        : {
            type: 'spring' as const,
            stiffness: 420,
            damping: 32,
            mass: 0.8,
          },
    [prefersReducedMotion]
  );

  return (
    <>
      {openedFolder ? (
        <FolderDetailView
          folder={openedFolder}
          allFolders={folders}
          folderItems={getItemsForFolder(openedFolder)}
          hasCustomCover={Boolean(
            openedFolder.coverPhotoId &&
              folderCoverUrls[openedFolder.coverPhotoId] &&
              !brokenCoverIds.has(openedFolder.coverPhotoId)
          )}
          onBack={() => onOpenFolder(null)}
          onImportToFolder={onImportToFolder}
          onSetFolderCover={onSetFolderCover}
          onResetFolderCover={onResetFolderCover}
          onRenameFolder={(target) => setRenamingFolder(target)}
          onDeleteFolder={(target) => setConfirmDeleteFolders([target])}
          onRemoveItemsFromFolder={onRemoveItemsFromFolder}
          onMoveItemsToFolder={onMoveItemsToFolder}
          onMoveItemsToHomeGallery={onMoveItemsToHomeGallery}
          onCreateFolderAndMoveItems={onCreateFolderAndMoveItems}
          onBulkDeleteItems={onBulkDeleteItems}
          onSelectImage={onSelectImage}
          onSelectVideo={onSelectVideo}
          onSelectDocument={onSelectDocument}
        />
      ) : (
        <motion.div
          key="folder-main-screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="flex-1 min-h-0 flex flex-col"
        >
          {/* Constant Header + Search Bar */}
          <div className="shrink-0 z-30 px-4 pt-3 pb-2.5 bg-black">
            {/* Main Folder Screen Header (No GalleryX logo, No Import button) */}
            {isFolderSelectionMode ? (
              <header
                data-testid="folder-main-selection-toolbar"
                className="-mx-4 px-4 pb-2 bg-black border-b border-white/15 flex items-center justify-between gap-2 min-h-[44px]"
              >
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={exitFolderSelectionMode}
                  aria-label="Cancel folder selection"
                  className="w-9 h-9 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white hover:border-white/70 active:scale-[0.94] transition-all shrink-0"
                >
                  <X className="w-[16px] h-[16px]" strokeWidth={2} />
                </button>
                <span className="text-[14px] font-semibold text-white tabular-nums truncate">
                  {selectedFolderIds.size} selected
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={filteredFolders.length === 0}
                  onClick={() => {
                    if (allVisibleFoldersSelected) {
                      setSelectedFolderIds(new Set());
                    } else {
                      setSelectedFolderIds(
                        new Set(filteredFolders.map((f) => f.id))
                      );
                    }
                  }}
                  className="h-9 px-3 rounded-full border border-[#555555] bg-[#0B0B0B] text-[12px] font-medium text-white whitespace-nowrap hover:border-white/70 active:scale-[0.96] transition-all disabled:opacity-35"
                >
                  {allVisibleFoldersSelected ? 'Deselect all' : 'Select all'}
                </button>

                <button
                  type="button"
                  disabled={selectedFolderIds.size === 0}
                  onClick={() => {
                    const targets = folders.filter((f) =>
                      selectedFolderIds.has(f.id)
                    );
                    if (targets.length > 0) {
                      setConfirmDeleteFolders(targets);
                    }
                  }}
                  aria-label="Delete selected folders"
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all active:scale-[0.94] shrink-0 ${
                    selectedFolderIds.size > 0
                      ? 'border-white/80 bg-[#141414] text-white hover:border-white'
                      : 'border-[#555555] bg-[#0B0B0B] text-white/40 opacity-45'
                  }`}
                >
                  <Trash2 className="w-[16px] h-[16px]" strokeWidth={1.9} />
                </button>
              </div>
              </header>
            ) : (
              <header className="flex items-center justify-between min-h-[44px]">
                <h1 className="text-[24px] leading-none font-semibold tracking-[-0.025em] text-white select-none">
                  Folders
                </h1>

                <button
                  type="button"
                  onClick={() => setIsCreateSheetOpen(true)}
                  aria-label="Create folder"
                  className="w-10 h-10 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white hover:border-white/75 active:scale-[0.94] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 shrink-0"
                >
                  <Plus className="w-[19px] h-[19px]" strokeWidth={2} />
                </button>
              </header>
            )}

            {/* Folder Search Capsule */}
            <div className="mt-2.5">
              <div className="w-full h-[44px] rounded-full border border-white/25 focus-within:border-white/75 bg-black px-3.5 flex items-center gap-2.5 transition-colors">
                <Search
                  className="w-[16px] h-[16px] text-[#A0A0A0] shrink-0"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={folderSearch}
                  onChange={(e) => setFolderSearch(e.target.value)}
                  placeholder="Search folders..."
                  aria-label="Search folders"
                  className="flex-1 min-w-0 h-full bg-transparent text-[13px] text-white placeholder:text-[#A0A0A0] focus:outline-none caret-white"
                />
                {folderSearch.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFolderSearch('')}
                    aria-label="Clear folder search"
                    className="min-w-[30px] min-h-[30px] -mr-1 rounded-full flex items-center justify-center text-[#A0A0A0] hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.9} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Scrollable Folder Grid OR Empty States */}
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-2 pb-6">
            <AnimatePresence mode="wait" initial={false}>
              {folders.length === 0 ? (
                <motion.section
                  key="folder-empty-state"
                  aria-label="No folders created yet"
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.97, transition: { duration: 0.14 } }
                }
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="min-h-full flex flex-col items-center justify-center text-center px-4 py-10"
              >
                <div className="w-16 h-16 rounded-full border border-white/15 bg-white/[0.03] flex items-center justify-center text-[#A0A0A0]">
                  <Folder
                    className="w-7 h-7"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                </div>
                <h2 className="mt-5 text-[18px] font-semibold text-white tracking-[-0.01em]">
                  No folders yet
                </h2>
                <p className="mt-2 max-w-[29ch] text-[14px] leading-[1.45] text-[#A0A0A0]">
                  Create a folder to organize your photos, videos, and files.
                </p>
                <button
                  type="button"
                  onClick={() => setIsCreateSheetOpen(true)}
                  className="mt-6 min-h-[46px] px-7 rounded-full bg-white text-black text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#EAEAEA] active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
                >
                  <Plus className="w-4 h-4" strokeWidth={2.2} />
                  <span>Create Folder</span>
                </button>
              </motion.section>
            ) : filteredFolders.length === 0 ? (
              <motion.section
                key="folder-search-empty"
                aria-label="No matching folders"
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.14 } }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="min-h-full flex flex-col items-center justify-center text-center px-4 py-10"
              >
                <div className="w-14 h-14 rounded-full border border-white/15 bg-white/[0.03] flex items-center justify-center text-[#A0A0A0]">
                  <Search
                    className="w-6 h-6"
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                </div>
                <h2 className="mt-4 text-[16px] font-semibold text-white">
                  No folders found
                </h2>
                <p className="mt-1.5 max-w-[28ch] text-[13px] leading-[1.45] text-[#A0A0A0]">
                  No folders match &ldquo;{folderSearch.trim()}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => setFolderSearch('')}
                  className="mt-5 min-h-[40px] px-5 rounded-full border border-white/25 bg-black text-white text-[12.5px] font-medium hover:border-white/55 transition-colors"
                >
                  Clear search
                </button>
              </motion.section>
            ) : (
              <motion.div
                key="folder-grid"
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        scale: 0.94,
                        transition: { duration: 0.16, ease: [0.32, 0, 0.67, 0] },
                      }
                }
                className="mt-2 grid grid-cols-2 gap-3 pb-4 relative"
              >
                <AnimatePresence
                  mode="popLayout"
                  initial={
                    prevFoldersCountRef.current === 0 && folders.length > 0
                  }
                >
                  {filteredFolders.map((folder) => {
                    const items = getItemsForFolder(folder);
                    const coverUrl =
                      folder.coverPhotoId &&
                      !brokenCoverIds.has(folder.coverPhotoId)
                        ? folderCoverUrls[folder.coverPhotoId]
                        : undefined;
                    const isSelected =
                      isFolderSelectionMode && selectedFolderIds.has(folder.id);
                    const isPressing = pressingFolderId === folder.id;

                    return (
                      <motion.div
                        key={folder.id}
                        layout={prefersReducedMotion ? false : 'position'}
                        initial={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, scale: 0.92, y: 10 }
                        }
                        animate={{
                          opacity: 1,
                          scale: isPressing && !prefersReducedMotion ? 0.97 : 1,
                          y: 0,
                        }}
                        exit={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : {
                                opacity: 0,
                                scale: 0.9,
                                transition: {
                                  duration: 0.16,
                                  ease: [0.32, 0, 0.67, 0],
                                },
                              }
                        }
                        transition={{
                          layout: cardSpringTransition,
                          scale: cardSpringTransition,
                          y: cardSpringTransition,
                          opacity: { duration: 0.18, ease: 'easeOut' },
                        }}
                        role="button"
                        tabIndex={0}
                        data-folder-card-id={folder.id}
                        {...getFolderCardGestureProps(folder)}
                        style={{ WebkitTouchCallout: 'none' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (suppressNextClickRef.current) {
                            suppressNextClickRef.current = false;
                            return;
                          }
                          if (isFolderSelectionMode) {
                            toggleFolderSelect(folder.id);
                            return;
                          }
                          onOpenFolder(folder.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            if (isFolderSelectionMode) {
                              toggleFolderSelect(folder.id);
                              return;
                            }
                            onOpenFolder(folder.id);
                          }
                        }}
                        aria-label={
                          isFolderSelectionMode
                            ? `${isSelected ? 'Deselect' : 'Select'} ${folder.name}`
                            : `Open folder ${folder.name}, ${items.length} ${items.length === 1 ? 'item' : 'items'}`
                        }
                        className={`relative rounded-2xl bg-[#0B0B0B] border flex flex-col transition-colors cursor-pointer touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                          isSelected
                            ? 'border-white ring-2 ring-white/80'
                            : 'border-white/15 hover:border-white/35'
                        }`}
                      >
                        {/* Preview Surface — Custom cover if set, otherwise constant Folder icon */}
                        <div className="relative aspect-[4/3] w-full rounded-t-2xl overflow-hidden bg-[#050505] border-b border-white/10">
                          {coverUrl ? (
                            <img
                              src={coverUrl}
                              alt={`${folder.name} cover`}
                              draggable={false}
                              onError={() => {
                                if (!folder.coverPhotoId) return;
                                const failedId = folder.coverPhotoId;
                                setBrokenCoverIds((prev) => {
                                  const next = new Set(prev);
                                  next.add(failedId);
                                  return next;
                                });
                              }}
                              className="w-full h-full object-cover object-center pointer-events-none select-none"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#777777]">
                              <Folder
                                className="w-9 h-9"
                                strokeWidth={1.45}
                                aria-hidden="true"
                              />
                            </div>
                          )}

                      {isFolderSelectionMode && (
                        <div className="absolute top-2 right-2 z-10">
                          <SelectionCheckbox
                            checked={isSelected}
                            onToggle={() => toggleFolderSelect(folder.id)}
                            ariaLabel={`${isSelected ? 'Deselect' : 'Select'} ${folder.name}`}
                          />
                        </div>
                      )}
                    </div>

                    {/* Footer: Folder Icon, Name, Count */}
                    <div className="px-2.5 py-2.5 flex items-center gap-2 min-w-0">
                      <Folder
                        className="w-4 h-4 text-white/80 shrink-0"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />

                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-medium text-white truncate leading-tight">
                          {folder.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#A0A0A0] tabular-nums leading-tight">
                          {items.length} {items.length === 1 ? 'item' : 'items'}
                        </p>
                      </div>
                    </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
          </div>
        </motion.div>
      )}

      {/* Create Folder Bottom Sheet */}
      <FolderFormBottomSheet
        isOpen={isCreateSheetOpen}
        mode="create"
        existingFolders={folders}
        onClose={() => setIsCreateSheetOpen(false)}
        onSubmitName={(name) => onCreateFolder(name)}
      />

      {/* Rename Folder Bottom Sheet */}
      <FolderFormBottomSheet
        isOpen={Boolean(renamingFolder)}
        mode="rename"
        initialName={renamingFolder?.name ?? ''}
        excludeFolderId={renamingFolder?.id}
        existingFolders={folders}
        onClose={() => setRenamingFolder(null)}
        onSubmitName={(newName) => {
          if (renamingFolder) {
            onRenameFolder(renamingFolder.id, newName);
          }
        }}
      />

      {/* Delete Folder Confirmation Modal */}
      <DeleteFolderModal
        folders={confirmDeleteFolders}
        totalMediaCount={deleteModalTotalMedia}
        onCancel={() => setConfirmDeleteFolders(null)}
        onConfirmDelete={async (targetFolders, deleteFiles) => {
          await onDeleteFolders(targetFolders, deleteFiles);
          setConfirmDeleteFolders(null);
          exitFolderSelectionMode();
        }}
      />
    </>
  );
};
