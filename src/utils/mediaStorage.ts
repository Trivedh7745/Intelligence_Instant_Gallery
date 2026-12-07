import type { ImportedMediaItem } from '../types/navigation';

const DB_NAME = 'galleryx_media_db';
const DB_VERSION = 1;
const STORE_MEDIA = 'media_items';
const ALBUMS_STORAGE_KEY = 'galleryx_albums_v1';
const CLEAR_CURRENT_IMAGES_KEY = 'galleryx_cleared_images_20261117_v1';

interface StoredMediaRecord {
  id: string;
  item: Omit<ImportedMediaItem, 'previewUrl'>;
  blob?: Blob;
  inVault?: boolean;
  folderOnly?: boolean;
  isFolderCover?: boolean;
}

const transientBlobRegistry = new Map<string, Blob>();

export function registerTransientMediaBlob(id: string, blob: Blob): void {
  transientBlobRegistry.set(id, blob);
}

export function getTransientMediaBlob(id: string): Blob | undefined {
  return transientBlobRegistry.get(id);
}

export async function loadPersistedMediaBlob(id: string): Promise<Blob | null> {
  const cached = transientBlobRegistry.get(id);
  if (cached) return cached;
  try {
    const db = await openMediaDatabase();
    const record = await new Promise<StoredMediaRecord | undefined>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_MEDIA, 'readonly');
        const store = tx.objectStore(STORE_MEDIA);
        const req = store.get(id);
        req.onsuccess = () => resolve(req.result as StoredMediaRecord | undefined);
        req.onerror = () => reject(req.error);
      }
    );
    db.close();
    if (record?.blob) {
      transientBlobRegistry.set(id, record.blob);
      return record.blob;
    }
    return null;
  } catch {
    return null;
  }
}

function openMediaDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

function stripPreviewUrl(
  item: ImportedMediaItem
): Omit<ImportedMediaItem, 'previewUrl'> {
  const { previewUrl: _ignored, ...rest } = item;
  return rest;
}

function shouldPurgeCurrentGalleryImages(): boolean {
  try {
    return window.localStorage.getItem(CLEAR_CURRENT_IMAGES_KEY) !== '1';
  } catch {
    return false;
  }
}

function markCurrentGalleryImagesPurged(): void {
  try {
    window.localStorage.setItem(CLEAR_CURRENT_IMAGES_KEY, '1');
  } catch {
    // Ignore storage errors cleanly
  }
}

