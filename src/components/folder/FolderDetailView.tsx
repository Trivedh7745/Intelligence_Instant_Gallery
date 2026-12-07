import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  Folder,
  FolderInput,
  FolderMinus,
  Image as ImageIcon,
  MoreVertical,
  Pencil,
  Play,
  FileText,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MediaDateGroupList } from '../home/MediaDateGroupList';
import { ImportBottomSheet } from '../home/ImportBottomSheet';
import { SelectionOverflowMenu } from '../common/SelectionOverflowMenu';
import {
  DeleteConfirmationModal,
  type BulkDeleteResult,
} from '../common/DeleteConfirmationModal';
import { MoveToFolderSheet } from './MoveToFolderSheet';
import { useLongPressMediaAction } from '../../hooks/useLongPressMediaAction';
import { classifyFileType } from '../../utils/fileTypeClassifier';
import { sortImportedItemsByCategory } from '../../utils/importClassifier';
import { shareMediaItems } from '../../utils/nativeShare';
import type {
  GalleryFolder,
  ImportedMediaItem,
  MediaCategory,
} from '../../types/navigation';

interface FolderDetailViewProps {
  folder: GalleryFolder;
  allFolders: GalleryFolder[];
  folderItems: ImportedMediaItem[];
  hasCustomCover?: boolean;
  startInSelectionMode?: boolean;
  onConsumeStartInSelectionMode?: () => void;
  onBack: () => void;
  onImportToFolder: (folderId: string, items: ImportedMediaItem[]) => void;
  onSetFolderCover?: (folderId: string, file: File) => void;
  onResetFolderCover?: (folderId: string) => void;
  onRenameFolder: (folder: GalleryFolder) => void;
  onDeleteFolder: (folder: GalleryFolder) => void;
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

const CATEGORIES: {
  id: MediaCategory;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'images', label: 'Images', icon: ImageIcon },
  { id: 'videos', label: 'Videos', icon: Play },
  { id: 'documents', label: 'Documents', icon: FileText },
];

