import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { User, LogOut, X } from 'lucide-react';
import { HomeBottomNav } from '../components/home/HomeBottomNav';
import { GalleryMediaSection } from '../components/home/GalleryMediaSection';
import { FolderSection } from '../components/folder/FolderSection';
import { ImportBottomSheet } from '../components/home/ImportBottomSheet';
import { LockedVaultView } from '../components/vault/LockedVaultView';
import { MediaActionCard } from '../components/common/MediaActionCard';
import { SelectionOverflowMenu } from '../components/common/SelectionOverflowMenu';
import {
  DeleteConfirmationModal,
  type BulkDeleteResult,
} from '../components/common/DeleteConfirmationModal';
import { useLongPressMediaAction } from '../hooks/useLongPressMediaAction';
import { sortImportedItemsByCategory } from '../utils/importClassifier';
import { shareMediaItems } from '../utils/nativeShare';
import type {
  GalleryFolder,
  HomeTabId,
  ImportedMediaItem,
  MediaCategory,
} from '../types/navigation';

interface HomeScreenProps {
  activeTab: HomeTabId;
  onChangeTab: (tab: HomeTabId) => void;
  isVaultUnlocked: boolean;
  onUnlockVault: () => void;
  importedItems: ImportedMediaItem[];
  vaultItems: ImportedMediaItem[];
  folderMediaItems: ImportedMediaItem[];
  folders: GalleryFolder[];
  folderCoverUrls: Record<string, string>;
  openedFolderId: string | null;
  onOpenFolder: (folderId: string | null) => void;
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
  wishlistIds: Set<string>;
  onImportItems: (items: ImportedMediaItem[]) => void;
  onImportVaultItems: (items: ImportedMediaItem[]) => void;
  onSelectImage?: (
    media: ImportedMediaItem,
    originRect?: DOMRect | null,
    aspectRatio?: number,
    source?: 'gallery' | 'vault' | 'folder'
  ) => void;
  onSelectVideo?: (
    media: ImportedMediaItem,
    source?: 'gallery' | 'vault' | 'folder'
  ) => void;
  onSelectDocument?: (
    media: ImportedMediaItem,
    source?: 'gallery' | 'vault' | 'folder'
  ) => void;
  onToggleWishlist: (item: ImportedMediaItem) => void;
  onBulkDeleteItems: (items: ImportedMediaItem[]) => Promise<BulkDeleteResult>;
  onOpenWishlist?: () => void;
  onSignOut: () => void;
  onOpenAISearch?: () => void;
  onOpenVaultAISearch?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  activeTab,
  onChangeTab,
  isVaultUnlocked,
  onUnlockVault,
  importedItems,
  vaultItems,
  folderMediaItems,
  folders,
  folderCoverUrls,
  openedFolderId,
  onOpenFolder,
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
  wishlistIds: _wishlistIds,
  onImportItems,
  onImportVaultItems,
  onSelectImage,
  onSelectVideo,
  onSelectDocument,
  onToggleWishlist: _onToggleWishlist,
  onBulkDeleteItems,
  onOpenWishlist,
  onSignOut,
  onOpenAISearch,
  onOpenVaultAISearch,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const [selectedCategory, setSelectedCategory] =
    useState<MediaCategory>('images');
  const [vaultSelectedCategory, setVaultSelectedCategory] =
    useState<MediaCategory>('images');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const shareToastTimerRef = useRef<number | null>(null);

