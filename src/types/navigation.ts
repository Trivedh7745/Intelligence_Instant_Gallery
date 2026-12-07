export type AppScreen =
  | 'splash'
  | 'login'
  | 'home'
  | 'ai-search'
  | 'search-history'
  | 'wishlist';

export type HomeTabId = 'home' | 'vault' | 'folder' | 'profile';

export type MediaCategory = 'images' | 'videos' | 'documents';

export interface ImportedMediaItem {
  id: string;
  name: string;
  sizeBytes: number;
  sizeLabel: string;
  mimeType: string;
  extension: string;
  category: MediaCategory;
  previewUrl?: string;
  importedAt: number;
  capturedAt?: number;
  lastModified?: number;
  width?: number;
  height?: number;
  albumName?: string;
  isFavourite?: boolean;
}

export interface SearchContextItem {
  id: string;
  query: string;
  createdAt: number;
}

export interface GalleryFolder {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  itemIds: string[];
  coverPhotoId?: string;
}

export interface ScreenSlide {
  id: AppScreen;
  index: string;
  label: string;
}

export const PREVIEW_SLIDES: ScreenSlide[] = [
  { id: 'splash', index: '01', label: 'Splash' },
  { id: 'login', index: '02', label: 'Login' },
  { id: 'home', index: '03', label: 'Home' },
  { id: 'ai-search', index: '04', label: 'AI Search' },
];

export type PrototypeActionId =
  | 'sign-in'
  | 'google-sign-in'
  | 'forgot-password'
  | 'create-account';

export interface PrototypeFeedback {
  action: PrototypeActionId;
  title: string;
  description: string;
  detailLabel?: string;
  detailValue?: string;
}
