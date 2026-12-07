import type { SearchContextItem } from '../types/navigation';

const STORAGE_KEY = 'galleryx_recent_search_contexts_v1';

export const DEFAULT_SEARCH_CONTEXTS: SearchContextItem[] = [
  {
    id: 'ctx-1',
    query: 'College farewell photos',
    createdAt: 1731740006000,
  },
  {
    id: 'ctx-2',
    query: 'Google internship deadline screenshot email',
    createdAt: 1731740005000,
  },
  {
    id: 'ctx-3',
    query: 'My laptop purchase receipt',
    createdAt: 1731740004000,
  },
  {
    id: 'ctx-4',
    query: 'Machine learning notes PDF',
    createdAt: 1731740003000,
  },
  {
    id: 'ctx-5',
    query: 'Photos from Hyderabad trip',
    createdAt: 1731740002000,
  },
  {
    id: 'ctx-6',
    query: 'Bank education loan documents and checklist',
    createdAt: 1731740001000,
  },
];

export function loadRecentSearchContexts(): SearchContextItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      saveRecentSearchContexts(DEFAULT_SEARCH_CONTEXTS);
      return DEFAULT_SEARCH_CONTEXTS;
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return DEFAULT_SEARCH_CONTEXTS;
    }

    const valid = parsed.filter(
      (item): item is SearchContextItem =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.query === 'string' &&
        item.query.trim().length > 0 &&
        typeof item.createdAt === 'number'
    );

    return valid.length > 0 ? valid : DEFAULT_SEARCH_CONTEXTS;
  } catch {
    return DEFAULT_SEARCH_CONTEXTS;
  }
}

export function saveRecentSearchContexts(items: SearchContextItem[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

export function upsertSearchContext(
  items: SearchContextItem[],
  rawQuery: string
): SearchContextItem[] {
  const normalized = rawQuery.trim();
  if (!normalized) return items;

  const existingIndex = items.findIndex(
    (item) => item.query.trim().toLowerCase() === normalized.toLowerCase()
  );

  const now = Date.now();
  let updated: SearchContextItem[];

  if (existingIndex !== -1) {
    const existing = items[existingIndex];
    const promoted: SearchContextItem = {
      ...existing,
      query: normalized,
      createdAt: now,
    };
    updated = [promoted, ...items.filter((_, idx) => idx !== existingIndex)];
  } else {
    const created: SearchContextItem = {
      id: `ctx-${now}`,
      query: normalized,
      createdAt: now,
    };
    updated = [created, ...items];
  }

  saveRecentSearchContexts(updated);
  return updated;
}

export function removeSearchContext(
  items: SearchContextItem[],
  id: string
): SearchContextItem[] {
  const updated = items.filter((item) => item.id !== id);
  saveRecentSearchContexts(updated);
  return updated;
}

export function resetDefaultSearchContexts(): SearchContextItem[] {
  saveRecentSearchContexts(DEFAULT_SEARCH_CONTEXTS);
  return DEFAULT_SEARCH_CONTEXTS;
}
