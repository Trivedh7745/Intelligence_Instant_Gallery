import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { SplashScreen } from './screens/SplashScreen';
import { LoginScreen } from './screens/LoginScreen';
import { HomeScreen } from './screens/HomeScreen';
import { WishlistScreen } from './screens/WishlistScreen';
import { AISearchScreen } from './screens/AISearchScreen';
import { SearchHistoryScreen } from './screens/SearchHistoryScreen';
import { PreviewSlideSwitcher } from './components/common/PreviewSlideSwitcher';
import { FullScreenImageViewer } from './components/viewer/FullScreenImageViewer';
import { FullScreenVideoViewer } from './components/viewer/FullScreenVideoViewer';
import { DocumentViewerRouter } from './components/viewer/documents/DocumentViewerRouter';
import type { BulkDeleteResult } from './components/common/DeleteConfirmationModal';
import { WishlistRepository } from './utils/wishlistRepository';
import {
  loadRecentSearchContexts,
  removeSearchContext,
  resetDefaultSearchContexts,
  upsertSearchContext,
} from './utils/searchHistory';
import {
  classifyImportCategory,
  groupItemsByImportDate,
  sortImportedItemsByCategory,
} from './utils/importClassifier';
import {
  getTransientMediaBlob,
  loadPersistedAlbums,
  loadPersistedGalleryMedia,
  persistFolderCoverBlob,
  persistMediaItem,
  persistMediaItemsBatch,
  registerTransientMediaBlob,
  removePersistedFolderCoverBlob,
  removePersistedMediaItem,
  removePersistedMediaItemsBatch,
  savePersistedAlbums,
  setPersistedMediaFolderOnlyBatch,
} from './utils/mediaStorage';
import {
  createFolderRecord,
  loadPersistedFolders,
  savePersistedFolders,
} from './utils/folderStorage';
import type {
  AppScreen,
  GalleryFolder,
  HomeTabId,
  ImportedMediaItem,
  SearchContextItem,
} from './types/navigation';

const IPhoneStatusBar: React.FC<{ overlayMode?: boolean }> = ({
  overlayMode = false,
}) => (
  <div
    className={`hidden min-[420px]:grid grid-cols-[1fr_auto_1fr] items-center px-6 pt-3 pb-2 text-[12px] font-semibold text-white select-none shrink-0 pointer-events-none relative ${
      overlayMode ? 'bg-transparent z-[55]' : 'bg-black z-20'
    }`}
    aria-hidden="true"
  >
    {/* Left iOS Time */}
    <span className="tabular-nums tracking-[-0.02em] pl-1">9:41</span>

    {/* Center Dynamic Island */}
    <div className="relative flex items-center justify-end w-[96px] h-[27px] rounded-full bg-black ring-1 ring-white/[0.14] shadow-[inset_0_1px_1px_rgba(255,255,255,0.08)] px-2.5">
      <span className="w-3 h-3 rounded-full bg-[#0F1218] ring-1 ring-white/15 flex items-center justify-center">
        <span className="w-1.5 h-1.5 rounded-full bg-[#242B38]" />
      </span>
    </div>

    {/* Right iOS Cellular, Wi-Fi & Battery */}
    <div className="flex items-center justify-end gap-1.5 text-white pr-0.5">
      {/* 4-bar Cellular Signal */}
      <svg viewBox="0 0 18 12" className="w-[15px] h-[11px]" fill="currentColor">
        <rect x="1" y="8" width="2.6" height="3.5" rx="0.8" />
        <rect x="5" y="5.8" width="2.6" height="5.7" rx="0.8" />
        <rect x="9" y="3.5" width="2.6" height="8" rx="0.8" />
        <rect x="13" y="1" width="2.6" height="10.5" rx="0.8" />
      </svg>

      {/* iOS Wi-Fi */}
      <svg viewBox="0 0 16 12" className="w-[14px] h-[11px]" fill="currentColor">
        <path d="M8 2.4C4.9 2.4 2.1 3.6 0 5.6l1.4 1.4C3.1 5.3 5.4 4.3 8 4.3s4.9 1 6.6 2.7L16 5.6C13.9 3.6 11.1 2.4 8 2.4Zm0 3.7c-1.9 0-3.7.8-5 2l1.4 1.4c.9-.9 2.2-1.4 3.6-1.4s2.7.5 3.6 1.4L13 8.1c-1.3-1.2-3.1-2-5-2Zm0 3.6a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z" />
      </svg>

      {/* iOS Battery */}
      <svg viewBox="0 0 25 12" className="w-[22px] h-[11px]" fill="none">
        <rect
          x="0.75"
          y="0.75"
          width="20.5"
          height="10.5"
          rx="3"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        <rect x="2.2" y="2.2" width="17.6" height="7.6" rx="1.6" fill="currentColor" />
        <path
          d="M22.8 4.2v3.6a1.5 1.5 0 0 0 0-3.6Z"
          fill="currentColor"
          fillOpacity="0.5"
        />
      </svg>
    </div>
  </div>
);

const IPhoneHomeIndicator: React.FC<{ overlayMode?: boolean }> = ({
  overlayMode = false,
}) => (
  <div
    className={`hidden min-[420px]:flex items-center justify-center h-6 shrink-0 pointer-events-none relative ${
      overlayMode ? 'bg-transparent z-[55]' : 'bg-black z-[35]'
    }`}
    aria-hidden="true"
  >
    <span className="w-[122px] h-[4.5px] rounded-full bg-white/85" />
  </div>
);

