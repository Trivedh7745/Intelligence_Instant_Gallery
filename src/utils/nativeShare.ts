import { deriveMimeType } from './fileTypeClassifier';
import {
  getTransientMediaBlob,
  loadPersistedMediaBlob,
} from './mediaStorage';
import type { ImportedMediaItem } from '../types/navigation';

export interface ShareMediaResult {
  status: 'shared' | 'cancelled' | 'downloaded' | 'unavailable';
  message?: string;
}

export async function resolveMediaBlob(
  item: ImportedMediaItem
): Promise<Blob | null> {
  const cached = getTransientMediaBlob(item.id);
  if (cached) return cached;

  const persisted = await loadPersistedMediaBlob(item.id);
  if (persisted) return persisted;

  if (item.previewUrl) {
    try {
      const response = await fetch(item.previewUrl);
      if (response.ok) {
        return await response.blob();
      }
    } catch {
      // Ignore fetch fallback error
    }
  }

  return null;
}

export async function shareMediaItem(
  item: ImportedMediaItem
): Promise<ShareMediaResult> {
  const resolvedMime = deriveMimeType(
    item.name,
    item.mimeType,
    item.extension
  );
  const blob = await resolveMediaBlob(item);

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      if (blob) {
        const file = new File([blob], item.name, {
          type: resolvedMime,
          lastModified: item.lastModified || item.importedAt || Date.now(),
        });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: item.name,
            files: [file],
          });
          return { status: 'shared' };
        }
      }

      await navigator.share({
        title: item.name,
        text: item.name,
      });
      return { status: 'shared' };
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        return { status: 'cancelled' };
      }
    }
  }

  if (blob) {
    try {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = item.name;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      return {
        status: 'downloaded',
        message: 'Native share unavailable — saved a local copy',
      };
    } catch {
      // Ignore download fallback errors
    }
  }

  return {
    status: 'unavailable',
    message: 'Native share dialog ready on supported devices',
  };
}

export async function shareMediaItems(
  items: ImportedMediaItem[]
): Promise<ShareMediaResult> {
  if (items.length === 0) {
    return { status: 'unavailable' };
  }
  if (items.length === 1) {
    return shareMediaItem(items[0]);
  }

  const resolvedEntries = await Promise.all(
    items.map(async (item) => {
      const blob = await resolveMediaBlob(item);
      if (!blob) return null;
      const resolvedMime = deriveMimeType(
        item.name,
        item.mimeType,
        item.extension
      );
      const file = new File([blob], item.name, {
        type: resolvedMime,
        lastModified: item.lastModified || item.importedAt || Date.now(),
      });
      return { item, blob, file };
    })
  );

  const validEntries = resolvedEntries.filter(
    (entry): entry is NonNullable<typeof entry> => entry !== null
  );
  const files = validEntries.map((entry) => entry.file);

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      if (files.length > 0 && navigator.canShare?.({ files })) {
        await navigator.share({
          title: `${files.length} items`,
          files,
        });
        return { status: 'shared' };
      }

      await navigator.share({
        title: `${items.length} items`,
        text: items.map((item) => item.name).join(', '),
      });
      return { status: 'shared' };
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        return { status: 'cancelled' };
      }
    }
  }

  if (validEntries.length > 0) {
    try {
      for (const entry of validEntries) {
        const url = URL.createObjectURL(entry.blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = entry.item.name;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
      return {
        status: 'downloaded',
        message: `Native share unavailable — saved ${validEntries.length} ${validEntries.length === 1 ? 'file' : 'files'}`,
      };
    } catch {
      // Ignore download fallback errors
    }
  }

  return {
    status: 'unavailable',
    message: 'Native share dialog ready on supported devices',
  };
}