  const isVaultGalleryActive = activeTab === 'vault' && isVaultUnlocked;
  const activeCollectionItems = useMemo(
    () => (isVaultGalleryActive ? vaultItems : importedItems),
    [importedItems, isVaultGalleryActive, vaultItems]
  );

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
  } = useLongPressMediaAction(activeCollectionItems);

  useEffect(() => {
    return () => {
      if (shareToastTimerRef.current !== null) {
        window.clearTimeout(shareToastTimerRef.current);
      }
    };
  }, []);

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
      exitSelectionMode();
    }
  };

  const toggleHomeCategory = (category: MediaCategory) => {
    setSelectedCategory(category);
  };

  const toggleVaultCategory = (category: MediaCategory) => {
    setVaultSelectedCategory(category);
  };

  const filteredHomeItems = useMemo(() => {
    const sorted = sortImportedItemsByCategory(importedItems);
    return sorted.filter((item) => item.category === selectedCategory);
  }, [importedItems, selectedCategory]);

  const filteredVaultItems = useMemo(() => {
    const sorted = sortImportedItemsByCategory(vaultItems);
    return sorted.filter((item) => item.category === vaultSelectedCategory);
  }, [vaultItems, vaultSelectedCategory]);

  const activeFilteredItems = isVaultGalleryActive
    ? filteredVaultItems
    : filteredHomeItems;

  const allVisibleSelected = useMemo(() => {
    if (activeFilteredItems.length === 0) return false;
    return activeFilteredItems.every((item) => selectedIds.has(item.id));
  }, [activeFilteredItems, selectedIds]);

  const supportsGalleryHeaderActions =
    activeTab === 'home' || isVaultGalleryActive;

  const allAvailableFolderMedia = useMemo(
    () => [...importedItems, ...folderMediaItems],
    [folderMediaItems, importedItems]
  );

  const renderTabPlaceholder = (
    tab: 'profile',
    title: string,
    description: string,
    Icon: React.FC<{ className?: string; strokeWidth?: number }>
  ) => (
    <motion.section
      key={`tab-${tab}`}
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col items-center justify-center text-center px-6 py-8"
    >
      <div className="w-16 h-16 rounded-full border border-white/15 bg-white/[0.03] flex items-center justify-center text-[#A0A0A0]">
        <Icon className="w-7 h-7" strokeWidth={1.6} aria-hidden="true" />
      </div>
      <h2 className="mt-5 text-[18px] font-semibold text-white tracking-[-0.01em]">
        {title}
      </h2>
      <p className="mt-2 max-w-[28ch] text-[14px] leading-[1.45] text-[#A0A0A0]">
        {description}
      </p>

      <button
        type="button"
        onClick={onSignOut}
        className="mt-7 min-h-[48px] px-7 rounded-full border border-white/25 bg-black text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:border-white/55 hover:bg-white/[0.04] active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        <LogOut className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        <span>Sign Out</span>
      </button>
    </motion.section>
  );

  return (
    <motion.div
      key="home-screen"
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.14 } }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="flex-1 h-full min-h-0 w-full bg-black text-white flex flex-col overflow-hidden"
    >
      <div className="w-full flex-1 min-h-0 flex flex-col">
        {/* Top Minimal Header — Hidden on Folder tab (FolderSection renders its own Folders/FolderDetail header) */}
        {activeTab !== 'folder' &&
          (supportsGalleryHeaderActions && isSelectionMode ? (
            <header
              data-testid="multi-selection-toolbar"
              className="shrink-0 z-30 px-4 pt-3 pb-2 bg-black border-b border-white/15 flex items-center justify-between gap-2 min-h-[54px]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={exitSelectionMode}
                  aria-label="Cancel selection"
                  className="w-9 h-9 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white hover:border-white/70 active:scale-[0.94] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 shrink-0"
                >
                  <X
                    className="w-[16px] h-[16px]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </button>
                <span
                  data-testid="selection-count"
                  className="text-[14px] font-semibold text-white tabular-nums truncate"
                >
                  {selectedCount} selected
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={activeFilteredItems.length === 0}
                  onClick={() => {
                    if (allVisibleSelected) {
                      deselectAll();
                    } else {
                      selectAllIds(activeFilteredItems.map((entry) => entry.id));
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
                />
              </div>
            </header>
          ) : (
            <header className="shrink-0 z-30 px-4 pt-3 pb-2 bg-black flex items-center justify-between min-h-[54px]">
              <h1 className="text-[26px] leading-none font-semibold tracking-[-0.03em] text-white select-none">
                <span>Gallery</span>
                <span className="font-medium text-[#BDBDBD]">X</span>
              </h1>

              {supportsGalleryHeaderActions && (
                <MediaActionCard
                  mediaId={
                    isVaultGalleryActive
                      ? 'vault-wishlist-entry'
                      : 'home-wishlist-entry'
                  }
                  mode="wishlist"
                  isWishlisted={false}
                  animateFromWishlist={false}
                  ariaLabel="Open Wishlist"
                  onToggleWishlist={() => onOpenWishlist?.()}
                />
              )}
            </header>
          ))}

        <AnimatePresence mode="wait">
          {activeTab === 'home' ? (
            <GalleryMediaSection
              key="tab-home"
              sectionKey="tab-home"
              mode="home"
              items={importedItems}
              filteredItems={filteredHomeItems}
              selectedCategory={selectedCategory}
              onToggleCategory={toggleHomeCategory}
              onOpenSearch={onOpenAISearch}
              onOpenImport={() => setIsImportOpen(true)}
              isSelectionMode={isSelectionMode}
              selectedIds={selectedIds}
              pressingItemId={pressingItemId}
              getItemGestureProps={getItemGestureProps}
              consumeSuppressedClick={consumeSuppressedClick}
              onToggleSelectId={toggleSelectId}
              onSelectImage={(item, rect, ar) =>
                onSelectImage?.(item, rect, ar, 'gallery')
              }
              onSelectVideo={(item) => onSelectVideo?.(item, 'gallery')}
              onSelectDocument={(item) => onSelectDocument?.(item, 'gallery')}
            />
          ) : activeTab === 'vault' ? (
            isVaultUnlocked ? (
              <GalleryMediaSection
                key="tab-vault-unlocked"
                sectionKey="tab-vault-unlocked"
                mode="vault"
                items={vaultItems}
                filteredItems={filteredVaultItems}
                selectedCategory={vaultSelectedCategory}
                onToggleCategory={toggleVaultCategory}
                onOpenSearch={onOpenVaultAISearch}
                onOpenImport={() => setIsImportOpen(true)}
                isSelectionMode={isSelectionMode}
                selectedIds={selectedIds}
                pressingItemId={pressingItemId}
                getItemGestureProps={getItemGestureProps}
                consumeSuppressedClick={consumeSuppressedClick}
                onToggleSelectId={toggleSelectId}
                onSelectImage={(item, rect, ar) =>
                  onSelectImage?.(item, rect, ar, 'vault')
                }
                onSelectVideo={(item) => onSelectVideo?.(item, 'vault')}
                onSelectDocument={(item) => onSelectDocument?.(item, 'vault')}
              />
            ) : (
              <LockedVaultView
                key="tab-vault-locked"
                onUnlock={onUnlockVault}
              />
            )
          ) : activeTab === 'folder' ? (
            <FolderSection
              key="tab-folder"
              folders={folders}
              folderCoverUrls={folderCoverUrls}
              openedFolderId={openedFolderId}
              onOpenFolder={onOpenFolder}
              allAvailableMedia={allAvailableFolderMedia}
              onCreateFolder={onCreateFolder}
              onRenameFolder={onRenameFolder}
              onSetFolderCover={onSetFolderCover}
              onResetFolderCover={onResetFolderCover}
              onDeleteFolders={onDeleteFolders}
              onImportToFolder={onImportToFolder}
              onRemoveItemsFromFolder={onRemoveItemsFromFolder}
              onMoveItemsToFolder={onMoveItemsToFolder}
              onMoveItemsToHomeGallery={onMoveItemsToHomeGallery}
              onCreateFolderAndMoveItems={onCreateFolderAndMoveItems}
              onBulkDeleteItems={onBulkDeleteItems}
              onSelectImage={(item, rect, ar) =>
                onSelectImage?.(item, rect, ar, 'folder')
              }
              onSelectVideo={(item) => onSelectVideo?.(item, 'folder')}
              onSelectDocument={(item) => onSelectDocument?.(item, 'folder')}
            />
          ) : (
            renderTabPlaceholder(
              'profile',
              'Profile',
              'Account preferences, storage overview, and retrieval settings will appear here.',
              User
            )
          )}
        </AnimatePresence>
      </div>

      {/* Share Feedback Toast */}
      <AnimatePresence>
        {shareToast && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.16 }}
            className="fixed bottom-[84px] min-[420px]:bottom-[98px] left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-[#111111]/95 border border-[#555555] shadow-2xl text-[12px] text-white whitespace-nowrap pointer-events-none"
          >
            {shareToast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bulk Delete Confirmation Dialog */}
      <DeleteConfirmationModal
        items={confirmDeleteItems}
        onCancel={() => setConfirmDeleteItems(null)}
        onConfirmBulkDelete={onBulkDeleteItems}
        onDeletedIds={applyDeletedIds}
      />

      {/* Floating Bottom Navigation Bar */}
      <HomeBottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (isSelectionMode && tab !== activeTab) {
            exitSelectionMode();
          }
          onChangeTab(tab);
        }}
      />

      {/* Import Action Bottom Sheet */}
      <ImportBottomSheet
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImportItems={(items) => {
          if (isVaultGalleryActive) {
            onImportVaultItems(items);
          } else {
            onImportItems(items);
          }
        }}
      />
    </motion.div>
  );
};