const DEFAULT_ALBUMS = ['Recents', 'Camera', 'Travel', 'Receipts'];

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<AppScreen>('splash');
  const [splashKey, setSplashKey] = useState(0);
  const [recentContexts, setRecentContexts] = useState<SearchContextItem[]>(() =>
    loadRecentSearchContexts()
  );
  const [activeSearchQuery, setActiveSearchQuery] = useState('');
  const [activeHomeTab, setActiveHomeTab] = useState<HomeTabId>('home');
  const [isVaultUnlocked, setIsVaultUnlocked] = useState(false);
  const [searchScope, setSearchScope] = useState<'gallery' | 'vault'>('gallery');
  const [viewerSource, setViewerSource] = useState<'gallery' | 'vault' | 'folder'>('gallery');
  const [viewerFolderId, setViewerFolderId] = useState<string | null>(null);
  const [importedItems, setImportedItems] = useState<ImportedMediaItem[]>([]);
  const [vaultItems, setVaultItems] = useState<ImportedMediaItem[]>([]);
  const [folderMediaItems, setFolderMediaItems] = useState<ImportedMediaItem[]>([]);
  const [folders, setFolders] = useState<GalleryFolder[]>(() =>
    loadPersistedFolders()
  );
  const [folderCoverUrls, setFolderCoverUrls] = useState<Record<string, string>>(
    {}
  );
  const [openedFolderId, setOpenedFolderId] = useState<string | null>(null);
  const [albums, setAlbums] = useState<string[]>(() =>
    loadPersistedAlbums(DEFAULT_ALBUMS)
  );
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(
    () => new Set(WishlistRepository.getAllIds())
  );
  const [selectedMedia, setSelectedMedia] = useState<ImportedMediaItem | null>(
    null
  );
  const [viewerOpen, setViewerOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<ImportedMediaItem | null>(
    null
  );
  const [videoViewerOpen, setVideoViewerOpen] = useState(false);
  const [selectedDocument, setSelectedDocument] =
    useState<ImportedMediaItem | null>(null);
  const [documentViewerOpen, setDocumentViewerOpen] = useState(false);
  const [viewerOriginRect, setViewerOriginRect] = useState<DOMRect | null>(
    null
  );
  const [viewerAspectRatio, setViewerAspectRatio] = useState<
    number | undefined
  >(undefined);
  const [undoDeleted, setUndoDeleted] = useState<{
    item: ImportedMediaItem;
    reopenTarget: 'image' | 'video' | null;
    fromVault: boolean;
    fromFolderOnly: boolean;
    fromFolderIds: string[];
  } | null>(null);

  const importedItemsRef = useRef<ImportedMediaItem[]>([]);
  importedItemsRef.current = importedItems;
  const vaultItemsRef = useRef<ImportedMediaItem[]>([]);
  vaultItemsRef.current = vaultItems;
  const folderMediaItemsRef = useRef<ImportedMediaItem[]>([]);
  folderMediaItemsRef.current = folderMediaItems;
  const foldersRef = useRef<GalleryFolder[]>(folders);
  foldersRef.current = folders;
  const folderCoverUrlsRef = useRef<Record<string, string>>({});
  folderCoverUrlsRef.current = folderCoverUrls;
  const undoTimerRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const savedScrollTopRef = useRef(0);

  // Hydrate persisted media & import dates from IndexedDB on app start
  useEffect(() => {
    let active = true;
    loadPersistedGalleryMedia().then(
      ({
        galleryItems,
        vaultItems,
        folderMediaItems: persistedFolderItems,
        folderCoverUrls: persistedCoverUrls,
      }) => {
        if (!active) {
          galleryItems.forEach((i) => i.previewUrl && URL.revokeObjectURL(i.previewUrl));
          vaultItems.forEach((i) => i.previewUrl && URL.revokeObjectURL(i.previewUrl));
          persistedFolderItems.forEach(
            (i) => i.previewUrl && URL.revokeObjectURL(i.previewUrl)
          );
          Object.values(persistedCoverUrls).forEach((url) => URL.revokeObjectURL(url));
          return;
        }
        const mergedWishlistIds = new Set(
          WishlistRepository.hydrateFromMediaItems([
            ...galleryItems,
            ...persistedFolderItems,
          ])
        );
        setWishlistIds(mergedWishlistIds);
        const syncFav = (item: ImportedMediaItem) => {
          const isSaved = mergedWishlistIds.has(item.id) || Boolean(item.isFavourite);
          return item.isFavourite === isSaved ? item : { ...item, isFavourite: isSaved };
        };
        const syncedGalleryItems = galleryItems.map(syncFav);
        const syncedFolderItems = persistedFolderItems.map(syncFav);

        if (syncedGalleryItems.length > 0) {
          setImportedItems((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const merged = [
              ...prev,
              ...syncedGalleryItems.filter((g) => !existingIds.has(g.id)),
            ];
            return sortImportedItemsByCategory(merged);
          });
        }
        if (syncedFolderItems.length > 0) {
          setFolderMediaItems((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const merged = [
              ...prev,
              ...syncedFolderItems.filter((f) => !existingIds.has(f.id)),
            ];
            return sortImportedItemsByCategory(merged);
          });
        }
        if (vaultItems.length > 0) {
          setVaultItems((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const merged = [
              ...prev,
              ...vaultItems.filter((v) => !existingIds.has(v.id)),
            ];
            return sortImportedItemsByCategory(merged);
          });
        }
        if (Object.keys(persistedCoverUrls).length > 0) {
          setFolderCoverUrls((prev) => ({
            ...persistedCoverUrls,
            ...prev,
          }));
        }
      }
    );

    return () => {
      active = false;
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      importedItemsRef.current.forEach((item) => {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
      folderMediaItemsRef.current.forEach((item) => {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
      vaultItemsRef.current.forEach((item) => {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
      Object.values(folderCoverUrlsRef.current).forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, []);

  const allGalleryAndFolderItems = useMemo(
    () => [...importedItems, ...folderMediaItems],
    [folderMediaItems, importedItems]
  );

  const viewerCollection = useMemo(() => {
    if (viewerSource === 'vault') return vaultItems;
    if (viewerSource === 'folder') {
      const targetFolder = folders.find((f) => f.id === viewerFolderId);
      if (!targetFolder) return allGalleryAndFolderItems;
      const folderIdSet = new Set(targetFolder.itemIds);
      return allGalleryAndFolderItems.filter((item) => folderIdSet.has(item.id));
    }
    return importedItems;
  }, [
    allGalleryAndFolderItems,
    folders,
    importedItems,
    vaultItems,
    viewerFolderId,
    viewerSource,
  ]);

  const activeSelectedMedia = useMemo(() => {
    if (!selectedMedia) return null;
    return (
      viewerCollection.find((item) => item.id === selectedMedia.id) ||
      selectedMedia
    );
  }, [selectedMedia, viewerCollection]);

  const viewerImages = useMemo(() => {
    const grouped = groupItemsByImportDate(
      viewerCollection.filter((item) => item.category === 'images')
    ).flatMap((group) => group.items);
    if (
      activeSelectedMedia &&
      !grouped.some((item) => item.id === activeSelectedMedia.id)
    ) {
      return [activeSelectedMedia, ...grouped];
    }
    return grouped;
  }, [activeSelectedMedia, viewerCollection]);

  const activeSelectedVideo = useMemo(() => {
    if (!selectedVideo) return null;
    return (
      viewerCollection.find((item) => item.id === selectedVideo.id) ||
      selectedVideo
    );
  }, [selectedVideo, viewerCollection]);

  const viewerVideos = useMemo(() => {
    const grouped = groupItemsByImportDate(
      viewerCollection.filter((item) => item.category === 'videos')
    ).flatMap((group) => group.items);
    if (
      activeSelectedVideo &&
      !grouped.some((item) => item.id === activeSelectedVideo.id)
    ) {
      return [activeSelectedVideo, ...grouped];
    }
    return grouped;
  }, [activeSelectedVideo, viewerCollection]);

  const activeSelectedDocument = useMemo(() => {
    if (!selectedDocument) return null;
    return (
      viewerCollection.find((item) => item.id === selectedDocument.id) ||
      selectedDocument
    );
  }, [selectedDocument, viewerCollection]);

  const resolveViewerContext = useCallback(
    (
      mediaId: string,
      explicitSource?: 'gallery' | 'vault' | 'folder'
    ): { source: 'gallery' | 'vault' | 'folder'; folderId: string | null } => {
      if (explicitSource === 'folder') {
        const matchedFolder =
          (openedFolderId &&
            foldersRef.current.find((f) => f.id === openedFolderId)) ||
          foldersRef.current.find((f) => f.itemIds.includes(mediaId));
        return { source: 'folder', folderId: matchedFolder?.id ?? null };
      }
      if (explicitSource) {
        return { source: explicitSource, folderId: null };
      }
      if (vaultItemsRef.current.some((item) => item.id === mediaId)) {
        return { source: 'vault', folderId: null };
      }
      if (folderMediaItemsRef.current.some((item) => item.id === mediaId)) {
        const matchedFolder = foldersRef.current.find((f) =>
          f.itemIds.includes(mediaId)
        );
        return { source: 'folder', folderId: matchedFolder?.id ?? null };
      }
      return { source: 'gallery', folderId: null };
    },
    [openedFolderId]
  );

  const handleImagePress = useCallback(
    (
      media: ImportedMediaItem,
      originRect?: DOMRect | null,
      aspectRatio?: number,
      source?: 'gallery' | 'vault' | 'folder'
    ) => {
      if (scrollContainerRef.current) {
        savedScrollTopRef.current = scrollContainerRef.current.scrollTop;
      }
      const ctx = resolveViewerContext(media.id, source);
      setViewerSource(ctx.source);
      setViewerFolderId(ctx.folderId);
      setVideoViewerOpen(false);
      setSelectedVideo(null);
      setDocumentViewerOpen(false);
      setSelectedDocument(null);
      setSelectedMedia(media);
      setViewerOriginRect(originRect ?? null);
      setViewerAspectRatio(aspectRatio);
      setViewerOpen(true);
    },
    [resolveViewerContext]
  );

  const handleVideoPress = useCallback(
    (media: ImportedMediaItem, source?: 'gallery' | 'vault' | 'folder') => {
      if (scrollContainerRef.current) {
        savedScrollTopRef.current = scrollContainerRef.current.scrollTop;
      }
      const ctx = resolveViewerContext(media.id, source);
      setViewerSource(ctx.source);
      setViewerFolderId(ctx.folderId);
      setViewerOpen(false);
      setSelectedMedia(null);
      setDocumentViewerOpen(false);
      setSelectedDocument(null);
      setSelectedVideo(media);
      setVideoViewerOpen(true);
    },
    [resolveViewerContext]
  );

  const handleDocumentPress = useCallback(
    (media: ImportedMediaItem, source?: 'gallery' | 'vault' | 'folder') => {
      if (scrollContainerRef.current) {
        savedScrollTopRef.current = scrollContainerRef.current.scrollTop;
      }
      const ctx = resolveViewerContext(media.id, source);
      setViewerSource(ctx.source);
      setViewerFolderId(ctx.folderId);
      setViewerOpen(false);
      setSelectedMedia(null);
      setVideoViewerOpen(false);
      setSelectedVideo(null);
      setSelectedDocument(media);
      setDocumentViewerOpen(true);
    },
    [resolveViewerContext]
  );

  const handleCloseViewer = useCallback(() => {
    setViewerOpen(false);
    setSelectedMedia(null);
    setViewerOriginRect(null);
    setViewerAspectRatio(undefined);
  }, []);

  const handleCloseVideoViewer = useCallback(() => {
    setVideoViewerOpen(false);
    setSelectedVideo(null);
  }, []);

  const handleCloseDocumentViewer = useCallback(() => {
    setDocumentViewerOpen(false);
    setSelectedDocument(null);
  }, []);

  useLayoutEffect(() => {
    if (
      !viewerOpen &&
      !videoViewerOpen &&
      !documentViewerOpen &&
      scrollContainerRef.current
    ) {
      scrollContainerRef.current.scrollTop = savedScrollTopRef.current;
    }
  }, [viewerOpen, videoViewerOpen, documentViewerOpen]);

  const getThumbnailRect = useCallback((imageId: string): DOMRect | null => {
    const nodes = document.querySelectorAll<HTMLElement>('[data-gallery-thumb-id]');
    for (let i = 0; i < nodes.length; i += 1) {
      if (nodes[i].getAttribute('data-gallery-thumb-id') === imageId) {
        const imgEl = nodes[i].querySelector('img');
        return (imgEl || nodes[i]).getBoundingClientRect();
      }
    }
    return null;
  }, []);

  const handleImportItems = useCallback((newItems: ImportedMediaItem[]) => {
    if (newItems.length === 0) return;
    void persistMediaItemsBatch(newItems, false);
    setImportedItems((prev) =>
      sortImportedItemsByCategory([...newItems, ...prev])
    );
  }, []);

  const handleImportVaultItems = useCallback((newItems: ImportedMediaItem[]) => {
    if (newItems.length === 0) return;
    void persistMediaItemsBatch(newItems, true);
    setVaultItems((prev) =>
      sortImportedItemsByCategory([...newItems, ...prev])
    );
  }, []);

  const updateFolders = useCallback(
    (updater: (prev: GalleryFolder[]) => GalleryFolder[]): GalleryFolder[] => {
      const next = updater(foldersRef.current);
      foldersRef.current = next;
      setFolders(next);
      savePersistedFolders(next);
      return next;
    },
    []
  );

  const promoteFolderOnlyIdsToHome = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    const targetSet = new Set(ids);
    const toPromote = folderMediaItemsRef.current.filter((entry) =>
      targetSet.has(entry.id)
    );
    if (toPromote.length === 0) return;
    const promotedIds = toPromote.map((entry) => entry.id);
    const promotedSet = new Set(promotedIds);
    void setPersistedMediaFolderOnlyBatch(promotedIds, false);
    setFolderMediaItems((prev) =>
      prev.filter((entry) => !promotedSet.has(entry.id))
    );
    setImportedItems((prev) => {
      const existing = new Set(prev.map((entry) => entry.id));
      return sortImportedItemsByCategory([
        ...toPromote.filter((entry) => !existing.has(entry.id)),
        ...prev,
      ]);
    });
  }, []);

  const handleCreateFolder = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const folder = createFolderRecord(trimmed);
      updateFolders((prev) => [folder, ...prev]);
    },
    [updateFolders]
  );

  const handleRenameFolder = useCallback(
    (folderId: string, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      const now = Date.now();
      updateFolders((prev) =>
        prev.map((folder) =>
          folder.id === folderId
            ? { ...folder, name: trimmed, updatedAt: now }
            : folder
        )
      );
    },
    [updateFolders]
  );

  const handleImportToFolder = useCallback(
    (folderId: string, newItems: ImportedMediaItem[]) => {
      if (newItems.length === 0) return;
      void persistMediaItemsBatch(newItems, false, true);
      setFolderMediaItems((prev) =>
        sortImportedItemsByCategory([...newItems, ...prev])
      );
      const newIds = newItems.map((item) => item.id);
      const now = Date.now();
      updateFolders((prev) =>
        prev.map((folder) => {
          if (folder.id !== folderId) return folder;
          const mergedIds = Array.from(new Set([...newIds, ...folder.itemIds]));
          return { ...folder, itemIds: mergedIds, updatedAt: now };
        })
      );
    },
    [updateFolders]
  );

  const handleRemoveItemsFromFolder = useCallback(
    (folderId: string, itemIds: string[]) => {
      if (itemIds.length === 0) return;
      const removeSet = new Set(itemIds);
      const now = Date.now();
      const nextFolders = updateFolders((prev) =>
        prev.map((folder) =>
          folder.id === folderId
            ? {
                ...folder,
                itemIds: folder.itemIds.filter((id) => !removeSet.has(id)),
                updatedAt: now,
              }
            : folder
        )
      );

      // Keep files safe: if a folder-only file is no longer in any folder, promote to Home gallery
      const stillInAnyFolder = new Set(nextFolders.flatMap((f) => f.itemIds));
      const orphanedIds = itemIds.filter((id) => !stillInAnyFolder.has(id));
      promoteFolderOnlyIdsToHome(orphanedIds);
    },
    [promoteFolderOnlyIdsToHome, updateFolders]
  );

  const handleMoveItemsToFolder = useCallback(
    (fromFolderId: string, toFolderId: string, itemIds: string[]) => {
      if (itemIds.length === 0 || fromFolderId === toFolderId) return;
      const moveSet = new Set(itemIds);
      const now = Date.now();
      updateFolders((prev) =>
        prev.map((folder) => {
          if (folder.id === fromFolderId) {
            return {
              ...folder,
              itemIds: folder.itemIds.filter((id) => !moveSet.has(id)),
              updatedAt: now,
            };
          }
          if (folder.id === toFolderId) {
            const mergedIds = Array.from(
              new Set([...itemIds, ...folder.itemIds])
            );
            return { ...folder, itemIds: mergedIds, updatedAt: now };
          }
          return folder;
        })
      );
    },
    [updateFolders]
  );

  const handleMoveItemsToHomeGallery = useCallback(
    (fromFolderId: string, itemIds: string[]) => {
      if (itemIds.length === 0) return;
      const moveSet = new Set(itemIds);
      const now = Date.now();
      updateFolders((prev) =>
        prev.map((folder) =>
          folder.id === fromFolderId
            ? {
                ...folder,
                itemIds: folder.itemIds.filter((id) => !moveSet.has(id)),
                updatedAt: now,
              }
            : folder
        )
      );
      promoteFolderOnlyIdsToHome(itemIds);
    },
    [promoteFolderOnlyIdsToHome, updateFolders]
  );

  const handleCreateFolderAndMoveItems = useCallback(
    (fromFolderId: string, newFolderName: string, itemIds: string[]) => {
      const trimmed = newFolderName.trim();
      if (!trimmed) return;
      const moveSet = new Set(itemIds);
      const now = Date.now();
      const newFolder: GalleryFolder = {
        ...createFolderRecord(trimmed),
        itemIds: Array.from(new Set(itemIds)),
      };
      updateFolders((prev) => [
        newFolder,
        ...prev.map((folder) =>
          folder.id === fromFolderId
            ? {
                ...folder,
                itemIds: folder.itemIds.filter((id) => !moveSet.has(id)),
                updatedAt: now,
              }
            : folder
        ),
      ]);
    },
    [updateFolders]
  );

  const handleUpdateImage = useCallback(
    (id: string, patch: Partial<ImportedMediaItem>) => {
      const isVaultItem = vaultItemsRef.current.some((item) => item.id === id);
      const isFolderOnlyItem =
        !isVaultItem &&
        folderMediaItemsRef.current.some((item) => item.id === id);

      if (typeof patch.isFavourite === 'boolean' && !isVaultItem) {
        const nextSet = WishlistRepository.setSaved(id, patch.isFavourite);
        setWishlistIds(new Set(nextSet));
      }
      if (isVaultItem) {
        setVaultItems((prev) =>
          prev.map((item) => {
            if (item.id !== id) return item;
            const updated = { ...item, ...patch };
            void persistMediaItem(updated, { inVault: true });
            return updated;
          })
        );
      } else if (isFolderOnlyItem) {
        setFolderMediaItems((prev) =>
          prev.map((item) => {
            if (item.id !== id) return item;
            const updated = { ...item, ...patch };
            void persistMediaItem(updated, { inVault: false, folderOnly: true });
            return updated;
          })
        );
      } else {
        setImportedItems((prev) =>
          prev.map((item) => {
            if (item.id !== id) return item;
            const updated = { ...item, ...patch };
            void persistMediaItem(updated, { inVault: false });
            return updated;
          })
        );
      }
    },
    []
  );

  const handleToggleWishlist = useCallback(
    (item: ImportedMediaItem) => {
      const isVaultItem = vaultItemsRef.current.some(
        (entry) => entry.id === item.id
      );
      const isFolderOnlyItem =
        !isVaultItem &&
        folderMediaItemsRef.current.some((entry) => entry.id === item.id);

      const nextSaved = !(wishlistIds.has(item.id) || Boolean(item.isFavourite));
      const nextSet = WishlistRepository.setSaved(item.id, nextSaved);
      setWishlistIds(new Set(nextSet));
      if (isVaultItem) {
        setVaultItems((prev) =>
          prev.map((entry) => {
            if (entry.id !== item.id) return entry;
            const updated = { ...entry, isFavourite: nextSaved };
            void persistMediaItem(updated, { inVault: true });
            return updated;
          })
        );
      } else if (isFolderOnlyItem) {
        setFolderMediaItems((prev) =>
          prev.map((entry) => {
            if (entry.id !== item.id) return entry;
            const updated = { ...entry, isFavourite: nextSaved };
            void persistMediaItem(updated, { inVault: false, folderOnly: true });
            return updated;
          })
        );
      } else {
        setImportedItems((prev) =>
          prev.map((entry) => {
            if (entry.id !== item.id) return entry;
            const updated = { ...entry, isFavourite: nextSaved };
            void persistMediaItem(updated, { inVault: false });
            return updated;
          })
        );
      }
    },
    [wishlistIds]
  );

  const handleCreateAlbum = useCallback((albumName: string) => {
    const trimmed = albumName.trim();
    if (!trimmed) return;
    setAlbums((prev) => {
      if (prev.includes(trimmed)) return prev;
      const next = [...prev, trimmed];
      savePersistedAlbums(next);
      return next;
    });
  }, []);

  const handleCopyToAlbum = useCallback(
    (item: ImportedMediaItem, albumName: string) => {
      const copyId = `${item.id}-copy-${Date.now()}`;
      const existingBlob = getTransientMediaBlob(item.id);
      if (existingBlob) {
        registerTransientMediaBlob(copyId, existingBlob);
      }
      const copyItem: ImportedMediaItem = {
        ...item,
        id: copyId,
        albumName,
        importedAt: Date.now(),
      };
      void persistMediaItem(copyItem, { inVault: false, explicitBlob: existingBlob });
      setImportedItems((prev) => sortImportedItemsByCategory([copyItem, ...prev]));
    },
    []
  );

  const handleMoveToVault = useCallback(
    (item: ImportedMediaItem) => {
      const nextSet = WishlistRepository.remove(item.id);
      setWishlistIds(new Set(nextSet));
      const vaultEntry = { ...item, isFavourite: false };
      void persistMediaItem(vaultEntry, { inVault: true });
      setVaultItems((prev) => {
        if (prev.some((entry) => entry.id === item.id)) return prev;
        return sortImportedItemsByCategory([vaultEntry, ...prev]);
      });
      setImportedItems((prev) => prev.filter((entry) => entry.id !== item.id));
      setFolderMediaItems((prev) =>
        prev.filter((entry) => entry.id !== item.id)
      );
      if (foldersRef.current.some((f) => f.itemIds.includes(item.id))) {
        updateFolders((prev) =>
          prev.map((folder) =>
            folder.itemIds.includes(item.id)
              ? {
                  ...folder,
                  itemIds: folder.itemIds.filter((id) => id !== item.id),
                }
              : folder
          )
        );
      }
    },
    [updateFolders]
  );

  const handleBulkDeleteItems = useCallback(
    async (itemsToDelete: ImportedMediaItem[]): Promise<BulkDeleteResult> => {
      const targetIds = itemsToDelete.map((i) => i.id);
      const storageResult = await removePersistedMediaItemsBatch(targetIds);

      if (storageResult.deletedIds.length > 0) {
        const deletedSet = new Set(storageResult.deletedIds);
        const nextSet = WishlistRepository.removeMany(storageResult.deletedIds);
        setWishlistIds(new Set(nextSet));

        for (const item of itemsToDelete) {
          if (deletedSet.has(item.id) && item.previewUrl) {
            URL.revokeObjectURL(item.previewUrl);
          }
        }

        setImportedItems((prev) =>
          prev.filter((entry) => !deletedSet.has(entry.id))
        );
        setFolderMediaItems((prev) =>
          prev.filter((entry) => !deletedSet.has(entry.id))
        );
        setVaultItems((prev) =>
          prev.filter((entry) => !deletedSet.has(entry.id))
        );
        if (
          foldersRef.current.some((f) =>
            f.itemIds.some((id) => deletedSet.has(id))
          )
        ) {
          updateFolders((prev) =>
            prev.map((folder) =>
              folder.itemIds.some((id) => deletedSet.has(id))
                ? {
                    ...folder,
                    itemIds: folder.itemIds.filter((id) => !deletedSet.has(id)),
                  }
                : folder
            )
          );
        }

        if (selectedMedia && deletedSet.has(selectedMedia.id)) {
          setViewerOpen(false);
          setSelectedMedia(null);
        }
        if (selectedVideo && deletedSet.has(selectedVideo.id)) {
          setVideoViewerOpen(false);
          setSelectedVideo(null);
        }
        if (selectedDocument && deletedSet.has(selectedDocument.id)) {
          setDocumentViewerOpen(false);
          setSelectedDocument(null);
        }
      }

      return {
        ok: storageResult.failedIds.length === 0,
        deletedIds: storageResult.deletedIds,
        failedIds: storageResult.failedIds,
        error: storageResult.error,
      };
    },
    [selectedDocument, selectedMedia, selectedVideo, updateFolders]
  );

  const handleDeleteFolders = useCallback(
    async (targetFolders: GalleryFolder[], deleteMediaFiles: boolean) => {
      if (targetFolders.length === 0) return;
      const deleteFolderSet = new Set(targetFolders.map((f) => f.id));
      const nextFolders = updateFolders((prev) =>
        prev.filter((folder) => !deleteFolderSet.has(folder.id))
      );

      // Clean up custom cover blobs for deleted folders
      const coverIdsToDelete = targetFolders
        .map((folder) => folder.coverPhotoId)
        .filter((id): id is string => Boolean(id));
      if (coverIdsToDelete.length > 0) {
        setFolderCoverUrls((prev) => {
          const next = { ...prev };
          for (const coverId of coverIdsToDelete) {
            if (next[coverId]) {
              URL.revokeObjectURL(next[coverId]);
              delete next[coverId];
            }
          }
          return next;
        });
        for (const coverId of coverIdsToDelete) {
          void removePersistedFolderCoverBlob(coverId);
        }
      }

      if (openedFolderId && deleteFolderSet.has(openedFolderId)) {
        setOpenedFolderId(null);
      }

      const containedIds = Array.from(
        new Set(targetFolders.flatMap((folder) => folder.itemIds))
      );
      if (containedIds.length === 0) return;

      if (deleteMediaFiles) {
        const known = [
          ...importedItemsRef.current,
          ...folderMediaItemsRef.current,
        ];
        const idSet = new Set(containedIds);
        const itemsToDelete = known.filter((entry) => idSet.has(entry.id));
        if (itemsToDelete.length > 0) {
          await handleBulkDeleteItems(itemsToDelete);
        }
      } else {
        const stillInRemainingFolder = new Set(
          nextFolders.flatMap((folder) => folder.itemIds)
        );
        const orphanedIds = containedIds.filter(
          (id) => !stillInRemainingFolder.has(id)
        );
        promoteFolderOnlyIdsToHome(orphanedIds);
      }
    },
    [
      handleBulkDeleteItems,
      openedFolderId,
      promoteFolderOnlyIdsToHome,
      updateFolders,
    ]
  );

  const handleSetFolderCover = useCallback(
    async (folderId: string, file: File) => {
      if (!file || file.size <= 0) return;
      if (classifyImportCategory(file, 'photos') !== 'images') return;

      const targetFolder = foldersRef.current.find((f) => f.id === folderId);
      if (!targetFolder) return;

      const coverId = `folder-cover-${folderId}-${Date.now()}`;
      const coverUrl = await persistFolderCoverBlob(coverId, file);
      if (!coverUrl) return;

      const previousCoverId = targetFolder.coverPhotoId;
      setFolderCoverUrls((prev) => {
        const next = { ...prev, [coverId]: coverUrl };
        if (previousCoverId && next[previousCoverId]) {
          URL.revokeObjectURL(next[previousCoverId]);
          delete next[previousCoverId];
        }
        return next;
      });
      if (previousCoverId) {
        void removePersistedFolderCoverBlob(previousCoverId);
      }

      const now = Date.now();
      updateFolders((prev) =>
        prev.map((folder) =>
          folder.id === folderId
            ? { ...folder, coverPhotoId: coverId, updatedAt: now }
            : folder
        )
      );
    },
    [updateFolders]
  );

  const handleResetFolderCover = useCallback(
    (folderId: string) => {
      const targetFolder = foldersRef.current.find((f) => f.id === folderId);
      if (!targetFolder?.coverPhotoId) return;

      const oldCoverId = targetFolder.coverPhotoId;
      setFolderCoverUrls((prev) => {
        if (!prev[oldCoverId]) return prev;
        const next = { ...prev };
        URL.revokeObjectURL(next[oldCoverId]);
        delete next[oldCoverId];
        return next;
      });
      void removePersistedFolderCoverBlob(oldCoverId);

      const now = Date.now();
      updateFolders((prev) =>
        prev.map((folder) =>
          folder.id === folderId
            ? { ...folder, coverPhotoId: undefined, updatedAt: now }
            : folder
        )
      );
    },
    [updateFolders]
  );

  const handleRemoveFromGalleryX = useCallback(
    (item: ImportedMediaItem) => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      const isVaultItem = vaultItemsRef.current.some(
        (entry) => entry.id === item.id
      );
      const isFolderOnlyItem =
        !isVaultItem &&
        folderMediaItemsRef.current.some((entry) => entry.id === item.id);
      const sourceList = isVaultItem
        ? vaultItemsRef.current
        : isFolderOnlyItem
          ? folderMediaItemsRef.current
          : importedItemsRef.current;
      const remainingCategoryCount = sourceList.filter(
        (entry) => entry.category === item.category && entry.id !== item.id
      ).length;
      const linkedFolderIds = isVaultItem
        ? []
        : foldersRef.current
            .filter((folder) => folder.itemIds.includes(item.id))
            .map((folder) => folder.id);

      const nextSet = WishlistRepository.remove(item.id);
      setWishlistIds(new Set(nextSet));
      void removePersistedMediaItem(item.id);
      if (isVaultItem) {
        setVaultItems((prev) => prev.filter((entry) => entry.id !== item.id));
      } else if (isFolderOnlyItem) {
        setFolderMediaItems((prev) =>
          prev.filter((entry) => entry.id !== item.id)
        );
      } else {
        setImportedItems((prev) => prev.filter((entry) => entry.id !== item.id));
      }
      if (linkedFolderIds.length > 0) {
        updateFolders((prev) =>
          prev.map((folder) =>
            folder.itemIds.includes(item.id)
              ? {
                  ...folder,
                  itemIds: folder.itemIds.filter((id) => id !== item.id),
                }
              : folder
          )
        );
      }
      setUndoDeleted({
        item,
        fromVault: isVaultItem,
        fromFolderOnly: isFolderOnlyItem,
        fromFolderIds: linkedFolderIds,
        reopenTarget:
          item.category === 'videos'
            ? 'video'
            : remainingCategoryCount === 0
              ? 'image'
              : null,
      });

      undoTimerRef.current = window.setTimeout(() => {
        undoTimerRef.current = null;
        setUndoDeleted(null);
      }, 4800);
    },
    [updateFolders]
  );

  const handleUndoDelete = useCallback(() => {
    if (!undoDeleted) return;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const { item, reopenTarget, fromVault, fromFolderOnly, fromFolderIds } =
      undoDeleted;
    if (item.isFavourite && !fromVault) {
      const nextSet = WishlistRepository.setSaved(item.id, true);
      setWishlistIds(new Set(nextSet));
    }
    void persistMediaItem(item, {
      inVault: fromVault,
      folderOnly: fromFolderOnly,
    });
    if (fromVault) {
      setVaultItems((prev) => sortImportedItemsByCategory([item, ...prev]));
    } else if (fromFolderOnly) {
      setFolderMediaItems((prev) =>
        sortImportedItemsByCategory([item, ...prev])
      );
    } else {
      setImportedItems((prev) => sortImportedItemsByCategory([item, ...prev]));
    }
    if (fromFolderIds.length > 0) {
      const folderSet = new Set(fromFolderIds);
      updateFolders((prev) =>
        prev.map((folder) =>
          folderSet.has(folder.id) && !folder.itemIds.includes(item.id)
            ? { ...folder, itemIds: [item.id, ...folder.itemIds] }
            : folder
        )
      );
    }
    if (item.category === 'videos' && (reopenTarget === 'video' || videoViewerOpen)) {
      setViewerSource(fromVault ? 'vault' : fromFolderOnly ? 'folder' : 'gallery');
      setViewerFolderId(fromFolderIds[0] ?? null);
      setSelectedVideo(item);
      setVideoViewerOpen(true);
    } else if (
      item.category === 'images' &&
      (reopenTarget === 'image' || viewerOpen)
    ) {
      setViewerSource(fromVault ? 'vault' : fromFolderOnly ? 'folder' : 'gallery');
      setViewerFolderId(fromFolderIds[0] ?? null);
      setSelectedMedia(item);
      setViewerOriginRect(null);
      setViewerAspectRatio(undefined);
      setViewerOpen(true);
    }
    setUndoDeleted(null);
  }, [undoDeleted, updateFolders, videoViewerOpen, viewerOpen]);

  const handleSplashComplete = useCallback(() => {
    setCurrentScreen('login');
  }, []);

  const handleReplaySplash = useCallback(() => {
    setIsVaultUnlocked(false);
    setOpenedFolderId(null);
    setActiveHomeTab('home');
    setSplashKey((prev) => prev + 1);
    setCurrentScreen('splash');
  }, []);

  const handleLoginSuccess = useCallback(() => {
    setIsVaultUnlocked(false);
    setOpenedFolderId(null);
    setActiveHomeTab('home');
    setCurrentScreen('home');
  }, []);

  const handleSignOut = useCallback(() => {
    setIsVaultUnlocked(false);
    setOpenedFolderId(null);
    setActiveHomeTab('home');
    setCurrentScreen('login');
  }, []);

  const handleChangeHomeTab = useCallback((tab: HomeTabId) => {
    if (tab !== 'vault') {
      setIsVaultUnlocked(false);
    }
    if (tab !== 'folder') {
      setOpenedFolderId(null);
    }
    setActiveHomeTab(tab);
  }, []);

  const handleRunSearch = useCallback((query: string) => {
    setActiveSearchQuery(query);
    setRecentContexts((prev) => upsertSearchContext(prev, query));
  }, []);

  const handleClearSearch = useCallback(() => {
    setActiveSearchQuery('');
  }, []);

  const handleSelectHistoryQuery = useCallback((query: string) => {
    setActiveSearchQuery(query);
    setRecentContexts((prev) => upsertSearchContext(prev, query));
    setCurrentScreen('ai-search');
  }, []);

  const handleRemoveHistoryItem = useCallback((id: string) => {
    setRecentContexts((prev) => removeSearchContext(prev, id));
  }, []);

  const handleResetHistory = useCallback(() => {
    setRecentContexts(resetDefaultSearchContexts());
  }, []);

  const handleSelectScreen = useCallback((screen: AppScreen) => {
    setViewerOpen(false);
    setSelectedMedia(null);
    setVideoViewerOpen(false);
    setSelectedVideo(null);
    setDocumentViewerOpen(false);
    setSelectedDocument(null);
    setViewerOriginRect(null);
    setViewerAspectRatio(undefined);
    if (screen === 'splash' || screen === 'login') {
      setIsVaultUnlocked(false);
      setOpenedFolderId(null);
    }
    if (screen === 'splash') {
      setSplashKey((prev) => prev + 1);
    }
    if (screen === 'ai-search') {
      setSearchScope('gallery');
      setActiveSearchQuery('');
    }
    setCurrentScreen(screen);
  }, []);

  const anyViewerOpen = viewerOpen || videoViewerOpen || documentViewerOpen;

  return (
    <div className="min-h-[100dvh] w-full bg-black min-[420px]:bg-[#ECEFF3] text-white flex flex-col items-center justify-center min-[420px]:py-4 min-[420px]:px-4 overflow-x-hidden">
      {/* Realistic Portrait iPhone Titanium Hardware Mockup (393x852 target, 9:19.5 ratio in preview; full-bleed on phones < 420px) */}
      <div className="relative w-full h-[100dvh] min-[420px]:h-auto min-[420px]:min-h-0 min-[420px]:w-[min(393px,calc(100vw-32px),calc((100dvh-96px)*9/19.5))] min-[420px]:aspect-[9/19.5] min-[420px]:max-h-[852px] min-[420px]:p-[3px] min-[420px]:rounded-[54px] min-[420px]:bg-gradient-to-b min-[420px]:from-[#D4D8DF] min-[420px]:via-[#8E949E] min-[420px]:to-[#B5BAC4] min-[420px]:shadow-[0_32px_70px_-15px_rgba(15,23,42,0.35),0_12px_28px_-8px_rgba(15,23,42,0.2)] flex flex-col shrink-0">
        {/* Left side hardware buttons (Action + Volume Up / Down) */}
        <span
          aria-hidden="true"
          className="hidden min-[420px]:block absolute -left-[3px] top-[112px] w-[3px] h-[26px] rounded-l-sm bg-[#9AA0AA]"
        />
        <span
          aria-hidden="true"
          className="hidden min-[420px]:block absolute -left-[3px] top-[156px] w-[3px] h-[44px] rounded-l-sm bg-[#9AA0AA]"
        />
        <span
          aria-hidden="true"
          className="hidden min-[420px]:block absolute -left-[3px] top-[210px] w-[3px] h-[44px] rounded-l-sm bg-[#9AA0AA]"
        />

        {/* Right side hardware button (Power) */}
        <span
          aria-hidden="true"
          className="hidden min-[420px]:block absolute -right-[3px] top-[174px] w-[3px] h-[68px] rounded-r-sm bg-[#9AA0AA]"
        />

        {/* Inner Glossy Black iPhone Bezel */}
        <div className="relative flex-1 min-h-0 w-full bg-black min-[420px]:p-[9px] min-[420px]:rounded-[51px] min-[420px]:bg-[#0B0B0D] flex flex-col">
          {/* iPhone OLED Display Viewport */}
          <div
            className="relative flex-1 min-h-0 w-full bg-black min-[420px]:rounded-[42px] overflow-hidden flex flex-col [transform:translate3d(0,0,0)]"
            style={{
              paddingTop: 'env(safe-area-inset-top)',
              paddingBottom: 'env(safe-area-inset-bottom)',
            }}
          >
            <IPhoneStatusBar overlayMode={anyViewerOpen} />

            <div
              ref={scrollContainerRef}
              aria-hidden={anyViewerOpen}
              className={`relative flex-1 min-h-0 w-full flex flex-col overflow-y-auto overflow-x-hidden no-scrollbar ${
                anyViewerOpen ? 'pointer-events-none' : ''
              }`}
            >
              <AnimatePresence mode="wait">
                {currentScreen === 'splash' ? (
                  <SplashScreen
                    key={`splash-${splashKey}`}
                    onComplete={handleSplashComplete}
                  />
                ) : currentScreen === 'login' ? (
                  <LoginScreen
                    key="login"
                    onReplaySplash={handleReplaySplash}
                    onLoginSuccess={handleLoginSuccess}
                  />
                ) : currentScreen === 'home' ? (
                  <HomeScreen
                    key="home"
                    activeTab={activeHomeTab}
                    onChangeTab={handleChangeHomeTab}
                    isVaultUnlocked={isVaultUnlocked}
                    onUnlockVault={() => setIsVaultUnlocked(true)}
                    importedItems={importedItems}
                    vaultItems={vaultItems}
                    folderMediaItems={folderMediaItems}
                    folders={folders}
                    folderCoverUrls={folderCoverUrls}
                    openedFolderId={openedFolderId}
                    onOpenFolder={setOpenedFolderId}
                    onCreateFolder={handleCreateFolder}
                    onRenameFolder={handleRenameFolder}
                    onSetFolderCover={handleSetFolderCover}
                    onResetFolderCover={handleResetFolderCover}
                    onDeleteFolders={handleDeleteFolders}
                    onImportToFolder={handleImportToFolder}
                    onRemoveItemsFromFolder={handleRemoveItemsFromFolder}
                    onMoveItemsToFolder={handleMoveItemsToFolder}
                    onMoveItemsToHomeGallery={handleMoveItemsToHomeGallery}
                    onCreateFolderAndMoveItems={handleCreateFolderAndMoveItems}
                    wishlistIds={wishlistIds}
                    onImportItems={handleImportItems}
                    onImportVaultItems={handleImportVaultItems}
                    onSelectImage={handleImagePress}
                    onSelectVideo={handleVideoPress}
                    onSelectDocument={handleDocumentPress}
                    onToggleWishlist={handleToggleWishlist}
                    onBulkDeleteItems={handleBulkDeleteItems}
                    onOpenWishlist={() => setCurrentScreen('wishlist')}
                    onSignOut={handleSignOut}
                    onOpenAISearch={() => {
                      setSearchScope('gallery');
                      setActiveSearchQuery('');
                      setCurrentScreen('ai-search');
                    }}
                    onOpenVaultAISearch={() => {
                      setSearchScope('vault');
                      setActiveSearchQuery('');
                      setCurrentScreen('ai-search');
                    }}
                  />
                ) : currentScreen === 'wishlist' ? (
                  <WishlistScreen
                    key="wishlist"
                    items={allGalleryAndFolderItems}
                    wishlistIds={wishlistIds}
                    onBack={() => setCurrentScreen('home')}
                    onSelectImage={handleImagePress}
                    onSelectVideo={handleVideoPress}
                    onSelectDocument={handleDocumentPress}
                    onToggleWishlist={handleToggleWishlist}
                  />
                ) : currentScreen === 'ai-search' ? (
                  <AISearchScreen
                    key="ai-search"
                    importedItems={
                      searchScope === 'vault' ? vaultItems : importedItems
                    }
                    recentContexts={recentContexts}
                    activeQuery={activeSearchQuery}
                    onBack={() => {
                      setActiveSearchQuery('');
                      setCurrentScreen('home');
                    }}
                    onOpenHistory={() => setCurrentScreen('search-history')}
                    onRunSearch={handleRunSearch}
                    onClearSearch={handleClearSearch}
                    onSelectImage={handleImagePress}
                    onSelectVideo={handleVideoPress}
                    onSelectDocument={handleDocumentPress}
                  />
                ) : (
                  <SearchHistoryScreen
                    key="search-history"
                    history={recentContexts}
                    onBack={() => setCurrentScreen('ai-search')}
                    onSelectQuery={handleSelectHistoryQuery}
                    onRemoveItem={handleRemoveHistoryItem}
                    onResetDefaults={handleResetHistory}
                  />
                )}
              </AnimatePresence>
            </div>

            {viewerOpen && activeSelectedMedia && (
              <FullScreenImageViewer
                key={activeSelectedMedia.id}
                media={activeSelectedMedia}
                images={viewerImages}
                initialImageId={activeSelectedMedia.id}
                initialImageUri={activeSelectedMedia.previewUrl}
                initialOriginRect={viewerOriginRect}
                initialAspectRatio={viewerAspectRatio}
                getThumbnailRect={getThumbnailRect}
                albums={albums}
                wishlistIds={wishlistIds}
                onClose={handleCloseViewer}
                onUpdateImage={handleUpdateImage}
                onToggleWishlist={handleToggleWishlist}
                onCopyToAlbum={handleCopyToAlbum}
                onCreateAlbum={handleCreateAlbum}
                onMoveToVault={handleMoveToVault}
                onRemoveFromGalleryX={handleRemoveFromGalleryX}
              />
            )}

            {videoViewerOpen && activeSelectedVideo && (
              <FullScreenVideoViewer
                key={activeSelectedVideo.id}
                media={activeSelectedVideo}
                videos={viewerVideos}
                initialVideoId={activeSelectedVideo.id}
                albums={albums}
                wishlistIds={wishlistIds}
                onClose={handleCloseVideoViewer}
                onUpdateVideo={handleUpdateImage}
                onToggleWishlist={handleToggleWishlist}
                onCopyToAlbum={handleCopyToAlbum}
                onCreateAlbum={handleCreateAlbum}
                onMoveToVault={handleMoveToVault}
                onRemoveFromGalleryX={handleRemoveFromGalleryX}
              />
            )}

            {documentViewerOpen && activeSelectedDocument && (
              <DocumentViewerRouter
                key={activeSelectedDocument.id}
                item={activeSelectedDocument}
                isWishlisted={
                  wishlistIds.has(activeSelectedDocument.id) ||
                  Boolean(activeSelectedDocument.isFavourite)
                }
                onToggleWishlist={handleToggleWishlist}
                onClose={handleCloseDocumentViewer}
              />
            )}

            {/* Undo Toast for GalleryX Deletion */}
            <AnimatePresence>
              {undoDeleted && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.18 }}
                  className="fixed bottom-[84px] min-[420px]:bottom-[98px] left-1/2 -translate-x-1/2 z-[60] flex items-center gap-3 px-4 py-2 rounded-full bg-[#111111]/95 border border-[#555555] shadow-2xl"
                >
                  <span className="text-[12px] text-white whitespace-nowrap">
                    Removed from GalleryX
                  </span>
                  <button
                    type="button"
                    onClick={handleUndoDelete}
                    className="text-[12px] font-semibold text-white underline underline-offset-2 hover:text-[#EAEAEA]"
                  >
                    Undo
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <IPhoneHomeIndicator overlayMode={anyViewerOpen} />
          </div>
        </div>
      </div>

      {/* Preview Slide Switcher docked cleanly below the iPhone frame */}
      <PreviewSlideSwitcher
        currentScreen={currentScreen}
        onSelectScreen={handleSelectScreen}
      />
    </div>
  );
}
