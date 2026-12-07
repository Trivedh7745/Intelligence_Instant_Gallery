import type { GalleryFolder } from '../types/navigation';

const FOLDERS_STORAGE_KEY = 'galleryx_folders_v1';
const INVALID_FOLDER_CHARS_RE = /[\u0000-\u001F]/;

export function loadPersistedFolders(): GalleryFolder[] {
  try {
    const raw = window.localStorage.getItem(FOLDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is GalleryFolder =>
          Boolean(entry) &&
          typeof entry.id === 'string' &&
          typeof entry.name === 'string' &&
          entry.name.trim().length > 0 &&
          typeof entry.createdAt === 'number' &&
          Array.isArray(entry.itemIds)
      )
      .map((entry) => ({
        id: entry.id,
        name: entry.name.trim(),
        createdAt: entry.createdAt,
        updatedAt:
          typeof entry.updatedAt === 'number' ? entry.updatedAt : entry.createdAt,
        itemIds: Array.from(
          new Set(entry.itemIds.filter((id): id is string => typeof id === 'string'))
        ),
        coverPhotoId:
          typeof entry.coverPhotoId === 'string' && entry.coverPhotoId.trim()
            ? entry.coverPhotoId
            : undefined,
      }));
  } catch {
    return [];
  }
}

export function savePersistedFolders(folders: GalleryFolder[]): void {
  try {
    window.localStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(folders));
  } catch {
    // Ignore storage quota or private-mode errors cleanly
  }
}

export function validateFolderName(
  rawInput: string,
  existingFolders: GalleryFolder[],
  excludeFolderId?: string
): { ok: true; name: string } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter a folder name.' };
  }
  if (INVALID_FOLDER_CHARS_RE.test(trimmed)) {
    return { ok: false, error: 'Folder name contains invalid characters.' };
  }
  if (trimmed.length > 60) {
    return {
      ok: false,
      error: 'Folder name must be 60 characters or fewer.',
    };
  }

  const normalized = trimmed.toLowerCase();
  const duplicate = existingFolders.some(
    (folder) =>
      folder.id !== excludeFolderId &&
      folder.name.trim().toLowerCase() === normalized
  );
  if (duplicate) {
    return {
      ok: false,
      error: 'A folder with this name already exists.',
    };
  }

  return { ok: true, name: trimmed };
}

export function createFolderRecord(name: string): GalleryFolder {
  const now = Date.now();
  return {
    id: `folder-${now}-${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim(),
    createdAt: now,
    updatedAt: now,
    itemIds: [],
  };
}
