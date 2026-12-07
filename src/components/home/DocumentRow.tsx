import React from 'react';
import { FileIcon } from '../common/FileIcon';
import { WishlistButton } from '../common/WishlistButton';
import { SelectionCheckbox } from '../common/SelectionCheckbox';
import { classifyFileType } from '../../utils/fileTypeClassifier';
import type { ImportedMediaItem } from '../../types/navigation';

interface DocumentRowProps {
  item: ImportedMediaItem;
  isWishlisted?: boolean;
  showWishlistAction?: boolean;
  selectionMode?: boolean;
  isSelected?: boolean;
  isPressing?: boolean;
  onOpen: (item: ImportedMediaItem) => void;
  onToggleWishlist?: (item: ImportedMediaItem) => void;
  onToggleSelect?: (item: ImportedMediaItem) => void;
  gestureProps?: React.HTMLAttributes<HTMLDivElement> & Record<string, unknown>;
  consumeSuppressedClick?: () => boolean;
}

export const DocumentRow: React.FC<DocumentRowProps> = ({
  item,
  isWishlisted = false,
  showWishlistAction = false,
  selectionMode = false,
  isSelected = false,
  isPressing = false,
  onOpen,
  onToggleWishlist,
  onToggleSelect,
  gestureProps,
  consumeSuppressedClick,
}) => {
  const fileInfo = classifyFileType(item.name, item.mimeType, item.extension);

  const handleActivate = () => {
    if (selectionMode) {
      onToggleSelect?.(item);
    } else {
      onOpen(item);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      {...gestureProps}
      style={{ WebkitTouchCallout: 'none', ...(gestureProps?.style || {}) }}
      onClick={(e) => {
        e.stopPropagation();
        if (consumeSuppressedClick?.()) return;
        handleActivate();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          handleActivate();
        }
      }}
      aria-label={
        selectionMode
          ? `${isSelected ? 'Deselect' : 'Select'} ${item.name}`
          : `Open ${item.name}`
      }
      className={`flex items-center gap-3 px-3 py-2.5 rounded-2xl border bg-black transition-all cursor-pointer touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
        isSelected
          ? 'border-white ring-1 ring-white/75 bg-white/[0.06]'
          : 'border-white/15 hover:border-white/35 active:bg-white/[0.04]'
      } ${isPressing ? 'scale-[0.985]' : ''}`}
    >
      <FileIcon
        fileName={item.name}
        mimeType={item.mimeType}
        extension={item.extension}
      />

      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-medium text-white truncate">
          {item.name}
        </p>
        <p className="text-[11px] text-[#A0A0A0] tabular-nums mt-0.5 truncate">
          {fileInfo.badgeText} · {item.sizeLabel}
        </p>
      </div>

      {selectionMode ? (
        <SelectionCheckbox
          checked={isSelected}
          onToggle={() => onToggleSelect?.(item)}
          ariaLabel={`${isSelected ? 'Deselect' : 'Select'} ${item.name}`}
        />
      ) : (
        showWishlistAction &&
        onToggleWishlist && (
          <WishlistButton
            isWishlisted={isWishlisted}
            onToggle={() => onToggleWishlist(item)}
            variant="card"
            ariaLabel={
              isWishlisted
                ? `Remove ${item.name} from wishlist`
                : `Add ${item.name} to wishlist`
            }
          />
        )
      )}
    </div>
  );
};
