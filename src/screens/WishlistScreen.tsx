import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  Heart,
  Image as ImageIcon,
  Play,
  FileText,
} from 'lucide-react';
import { DocumentRow } from '../components/home/DocumentRow';
import { WishlistButton } from '../components/common/WishlistButton';
import { sortImportedItemsByCategory } from '../utils/importClassifier';
import type { ImportedMediaItem, MediaCategory } from '../types/navigation';

interface WishlistScreenProps {
  items: ImportedMediaItem[];
  wishlistIds: Set<string>;
  onBack: () => void;
  onSelectImage: (
    media: ImportedMediaItem,
    originRect?: DOMRect | null,
    aspectRatio?: number
  ) => void;
  onSelectVideo: (media: ImportedMediaItem) => void;
  onSelectDocument: (media: ImportedMediaItem) => void;
  onToggleWishlist: (item: ImportedMediaItem) => void;
}

const FILTERS: {
  id: MediaCategory;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'images', label: 'Images', icon: ImageIcon },
  { id: 'videos', label: 'Videos', icon: Play },
  { id: 'documents', label: 'Documents', icon: FileText },
];

export const WishlistScreen: React.FC<WishlistScreenProps> = ({
  items,
  wishlistIds,
  onBack,
  onSelectImage,
  onSelectVideo,
  onSelectDocument,
  onToggleWishlist,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [filter, setFilter] = useState<MediaCategory>('images');

  const wishlistedItems = useMemo(() => {
    const saved = items.filter(
      (item) => wishlistIds.has(item.id) || Boolean(item.isFavourite)
    );
    return sortImportedItemsByCategory(saved);
  }, [items, wishlistIds]);

  const filteredItems = useMemo(() => {
    return wishlistedItems.filter((item) => item.category === filter);
  }, [filter, wishlistedItems]);

  const images = useMemo(
    () => filteredItems.filter((item) => item.category === 'images'),
    [filteredItems]
  );
  const videos = useMemo(
    () => filteredItems.filter((item) => item.category === 'videos'),
    [filteredItems]
  );
  const documents = useMemo(
    () => filteredItems.filter((item) => item.category === 'documents'),
    [filteredItems]
  );

  const handleImageCardTap = (
    item: ImportedMediaItem,
    containerEl: HTMLElement
  ) => {
    const imgEl = containerEl.querySelector('img');
    const rect = (imgEl || containerEl).getBoundingClientRect();
    const ar =
      imgEl && imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0
        ? imgEl.naturalWidth / imgEl.naturalHeight
        : item.width && item.height
          ? item.width / item.height
          : undefined;
    onSelectImage(item, rect, ar);
  };

  return (
    <motion.div
      key="wishlist-screen"
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: 14 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.14 } }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="flex-1 h-full min-h-0 w-full bg-black text-white flex flex-col overflow-hidden"
    >
      {/* Top Header */}
      <header className="shrink-0 z-20 bg-black border-b border-white/10 px-4 pt-3 pb-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="w-10 h-10 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white hover:border-white/70 active:scale-[0.94] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 shrink-0"
            >
              <ArrowLeft
                className="w-[18px] h-[18px]"
                strokeWidth={1.9}
                aria-hidden="true"
              />
            </button>
            <div className="min-w-0">
              <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.02em] text-white truncate">
                Wishlist
              </h1>
              <p className="text-[11.5px] text-[#A0A0A0] tabular-nums">
                {wishlistedItems.length}{' '}
                {wishlistedItems.length === 1 ? 'saved item' : 'saved items'}
              </p>
            </div>
          </div>
        </div>

        {/* Category Filters */}
        <div
          role="group"
          aria-label="Wishlist category filters"
          className="mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
        >
          {FILTERS.map((entry) => {
            const Icon = entry.icon;
            const isSelected = filter === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setFilter(entry.id)}
                aria-pressed={isSelected}
                className={`py-1.5 px-3 rounded-full border inline-flex items-center justify-center gap-1.5 text-[12px] font-medium whitespace-nowrap shrink-0 transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  isSelected
                    ? 'border-white bg-white/[0.14] text-white'
                    : 'border-white/20 bg-black text-white/90 hover:border-white/40 hover:bg-white/[0.03]'
                }`}
              >
                <Icon
                  className="w-[13px] h-[13px] text-white shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{entry.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col px-4 py-4 pb-8">
        {filteredItems.length === 0 ? (
          <section
            aria-label="Empty wishlist"
            className="min-h-full flex flex-col items-center justify-center text-center px-4 py-10"
          >
            <div className="w-16 h-16 rounded-full border border-white/15 bg-white/[0.03] flex items-center justify-center text-[#A0A0A0]">
              <Heart className="w-7 h-7" strokeWidth={1.6} aria-hidden="true" />
            </div>
            <h2 className="mt-5 text-[18px] font-semibold text-white tracking-[-0.01em]">
              {wishlistedItems.length === 0
                ? 'Your wishlist is empty'
                : `No saved ${filter}`}
            </h2>
            <p className="mt-2 max-w-[30ch] text-[14px] leading-[1.45] text-[#A0A0A0]">
              {wishlistedItems.length === 0
                ? 'Save your favourite photos, videos and documents here for quick access.'
                : `Items you mark with a heart in ${filter} will appear here.`}
            </p>
          </section>
        ) : (
          <div className="space-y-6">
            {images.length > 0 && (
              <section aria-label="Saved images">
                <div className="grid grid-cols-3 gap-2">
                  {images.map((item) => (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      data-gallery-thumb-id={item.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleImageCardTap(item, e.currentTarget);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          handleImageCardTap(item, e.currentTarget);
                        }
                      }}
                      aria-label={`View ${item.name}`}
                      className="relative aspect-square rounded-xl overflow-hidden border border-white/15 bg-white/[0.03] touch-manipulation select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                    >
                      {item.previewUrl ? (
                        <img
                          src={item.previewUrl}
                          alt={item.name || 'Saved image'}
                          draggable={false}
                          className="w-full h-full object-cover pointer-events-none select-none"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#A0A0A0]">
                          <ImageIcon
                            className="w-5 h-5"
                            strokeWidth={1.6}
                            aria-hidden="true"
                          />
                        </div>
                      )}
                      <div className="absolute top-1.5 right-1.5 z-10">
                        <WishlistButton
                          isWishlisted={true}
                          onToggle={() => onToggleWishlist(item)}
                          variant="card"
                          ariaLabel={`Remove ${item.name} from wishlist`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {videos.length > 0 && (
              <section aria-label="Saved videos">
                <div className="grid grid-cols-2 gap-2.5">
                  {videos.map((item) => (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectVideo(item);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          onSelectVideo(item);
                        }
                      }}
                      aria-label={`Play ${item.name}`}
                      className="relative aspect-[16/10] rounded-2xl overflow-hidden border border-white/15 bg-white/[0.03] touch-manipulation select-none cursor-pointer active:scale-[0.985] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                    >
                      {item.previewUrl && (
                        <video
                          src={item.previewUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="absolute inset-0 w-full h-full object-cover opacity-85 pointer-events-none select-none"
                        />
                      )}
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <span className="w-8 h-8 rounded-full bg-black/75 border border-white/25 flex items-center justify-center text-white">
                          <Play
                            className="w-3.5 h-3.5 translate-x-[0.5px]"
                            strokeWidth={2}
                          />
                        </span>
                      </div>
                      <div className="absolute top-1.5 right-1.5 z-10">
                        <WishlistButton
                          isWishlisted={true}
                          onToggle={() => onToggleWishlist(item)}
                          variant="card"
                          ariaLabel={`Remove ${item.name} from wishlist`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {documents.length > 0 && (
              <section aria-label="Saved documents">
                <div className="space-y-2">
                  {documents.map((item) => (
                    <DocumentRow
                      key={item.id}
                      item={item}
                      isWishlisted={true}
                      showWishlistAction={true}
                      onOpen={onSelectDocument}
                      onToggleWishlist={onToggleWishlist}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </motion.div>
  );
};