export async function clearGalleryImages(): Promise<boolean> {
  try {
    const db = await openMediaDatabase();
    const records = await new Promise<StoredMediaRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const store = tx.objectStore(STORE_MEDIA);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as StoredMediaRecord[]) || []);
      req.onerror = () => reject(req.error);
    });

    const idsToDelete = records
      .filter(
        (rec) => !rec.inVault && !rec.isFolderCover && rec.item.category === 'images'
      )
      .map((rec) => rec.id);

    if (idsToDelete.length > 0) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_MEDIA, 'readwrite');
        const store = tx.objectStore(STORE_MEDIA);
        for (const id of idsToDelete) {
          store.delete(id);
          transientBlobRegistry.delete(id);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function loadPersistedGalleryMedia(): Promise<{
  galleryItems: ImportedMediaItem[];
  vaultItems: ImportedMediaItem[];
  folderMediaItems: ImportedMediaItem[];
  folderCoverUrls: Record<string, string>;
}> {
  try {
    const needsPurge = shouldPurgeCurrentGalleryImages();
    if (needsPurge) {
      const cleared = await clearGalleryImages();
      if (cleared) {
        markCurrentGalleryImagesPurged();
      }
    }

    const db = await openMediaDatabase();
    const records = await new Promise<StoredMediaRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const store = tx.objectStore(STORE_MEDIA);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as StoredMediaRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();

    const galleryItems: ImportedMediaItem[] = [];
    const vaultItems: ImportedMediaItem[] = [];
    const folderMediaItems: ImportedMediaItem[] = [];
    const folderCoverUrls: Record<string, string> = {};

    for (const rec of records) {
      let previewUrl: string | undefined;
      if (rec.blob) {
        transientBlobRegistry.set(rec.id, rec.blob);
        previewUrl = URL.createObjectURL(rec.blob);
      }

      if (rec.isFolderCover) {
        if (previewUrl) {
          folderCoverUrls[rec.id] = previewUrl;
        }
        continue;
      }

      const hydrated: ImportedMediaItem = {
        ...rec.item,
        previewUrl,
      };

      if (rec.inVault) {
        vaultItems.push(hydrated);
      } else if (rec.folderOnly) {
        folderMediaItems.push(hydrated);
      } else {
        galleryItems.push(hydrated);
      }
    }

    return { galleryItems, vaultItems, folderMediaItems, folderCoverUrls };
  } catch {
    return {
      galleryItems: [],
      vaultItems: [],
      folderMediaItems: [],
      folderCoverUrls: {},
    };
  }
}

export async function persistMediaItem(
  item: ImportedMediaItem,
  options?: { inVault?: boolean; folderOnly?: boolean; explicitBlob?: Blob }
): Promise<void> {
  try {
    const db = await openMediaDatabase();
    const existingBlob =
      options?.explicitBlob || transientBlobRegistry.get(item.id);

    const record: StoredMediaRecord = {
      id: item.id,
      item: stripPreviewUrl(item),
      blob: existingBlob,
      inVault: Boolean(options?.inVault),
      folderOnly: Boolean(options?.folderOnly),
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage quota or private browsing errors cleanly
  }
}

export async function persistMediaItemsBatch(
  items: ImportedMediaItem[],
  inVault = false,
  folderOnly = false
): Promise<void> {
  if (items.length === 0) return;
  try {
    const db = await openMediaDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      for (const item of items) {
        const record: StoredMediaRecord = {
          id: item.id,
          item: stripPreviewUrl(item),
          blob: transientBlobRegistry.get(item.id),
          inVault,
          folderOnly,
        };
        store.put(record);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage errors cleanly
  }
}

export async function setPersistedMediaFolderOnlyBatch(
  ids: string[],
  folderOnly: boolean
): Promise<void> {
  if (ids.length === 0) return;
  const uniqueIds = Array.from(new Set(ids));
  try {
    const db = await openMediaDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      for (const id of uniqueIds) {
        const getReq = store.get(id);
        getReq.onsuccess = () => {
          const rec = getReq.result as StoredMediaRecord | undefined;
          if (!rec || rec.inVault) return;
          store.put({
            ...rec,
            folderOnly,
          });
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage errors cleanly
  }
}

export async function removePersistedMediaItem(
  id: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (typeof indexedDB === 'undefined') {
    transientBlobRegistry.delete(id);
    return { ok: true };
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openMediaDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      const req = store.delete(id);
      req.onerror = () =>
        reject(req.error || new Error('Could not delete media item.'));
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error || new Error('Delete transaction failed.'));
    });
    transientBlobRegistry.delete(id);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Could not delete item from device storage. Original file kept unchanged.',
    };
  } finally {
    db?.close();
  }
}

export async function removePersistedMediaItemsBatch(
  ids: string[]
): Promise<{
  deletedIds: string[];
  failedIds: string[];
  error?: string;
}> {
  if (ids.length === 0) {
    return { deletedIds: [], failedIds: [] };
  }

  const uniqueIds = Array.from(new Set(ids));

  if (typeof indexedDB === 'undefined') {
    for (const id of uniqueIds) {
      transientBlobRegistry.delete(id);
    }
    return { deletedIds: uniqueIds, failedIds: [] };
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openMediaDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      for (const id of uniqueIds) {
        const req = store.delete(id);
        req.onerror = () =>
          reject(req.error || new Error('Could not delete media item.'));
      }
      tx.oncomplete = () => resolve();
      tx.onabort = () =>
        reject(tx.error || new Error('Bulk delete transaction aborted.'));
      tx.onerror = () =>
        reject(tx.error || new Error('Bulk delete transaction failed.'));
    });

    for (const id of uniqueIds) {
      transientBlobRegistry.delete(id);
    }
    return { deletedIds: uniqueIds, failedIds: [] };
  } catch {
    return {
      deletedIds: [],
      failedIds: uniqueIds,
      error:
        'Could not delete selected items from device storage. Please check storage permissions and try again.',
    };
  } finally {
    db?.close();
  }
}