export const FolderDetailView: React.FC<FolderDetailViewProps> = ({
  folder,
  allFolders,
  folderItems,
  hasCustomCover = false,
  startInSelectionMode = false,
  onConsumeStartInSelectionMode,
  onBack,
  onImportToFolder,
  onSetFolderCover,
  onResetFolderCover,
  onRenameFolder,
  onDeleteFolder,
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
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] =
    useState<MediaCategory>('images');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMoveSheetOpen, setIsMoveSheetOpen] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const shareToastTimerRef = useRef<number | null>(null);

  const {
    pressingItemId,
    isSelectionMode,
    selectedIds,
    selectedCount,
    selectedItems,
    confirmDeleteItems,
    setConfirmDeleteItems,
    getItemGestureProps,
    consumeSuppressedClick,
    toggleSelectId,
    selectAllIds,
    deselectAll,
    exitSelectionMode,
    openBulkDeleteConfirm,
    applyDeletedIds,
  } = useLongPressMediaAction(folderItems);

  const [manualSelectionMode, setManualSelectionMode] = useState(
    Boolean(startInSelectionMode && folderItems.length > 0)
  );
  const prevFolderIdRef = React.useRef(folder.id);

  useEffect(() => {
    return () => {
      if (shareToastTimerRef.current !== null) {
        window.clearTimeout(shareToastTimerRef.current);
      }
    };
  }, []);

  // Reset transient menu/filter state only when switching to a different folder
  useEffect(() => {
    if (prevFolderIdRef.current !== folder.id) {
      prevFolderIdRef.current = folder.id;
      setSearchQuery('');
      setSelectedCategory('images');
      setIsMenuOpen(false);
      setIsMoveSheetOpen(false);
      exitSelectionMode();
      setManualSelectionMode(false);
    }
  }, [folder.id, exitSelectionMode]);

  useEffect(() => {
    if (startInSelectionMode) {
      if (folderItems.length > 0) {
        setManualSelectionMode(true);
      }
      onConsumeStartInSelectionMode?.();
    }
  }, [folderItems.length, onConsumeStartInSelectionMode, startInSelectionMode]);

  useEffect(() => {
    if (isSelectionMode) {
      setManualSelectionMode(true);
    }
  }, [isSelectionMode]);

  const effectiveSelectionMode =
    (isSelectionMode || manualSelectionMode) && folderItems.length > 0;

  const handleExitSelection = () => {
    setManualSelectionMode(false);
    exitSelectionMode();
  };

  const showShareFeedback = (message: string) => {
    if (shareToastTimerRef.current !== null) {
      window.clearTimeout(shareToastTimerRef.current);
    }
    setShareToast(message);
    shareToastTimerRef.current = window.setTimeout(() => {
      shareToastTimerRef.current = null;
      setShareToast(null);
    }, 2600);
  };

  const handleShareSelected = async () => {
    if (selectedItems.length === 0) return;
    const result = await shareMediaItems(selectedItems);
    if (result.message) {
      showShareFeedback(result.message);
    }
    if (result.status === 'shared' || result.status === 'downloaded') {
      handleExitSelection();
    }
  };

  const selectCategory = (category: MediaCategory) => {
    setSelectedCategory(category);
  };

  const filteredItems = useMemo(() => {
    const sorted = sortImportedItemsByCategory(folderItems);
    const trimmed = searchQuery.trim().toLowerCase();

    return sorted.filter((item) => {
      if (item.category !== selectedCategory) {
        return false;
      }
      if (!trimmed) return true;
      const fileInfo = classifyFileType(
        item.name,
        item.mimeType,
        item.extension
      );
      const haystack = `${item.name} ${fileInfo.badgeText} ${fileInfo.label} ${item.extension}`.toLowerCase();
      return haystack.includes(trimmed);
    });
  }, [folderItems, searchQuery, selectedCategory]);

  const allVisibleSelected = useMemo(() => {
    if (filteredItems.length === 0) return false;
    return filteredItems.every((item) => selectedIds.has(item.id));
  }, [filteredItems, selectedIds]);

  const selectedIdList = useMemo(() => Array.from(selectedIds), [selectedIds]);
  const itemCount = folderItems.length;

  return (
    <motion.div
      key={`folder-detail-${folder.id}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.14 } }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="flex-1 min-h-0 flex flex-col"
    >
      {/* Constant Top Header + Search + Category Filters */}
      <div className="shrink-0 z-30 px-4 pt-3 pb-2.5 bg-black">
        {/* Top Header */}
        {effectiveSelectionMode ? (
          <header
            data-testid="folder-selection-toolbar"
            className="-mx-4 px-4 pb-2 bg-black border-b border-white/15 flex items-center justify-between gap-2 min-h-[44px]"
          >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleExitSelection}
              aria-label="Cancel selection"
              className="w-9 h-9 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white hover:border-white/70 active:scale-[0.94] transition-all shrink-0"
            >
              <X className="w-[16px] h-[16px]" strokeWidth={2} />
            </button>
            <span className="text-[14px] font-semibold text-white tabular-nums truncate">
              {selectedCount} selected
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={filteredItems.length === 0}
              onClick={() => {
                if (allVisibleSelected) {
                  deselectAll();
                } else {
                  selectAllIds(filteredItems.map((entry) => entry.id));
                }
              }}
              className="h-9 px-3 rounded-full border border-[#555555] bg-[#0B0B0B] text-[12px] font-medium text-white whitespace-nowrap hover:border-white/70 active:scale-[0.96] transition-all disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              {allVisibleSelected ? 'Deselect all' : 'Select all'}
            </button>

            <SelectionOverflowMenu
              selectedCount={selectedCount}
              onShare={handleShareSelected}
              onDelete={openBulkDeleteConfirm}
              testId="folder-selection-overflow-trigger"
            />
          </div>
          </header>
        ) : (
          <header className="flex items-center justify-between gap-2 min-h-[44px]">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Folders"
              className="min-w-[40px] min-h-[40px] -ml-2 flex items-center justify-center rounded-full text-white hover:bg-white/[0.08] active:scale-[0.95] transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <ArrowLeft className="w-5 h-5" strokeWidth={1.9} />
            </button>

            <div className="min-w-0 flex-1">
              <h1 className="text-[18px] leading-tight font-semibold tracking-[-0.02em] text-white truncate">
                {folder.name}
              </h1>
              <p className="text-[11px] leading-tight text-[#A0A0A0] tabular-nums">
                {itemCount} {itemCount === 1 ? 'item' : 'items'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 relative">
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              aria-label="Import media to folder"
              className="h-[36px] px-3 rounded-full bg-white text-black text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#EAEAEA] active:scale-[0.97] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              <Upload className="w-[13.5px] h-[13.5px]" strokeWidth={2} />
              <span>Import</span>
            </button>

            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              aria-label="Folder options"
              aria-expanded={isMenuOpen}
              className="w-9 h-9 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white hover:border-white/70 active:scale-[0.94] transition-all shrink-0"
            >
              <MoreVertical className="w-4 h-4" strokeWidth={1.9} />
            </button>

            {isMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setIsMenuOpen(false)}
                />
                <div
                  role="menu"
                  className="absolute right-0 top-[44px] z-40 w-[196px] rounded-2xl bg-[#0B0B0B] border border-[#555555] divide-y divide-white/10 shadow-2xl overflow-hidden"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      coverInputRef.current?.click();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left text-[13px] text-white hover:bg-white/[0.06] transition-colors"
                  >
                    <ImageIcon className="w-4 h-4 text-[#A0A0A0]" strokeWidth={1.8} />
                    <span>Set folder photo</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onRenameFolder(folder);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left text-[13px] text-white hover:bg-white/[0.06] transition-colors"
                  >
                    <Pencil className="w-4 h-4 text-[#A0A0A0]" strokeWidth={1.8} />
                    <span>Rename folder</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onDeleteFolder(folder);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left text-[13px] text-white hover:bg-white/[0.06] transition-colors"
                  >
                    <Trash2 className="w-4 h-4 text-[#A0A0A0]" strokeWidth={1.8} />
                    <span>Delete folder</span>
                  </button>

                  {hasCustomCover && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onResetFolderCover?.(folder.id);
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left text-[13px] text-[#BDBDBD] hover:text-white hover:bg-white/[0.06] transition-colors"
                    >
                      <RotateCcw className="w-4 h-4 text-[#A0A0A0]" strokeWidth={1.8} />
                      <span>Reset folder photo</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </header>
      )}

        {/* Hidden Single-Image Picker for Folder Cover Photo */}
        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          aria-label="Choose custom folder cover photo"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            onSetFolderCover?.(folder.id, file);
          }}
          className="hidden"
        />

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
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search in ${folder.name}...`}
              aria-label={`Search in ${folder.name}`}
              className="flex-1 min-w-0 h-full bg-transparent text-[13px] text-white placeholder:text-[#A0A0A0] focus:outline-none caret-white"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear folder search"
                className="min-w-[30px] min-h-[30px] -mr-1 rounded-full flex items-center justify-center text-[#A0A0A0] hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.9} />
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Capsules */}
        <div
          role="group"
          aria-label="Folder media category filters"
          className="mt-3 grid grid-cols-[1fr_1fr_1.18fr] gap-1.5 sm:gap-2"
        >
          {CATEGORIES.map((category) => {
            const Icon = category.icon;
            const isSelected = selectedCategory === category.id;

            return (
              <button
                key={category.id}
                type="button"
                onClick={() => selectCategory(category.id)}
                aria-pressed={isSelected}
                className={`py-1.5 px-1.5 rounded-full border inline-flex items-center justify-center gap-1 sm:gap-1.5 text-[11.5px] sm:text-[12px] font-medium whitespace-nowrap transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  isSelected
                    ? 'border-white bg-white/[0.14] text-white'
                    : 'border-white/20 bg-black text-white/90 hover:border-white/40 hover:bg-white/[0.03]'
                }`}
              >
                <Icon
                  className="w-[13px] h-[13px] sm:w-[14px] sm:h-[14px] text-white shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{category.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Content Area: Empty State, Filtered Empty State, or Populated Date-Grouped Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-2 pb-6">
        {folderItems.length === 0 ? (
          <section
            aria-label="Empty folder"
            className="min-h-full flex flex-col items-center justify-center text-center px-4 py-10"
          >
            <div className="w-16 h-16 rounded-full border border-white/15 bg-white/[0.03] flex items-center justify-center text-[#A0A0A0]">
              <Folder className="w-7 h-7" strokeWidth={1.6} aria-hidden="true" />
            </div>
            <h2 className="mt-5 text-[18px] font-semibold text-white tracking-[-0.01em]">
              This folder is empty
            </h2>
            <p className="mt-2 max-w-[29ch] text-[14px] leading-[1.45] text-[#A0A0A0]">
              Import your photos, videos or files to get started.
            </p>
          </section>
        ) : filteredItems.length === 0 ? (
          <section
            aria-label="No matching media"
            className="min-h-full flex flex-col items-center justify-center text-center px-4 py-10"
          >
          <div className="w-14 h-14 rounded-full border border-white/15 bg-white/[0.03] flex items-center justify-center text-[#A0A0A0]">
            <Search className="w-6 h-6" strokeWidth={1.6} aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-[16px] font-semibold text-white">
            {searchQuery.trim()
              ? 'No matching media'
              : `No ${selectedCategory} in this folder`}
          </h2>
          <p className="mt-1.5 max-w-[28ch] text-[13px] leading-[1.45] text-[#A0A0A0]">
            {searchQuery.trim()
              ? 'Try another filename or clear your search filter.'
              : `Import ${selectedCategory} or switch category filters to view other items in this folder.`}
          </p>
          {searchQuery.trim() && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-5 min-h-[40px] px-5 rounded-full border border-white/25 bg-black text-white text-[12.5px] font-medium hover:border-white/55 transition-colors"
            >
              Clear search
            </button>
          )}
          </section>
        ) : (
          <MediaDateGroupList
            filteredItems={filteredItems}
            selectedCategory={selectedCategory}
            isSelectionMode={effectiveSelectionMode}
            selectedIds={selectedIds}
            pressingItemId={pressingItemId}
            getItemGestureProps={getItemGestureProps}
            consumeSuppressedClick={consumeSuppressedClick}
            onToggleSelectId={toggleSelectId}
            onSelectImage={onSelectImage}
            onSelectVideo={onSelectVideo}
            onSelectDocument={onSelectDocument}
            className="space-y-6 pb-4"
          />
        )}
      </div>

      {/* Contextual Selection Action Bar (folder-specific Move & Remove actions) */}
      {effectiveSelectionMode && (
        <div
          aria-label="Folder selection actions"
          className="shrink-0 z-30 px-4 pt-2 pb-1.5 bg-black"
        >
          <div className="rounded-2xl bg-[#0B0B0B]/95 border border-[#555555] p-1.5 grid grid-cols-2 gap-1.5 shadow-2xl">
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={() => setIsMoveSheetOpen(true)}
              className="min-h-[40px] px-2 rounded-xl bg-black border border-white/15 text-[11.5px] font-medium text-white inline-flex items-center justify-center gap-1.5 hover:border-white/45 active:scale-[0.97] disabled:opacity-40 transition-all"
            >
              <FolderInput className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />
              <span className="truncate">Move</span>
            </button>

            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={() => {
                onRemoveItemsFromFolder(folder.id, selectedIdList);
                handleExitSelection();
              }}
              className="min-h-[40px] px-2 rounded-xl bg-black border border-white/15 text-[11.5px] font-medium text-white inline-flex items-center justify-center gap-1.5 hover:border-white/45 active:scale-[0.97] disabled:opacity-40 transition-all"
            >
              <FolderMinus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />
              <span className="truncate">Remove</span>
            </button>
          </div>
        </div>
      )}

      {/* Share Feedback Toast */}
      <AnimatePresence>
        {shareToast && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.16 }}
            className="fixed bottom-[132px] min-[420px]:bottom-[148px] left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-[#111111]/95 border border-[#555555] shadow-2xl text-[12px] text-white whitespace-nowrap pointer-events-none"
          >
            {shareToast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Folder Import Bottom Sheet ("Add media") */}
      <ImportBottomSheet
        variant="folder"
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImportItems={(items) => onImportToFolder(folder.id, items)}
      />

      {/* Move Selected Media Sheet */}
      <MoveToFolderSheet
        isOpen={isMoveSheetOpen}
        currentFolderId={folder.id}
        selectedCount={selectedCount}
        folders={allFolders}
        onClose={() => setIsMoveSheetOpen(false)}
        onMoveToFolder={(targetFolderId) => {
          onMoveItemsToFolder(folder.id, targetFolderId, selectedIdList);
          handleExitSelection();
        }}
        onMoveToHomeGallery={() => {
          onMoveItemsToHomeGallery(folder.id, selectedIdList);
          handleExitSelection();
        }}
        onCreateFolderAndMove={(newName) => {
          onCreateFolderAndMoveItems(folder.id, newName, selectedIdList);
          handleExitSelection();
        }}
      />

      {/* Destructive File Deletion Confirmation Modal */}
      <DeleteConfirmationModal
        items={confirmDeleteItems}
        onCancel={() => setConfirmDeleteItems(null)}
        onConfirmBulkDelete={onBulkDeleteItems}
        onDeletedIds={(deletedIds) => {
          applyDeletedIds(deletedIds);
          if (selectedCount <= deletedIds.length) {
            setManualSelectionMode(false);
          }
        }}
      />
    </motion.div>
  );
};
