import type { ImportedMediaItem } from '../types/navigation';

const WISHLIST_STORAGE_KEY = 'galleryx_wishlist_ids_v1';

class WishlistRepositoryImpl {
  private loadRawSet(): Set<string> {
    try {
      const raw = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return new Set();
      return new Set(
        parsed.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0)
      );
    } catch {
      return new Set();
    }
  }

  private saveSet(ids: Set<string>): void {
    try {
      window.localStorage.setItem(
        WISHLIST_STORAGE_KEY,
        JSON.stringify(Array.from(ids))
      );
    } catch {
      // Ignore storage quota / private browsing errors
    }
  }

  getAllIds(): string[] {
    return Array.from(this.loadRawSet());
  }

  has(id: string): boolean {
    if (!id) return false;
    return this.loadRawSet().has(id);
  }

  setSaved(id: string, saved: boolean): string[] {
    if (!id) return this.getAllIds();
    const set = this.loadRawSet();
    if (saved) {
      set.add(id);
    } else {
      set.delete(id);
    }
    this.saveSet(set);
    return Array.from(set);
  }

  toggle(id: string): { nextSaved: boolean; ids: string[] } {
    if (!id) return { nextSaved: false, ids: this.getAllIds() };
    const set = this.loadRawSet();
    const nextSaved = !set.has(id);
    if (nextSaved) {
      set.add(id);
    } else {
      set.delete(id);
    }
    this.saveSet(set);
    return { nextSaved, ids: Array.from(set) };
  }

  remove(id: string): string[] {
    return this.setSaved(id, false);
  }

  removeMany(ids: string[]): string[] {
    if (ids.length === 0) return this.getAllIds();
    const set = this.loadRawSet();
    let changed = false;
    for (const id of ids) {
      if (set.delete(id)) {
        changed = true;
      }
    }
    if (changed) {
      this.saveSet(set);
    }
    return Array.from(set);
  }

  pruneMissing(validIds: Set<string>): string[] {
    const current = this.loadRawSet();
    let changed = false;
    for (const id of current) {
      if (!validIds.has(id)) {
        current.delete(id);
        changed = true;
      }
    }
    if (changed) {
      this.saveSet(current);
    }
    return Array.from(current);
  }

  hydrateFromMediaItems(items: ImportedMediaItem[]): string[] {
    const set = this.loadRawSet();
    let changed = false;
    for (const item of items) {
      if (item.isFavourite && !set.has(item.id)) {
        set.add(item.id);
        changed = true;
      }
    }
    if (changed) {
      this.saveSet(set);
    }
    return Array.from(set);
  }
}

export const WishlistRepository = new WishlistRepositoryImpl();
