import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Sparkles,
  Upload,
  Image as ImageIcon,
  Play,
  FileText,
  Lock,
} from 'lucide-react';
import { MediaDateGroupList } from './MediaDateGroupList';
import { AnimatedMicIcon } from '../common/AnimatedMicIcon';
import { AnimatedVaultSearchIcon } from '../vault/AnimatedVaultSearchIcon';
import type { ImportedMediaItem, MediaCategory } from '../../types/navigation';

interface GalleryMediaSectionProps {
  sectionKey: string;
  mode: 'home' | 'vault';
  items: ImportedMediaItem[];
  filteredItems: ImportedMediaItem[];
  selectedCategory: MediaCategory | null;
  onToggleCategory: (category: MediaCategory) => void;
  onOpenSearch?: () => void;
  onOpenImport: () => void;
  isSelectionMode: boolean;
  selectedIds: Set<string>;
  pressingItemId: string | null;
  getItemGestureProps: (item: ImportedMediaItem) => Record<string, unknown>;
  consumeSuppressedClick: () => boolean;
  onToggleSelectId: (id: string) => void;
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

const EmptyGalleryIllustration: React.FC = () => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="w-16 h-16 text-[#A0A0A0]"
    aria-hidden="true"
  >
    <path d="M14 20v-4a6 6 0 0 1 6-6h26a6 6 0 0 1 6 6v24a6 6 0 0 1-6 6h-3" />
    <rect x="10" y="20" width="36" height="32" rx="6" />
    <circle cx="34" cy="30" r="3" />
    <path d="M12 45l9-9.5a2 2 0 0 1 2.9 0l6.1 6.5 4.2-4.2a2 2 0 0 1 2.8 0L44 45" />
  </svg>
);

