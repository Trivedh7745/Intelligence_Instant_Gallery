import { deriveMimeType } from './fileTypeClassifier';
import { registerTransientMediaBlob } from './mediaStorage';
import type { ImportedMediaItem, MediaCategory } from '../types/navigation';

export type ImportSourceType = 'files' | 'photos' | 'videos';

const IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'heic',
  'heif',
  'bmp',
  'svg',
  'avif',
  'ico',
  'tif',
  'tiff',
]);

const VIDEO_EXTENSIONS = new Set([
  'mp4',
  'mov',
  'm4v',
  'webm',
  'mkv',
  'avi',
  '3gp',
  '3g2',
  'wmv',
  'flv',
  'mpeg',
  'mpg',
  'ogv',
]);

const CATEGORY_ORDER: Record<MediaCategory, number> = {
  images: 0,
  videos: 1,
  documents: 2,
};

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function extractFileExtension(fileName: string): string {
  const match = fileName.toLowerCase().match(/\.([a-z0-9]{1,12})$/);
  return match ? match[1] : '';
}

export function classifyImportCategory(
  file: File,
  fallbackSource?: ImportSourceType
): MediaCategory {
  const mime = (file.type || '').toLowerCase();
  const ext = extractFileExtension(file.name);

  if (mime.startsWith('image/') || IMAGE_EXTENSIONS.has(ext)) {
    return 'images';
  }

  if (mime.startsWith('video/') || VIDEO_EXTENSIONS.has(ext)) {
    return 'videos';
  }

  if (!mime && !ext) {
    if (fallbackSource === 'photos') return 'images';
    if (fallbackSource === 'videos') return 'videos';
  }

  return 'documents';
}

export function createImportedItems(
  fileList: FileList,
  source: ImportSourceType
): ImportedMediaItem[] {
  const baseTime = Date.now();

  return Array.from(fileList).map((file, idx) => {
    const category = classifyImportCategory(file, source);
    const extension = extractFileExtension(file.name);
    const shouldCreatePreview = category === 'images' || category === 'videos';
    const capturedAt =
      typeof file.lastModified === 'number' && file.lastModified > 0
        ? file.lastModified
        : undefined;
    const id = `${category}-${baseTime}-${idx}-${file.name}-${file.size}`;
    const resolvedMime = deriveMimeType(file.name, file.type, extension);

    registerTransientMediaBlob(id, file);

    return {
      id,
      name: file.name,
      sizeBytes: file.size,
      sizeLabel: formatFileSize(file.size),
      mimeType: resolvedMime,
      extension,
      category,
      previewUrl: shouldCreatePreview ? URL.createObjectURL(file) : undefined,
      importedAt: baseTime + idx,
      capturedAt,
      lastModified: capturedAt,
      albumName: 'Recents',
      isFavourite: false,
    };
  });
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function formatImportDateHeading(timestamp: number): string {
  const date = new Date(timestamp);
  const day = date.getDate();
  const month = SHORT_MONTHS[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
}

export function getLocalDateKey(timestamp: number): string {
  const date = new Date(timestamp);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface ImportDateGroup {
  dateKey: string;
  label: string;
  items: ImportedMediaItem[];
}

export function groupItemsByImportDate(
  items: ImportedMediaItem[]
): ImportDateGroup[] {
  const groupsMap = new Map<string, ImportDateGroup>();

  const sortedByTime = [...items].sort((a, b) => {
    const timeDiff = b.importedAt - a.importedAt;
    if (timeDiff !== 0) return timeDiff;
    return a.name.localeCompare(b.name);
  });

  for (const item of sortedByTime) {
    const dateKey = getLocalDateKey(item.importedAt);
    let group = groupsMap.get(dateKey);
    if (!group) {
      group = {
        dateKey,
        label: formatImportDateHeading(item.importedAt),
        items: [],
      };
      groupsMap.set(dateKey, group);
    }
    group.items.push(item);
  }

  return Array.from(groupsMap.values()).sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey)
  );
}

export function sortImportedItemsByCategory(
  items: ImportedMediaItem[]
): ImportedMediaItem[] {
  return [...items].sort((a, b) => {
    const categoryDiff = CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category];
    if (categoryDiff !== 0) return categoryDiff;

    const timeDiff = b.importedAt - a.importedAt;
    if (timeDiff !== 0) return timeDiff;

    return a.name.localeCompare(b.name);
  });
}