export async function renamePersistedMediaItem(
  item: ImportedMediaItem,
  newFullName: string
): Promise<
  | { ok: true; updatedItem: ImportedMediaItem }
  | { ok: false; error: string }
> {
  const trimmedName = newFullName.trim();
  if (!trimmedName) {
    return { ok: false, error: 'Filename cannot be empty.' };
  }

  const updatedItem: ImportedMediaItem = {
    ...item,
    name: trimmedName,
  };

  const cachedBlob = transientBlobRegistry.get(item.id);

  if (typeof indexedDB === 'undefined') {
    if (cachedBlob && typeof File !== 'undefined') {
      const renamedFile = new File([cachedBlob], trimmedName, {
        type: cachedBlob.type || item.mimeType || 'image/jpeg',
        lastModified: item.lastModified || Date.now(),
      });
      transientBlobRegistry.set(item.id, renamedFile);
    }
    return { ok: true, updatedItem };
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openMediaDatabase();
    const renamedBlob = await new Promise<Blob | undefined>(
      (resolve, reject) => {
        const tx = db!.transaction(STORE_MEDIA, 'readwrite');
        const store = tx.objectStore(STORE_MEDIA);
        const getReq = store.get(item.id);

        getReq.onsuccess = () => {
          const existingRecord = getReq.result as StoredMediaRecord | undefined;
          const sourceBlob = existingRecord?.blob || cachedBlob;
          let nextBlob: Blob | undefined = sourceBlob;

          if (sourceBlob && typeof File !== 'undefined') {
            nextBlob = new File([sourceBlob], trimmedName, {
              type: sourceBlob.type || item.mimeType || 'image/jpeg',
              lastModified: item.lastModified || Date.now(),
            });
          }

          const updatedRecord: StoredMediaRecord = {
            id: item.id,
            item: stripPreviewUrl(updatedItem),
            blob: nextBlob,
            inVault: Boolean(existingRecord?.inVault),
            folderOnly: Boolean(existingRecord?.folderOnly),
          };

          const putReq = store.put(updatedRecord);
          putReq.onerror = () =>
            reject(putReq.error || new Error('Failed to write renamed file.'));
          tx.oncomplete = () => resolve(nextBlob);
          tx.onerror = () =>
            reject(tx.error || new Error('Rename transaction failed.'));
        };

        getReq.onerror = () =>
          reject(getReq.error || new Error('Could not read original file.'));
      }
    );

    if (renamedBlob) {
      transientBlobRegistry.set(item.id, renamedBlob);
    }

    return { ok: true, updatedItem };
  } catch {
    return {
      ok: false,
      error: 'Could not rename image in storage. Original file kept unchanged.',
    };
  } finally {
    db?.close();
  }
}

export function loadPersistedAlbums(defaults: string[]): string[] {
  try {
    const raw = window.localStorage.getItem(ALBUMS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((x): x is string => typeof x === 'string');
    }
  } catch {
    // Ignore storage errors
  }
  return defaults;
}

export function savePersistedAlbums(albums: string[]): void {
  try {
    window.localStorage.setItem(ALBUMS_STORAGE_KEY, JSON.stringify(albums));
  } catch {
    // Ignore storage errors
  }
}

export async function persistFolderCoverBlob(
  coverId: string,
  file: Blob & { name?: string; lastModified?: number }
): Promise<string | null> {
  if (!file || file.size <= 0) return null;
  transientBlobRegistry.set(coverId, file);
  const objectUrl = URL.createObjectURL(file);

  try {
    const db = await openMediaDatabase();
    const coverRecord: StoredMediaRecord = {
      id: coverId,
      blob: file,
      isFolderCover: true,
      item: {
        id: coverId,
        name: file.name || 'folder-cover',
        sizeBytes: file.size,
        sizeLabel: '',
        mimeType: file.type || 'image/jpeg',
        extension: 'img',
        category: 'images',
        importedAt: Date.now(),
        lastModified: file.lastModified || Date.now(),
      },
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      store.put(coverRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback gracefully to in-memory object URL for current session
  }

  return objectUrl;
}

export async function removePersistedFolderCoverBlob(
  coverId: string
): Promise<void> {
  transientBlobRegistry.delete(coverId);
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openMediaDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      store.delete(coverId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors cleanly
  }
}