export const GalleryMediaSection: React.FC<GalleryMediaSectionProps> = ({
  sectionKey,
  mode,
  items,
  filteredItems,
  selectedCategory,
  onToggleCategory,
  onOpenSearch,
  onOpenImport,
  isSelectionMode,
  selectedIds,
  pressingItemId,
  getItemGestureProps,
  consumeSuppressedClick,
  onToggleSelectId,
  onSelectImage,
  onSelectVideo,
  onSelectDocument,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const searchPlaceholder =
    mode === 'vault'
      ? 'Search your secure memories...'
      : 'Search anything you remember...';

  return (
    <motion.main
      key={sectionKey}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="flex-1 min-h-0 flex flex-col"
    >
      {/* Constant Search + Import + Category Filters Bar */}
      <div className="shrink-0 z-20 px-4 pt-2 pb-2.5 bg-black">
        {/* AI Search (~80%) + Import (~20%) Row */}
        <div className="flex items-center gap-2 w-full">
          {/* AI Search Capsule */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => onOpenSearch?.()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenSearch?.();
              }
            }}
            aria-label={searchPlaceholder}
            className="flex-1 min-w-0 h-[44px] rounded-full border border-white/25 bg-black pl-3 pr-1 flex items-center gap-2 cursor-pointer hover:border-white/45 active:scale-[0.99] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            {mode === 'vault' ? (
              <AnimatedVaultSearchIcon
                reducedMotion={Boolean(prefersReducedMotion)}
                className="w-[16px] h-[16px]"
              />
            ) : (
              <Sparkles
                className="w-[16px] h-[16px] text-white shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            )}
            <span className="flex-1 min-w-0 truncate text-[12.5px] text-[#A0A0A0] text-left select-none">
              {searchPlaceholder}
            </span>
            <button
              type="button"
              aria-label="Voice search"
              className="min-w-[36px] min-h-[36px] rounded-full bg-transparent flex items-center justify-center text-white shrink-0"
            >
              <AnimatedMicIcon
                reducedMotion={Boolean(prefersReducedMotion)}
                className="w-[17px] h-[17px]"
              />
            </button>
          </div>

          {/* Primary White Import Capsule */}
          <button
            type="button"
            onClick={onOpenImport}
            className="shrink-0 h-[44px] px-3.5 rounded-full bg-white text-black text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#EAEAEA] active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black whitespace-nowrap"
          >
            <Upload
              className="w-[14px] h-[14px] shrink-0"
              strokeWidth={2}
              aria-hidden="true"
            />
            <span>Import</span>
          </button>
        </div>

        {/* Media Category Filters */}
        <div
          role="group"
          aria-label="Media category filters"
          className="mt-3 grid grid-cols-[1fr_1fr_1.18fr] gap-1.5 sm:gap-2"
        >
          {CATEGORIES.map((category) => {
            const Icon = category.icon;
            const isSelected = selectedCategory === category.id;

            return (
              <button
                key={category.id}
                type="button"
                onClick={() => onToggleCategory(category.id)}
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

      {/* Scrollable Media Area */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-2 pb-6">
        {items.length === 0 ? (
          <section
            aria-label={mode === 'vault' ? 'Empty Vault' : 'Empty gallery'}
            className="min-h-full flex flex-col items-center justify-center text-center px-3 py-6"
          >
            {mode === 'vault' ? (
              <div className="w-16 h-16 rounded-full border border-white/15 bg-white/[0.03] flex items-center justify-center text-[#A0A0A0]">
                <Lock className="w-7 h-7" strokeWidth={1.6} aria-hidden="true" />
              </div>
            ) : (
              <EmptyGalleryIllustration />
            )}

            <h2 className="mt-5 text-[18px] font-semibold text-white tracking-[-0.01em]">
              {mode === 'vault' ? 'Your Vault is empty' : 'No items yet'}
            </h2>

            <p className="mt-2 max-w-[29ch] text-[14px] leading-[1.45] text-[#A0A0A0]">
              {mode === 'vault'
                ? 'Import your private photos, videos, and documents to keep them protected.'
                : 'Import your photos, videos or documents to get started.'}
            </p>

            <button
              type="button"
              onClick={onOpenImport}
              className="mt-6 min-h-[48px] px-9 rounded-full bg-white text-black text-[14px] font-semibold inline-flex items-center justify-center gap-2.5 hover:bg-[#EAEAEA] active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black whitespace-nowrap"
            >
              <Upload
                className="w-[17px] h-[17px]"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>Import</span>
            </button>
          </section>
        ) : selectedCategory && filteredItems.length === 0 ? (
          <section
            aria-label={`Empty ${selectedCategory} category`}
            className="min-h-full flex flex-col items-center justify-center text-center px-3 py-6"
          >
            <EmptyGalleryIllustration />

            <h2 className="mt-5 text-[18px] font-semibold text-white tracking-[-0.01em]">
              No {selectedCategory} yet
            </h2>

            <p className="mt-2 max-w-[29ch] text-[14px] leading-[1.45] text-[#A0A0A0]">
              {mode === 'vault'
                ? `Import private ${selectedCategory} to view them inside your Vault.`
                : `Import ${selectedCategory} from your device to view them here.`}
            </p>

            <button
              type="button"
              onClick={onOpenImport}
              className="mt-6 min-h-[48px] px-9 rounded-full bg-white text-black text-[14px] font-semibold inline-flex items-center justify-center gap-2.5 hover:bg-[#EAEAEA] active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black whitespace-nowrap"
            >
              <Upload
                className="w-[17px] h-[17px]"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span>Import</span>
            </button>
          </section>
        ) : (
          <MediaDateGroupList
            filteredItems={filteredItems}
            selectedCategory={selectedCategory}
            isSelectionMode={isSelectionMode}
            selectedIds={selectedIds}
            pressingItemId={pressingItemId}
            getItemGestureProps={getItemGestureProps}
            consumeSuppressedClick={consumeSuppressedClick}
            onToggleSelectId={onToggleSelectId}
            onSelectImage={onSelectImage}
            onSelectVideo={onSelectVideo}
            onSelectDocument={onSelectDocument}
            className="space-y-6 pb-4"
          />
        )}
      </div>
    </motion.main>
  );
};
