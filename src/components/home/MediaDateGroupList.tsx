import React, { useMemo, useState } from 'react';
import { Image as ImageIcon, Play } from 'lucide-react';
import { DocumentRow } from './DocumentRow';
import { SelectionCheckbox } from '../common/SelectionCheckbox';
import { groupItemsByImportDate } from '../../utils/importClassifier';
import type { ImportedMediaItem, MediaCategory } from '../../types/navigation';

interface MediaDateGroupListProps {
  filteredItems: ImportedMediaItem[];
  selectedCategory: MediaCategory | null;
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
  className?: string;
}

function formatThumbnailDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const totalSec = Math.floor(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MediaDateGroupList: React.FC<MediaDateGroupListProps> = ({
  filteredItems,
  selectedCategory,
  isSelectionMode,
  selectedIds,
  pressingItemId,
  getItemGestureProps,
  consumeSuppressedClick,
  onToggleSelectId,
  onSelectImage,
  onSelectVideo,
  onSelectDocument,
  className = 'mt-5 space-y-6 pb-4',
}) => {
  const [videoDurations, setVideoDurations] = useState<Record<string, number>>(
    {}
  );

  const dateGroups = useMemo(() => {
    return groupItemsByImportDate(filteredItems).map((group) => {
      const images = group.items.filter((i) => i.category === 'images');
      const videos = group.items.filter((i) => i.category === 'videos');
      const documents = group.items.filter((i) => i.category === 'documents');
      const allBlocks: {
        category: MediaCategory;
        label: string;
        items: ImportedMediaItem[];
      }[] = [
        { category: 'images', label: 'Images', items: images },
        { category: 'videos', label: 'Videos', items: videos },
        { category: 'documents', label: 'Documents', items: documents },
      ];
      const categoryBlocks = allBlocks.filter((b) => b.items.length > 0);

      return {
        dateKey: group.dateKey,
        label: group.label,
        categoryBlocks,
      };
    });
  }, [filteredItems]);

  const handleImagePress = (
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
    onSelectImage?.(item, rect, ar);
  };

  return (
    <div className={className}>
      {dateGroups.map((dateGroup) => {
        const showSubLabels =
          !selectedCategory && dateGroup.categoryBlocks.length > 1;

        return (
          <section key={dateGroup.dateKey} aria-label={dateGroup.label}>
            <h2 className="text-[14px] font-semibold text-white tracking-[-0.01em] mb-2.5">
              {dateGroup.label}
            </h2>

            <div className="space-y-3.5">
              {dateGroup.categoryBlocks.map((block) => (
                <div key={block.category}>
                  {showSubLabels && (
                    <p className="text-[11px] font-medium text-[#A0A0A0] mb-1.5">
                      {block.label}
                    </p>
                  )}

                  {block.category === 'images' ? (
                    <div className="grid grid-cols-3 gap-2">
                      {block.items.map((item) => {
                        const isSelected =
                          isSelectionMode && selectedIds.has(item.id);
                        const isPressing = pressingItemId === item.id;
                        return (
                          <div
                            key={item.id}
                            role="button"
                            tabIndex={0}
                            data-gallery-thumb-id={item.id}
                            {...getItemGestureProps(item)}
                            style={{ WebkitTouchCallout: 'none' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (consumeSuppressedClick()) return;
                              if (isSelectionMode) {
                                onToggleSelectId(item.id);
                                return;
                              }
                              handleImagePress(item, e.currentTarget);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                if (isSelectionMode) {
                                  onToggleSelectId(item.id);
                                  return;
                                }
                                handleImagePress(item, e.currentTarget);
                              }
                            }}
                            aria-label={
                              isSelectionMode
                                ? `${isSelected ? 'Deselect' : 'Select'} ${item.name}`
                                : `View ${item.name}`
                            }
                            className={`relative aspect-square rounded-xl overflow-hidden border bg-white/[0.03] touch-manipulation select-none cursor-pointer transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                              isSelected
                                ? 'border-white ring-2 ring-white/80'
                                : 'border-white/15'
                            } ${isPressing ? 'scale-[0.97]' : ''}`}
                          >
                            {item.previewUrl ? (
                              <img
                                src={item.previewUrl}
                                alt={item.name || 'Gallery image'}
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
                            {isSelectionMode && (
                              <div className="absolute top-1.5 right-1.5 z-10">
                                <SelectionCheckbox
                                  checked={isSelected}
                                  onToggle={() => onToggleSelectId(item.id)}
                                  ariaLabel={`${isSelected ? 'Deselect' : 'Select'} ${item.name}`}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : block.category === 'videos' ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      {block.items.map((item) => {
                        const durationSec = videoDurations[item.id];
                        const isSelected =
                          isSelectionMode && selectedIds.has(item.id);
                        const isPressing = pressingItemId === item.id;
                        return (
                          <div
                            key={item.id}
                            role="button"
                            tabIndex={0}
                            data-gallery-video-id={item.id}
                            {...getItemGestureProps(item)}
                            style={{ WebkitTouchCallout: 'none' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (consumeSuppressedClick()) return;
                              if (isSelectionMode) {
                                onToggleSelectId(item.id);
                                return;
                              }
                              onSelectVideo?.(item);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                if (isSelectionMode) {
                                  onToggleSelectId(item.id);
                                  return;
                                }
                                onSelectVideo?.(item);
                              }
                            }}
                            aria-label={
                              isSelectionMode
                                ? `${isSelected ? 'Deselect' : 'Select'} ${item.name}`
                                : `Play ${item.name}`
                            }
                            className={`relative aspect-[16/10] rounded-2xl overflow-hidden border bg-white/[0.03] touch-manipulation select-none cursor-pointer transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                              isSelected
                                ? 'border-white ring-2 ring-white/80'
                                : 'border-white/15'
                            } ${
                              isPressing
                                ? 'scale-[0.97]'
                                : 'active:scale-[0.985]'
                            }`}
                          >
                            {item.previewUrl && (
                              <video
                                src={item.previewUrl}
                                muted
                                playsInline
                                preload="metadata"
                                onLoadedMetadata={(e) => {
                                  const dur = e.currentTarget.duration;
                                  if (Number.isFinite(dur) && dur >= 0) {
                                    setVideoDurations((prev) =>
                                      prev[item.id] === dur
                                        ? prev
                                        : { ...prev, [item.id]: dur }
                                    );
                                  }
                                }}
                                className="absolute inset-0 w-full h-full object-cover opacity-85 pointer-events-none select-none"
                              />
                            )}
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                              <span className="w-8 h-8 rounded-full bg-black/70 border border-white/25 flex items-center justify-center text-white">
                                <Play
                                  className="w-3.5 h-3.5 translate-x-[0.5px]"
                                  strokeWidth={2}
                                />
                              </span>
                            </div>
                            {isSelectionMode && (
                              <div className="absolute top-2 right-2 z-10">
                                <SelectionCheckbox
                                  checked={isSelected}
                                  onToggle={() => onToggleSelectId(item.id)}
                                  ariaLabel={`${isSelected ? 'Deselect' : 'Select'} ${item.name}`}
                                />
                              </div>
                            )}
                            {durationSec !== undefined && (
                              <span
                                aria-label={`Duration ${formatThumbnailDuration(durationSec)}`}
                                className="absolute bottom-2 right-2 z-10 px-1.5 py-0.5 rounded-md bg-black/75 border border-white/15 text-[10px] font-medium text-white tabular-nums leading-tight pointer-events-none select-none"
                              >
                                {formatThumbnailDuration(durationSec)}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {block.items.map((item) => (
                        <DocumentRow
                          key={item.id}
                          item={item}
                          showWishlistAction={false}
                          selectionMode={isSelectionMode}
                          isSelected={
                            isSelectionMode && selectedIds.has(item.id)
                          }
                          isPressing={pressingItemId === item.id}
                          gestureProps={getItemGestureProps(item)}
                          consumeSuppressedClick={consumeSuppressedClick}
                          onToggleSelect={(doc) => onToggleSelectId(doc.id)}
                          onOpen={(doc) => onSelectDocument?.(doc)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
};
