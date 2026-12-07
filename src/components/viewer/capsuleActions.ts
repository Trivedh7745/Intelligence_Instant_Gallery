import {
  Check,
  Eraser,
  Eye,
  Heart,
  Pencil,
  Ratio,
  Redo2,
  RotateCcw,
  RotateCw,
  Share2,
  SlidersHorizontal,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type { CapsuleActionItem, CapsuleMode } from '../../types/editor';

export interface CapsuleActionContext {
  // Viewer state & handlers
  isFavourite: boolean;
  onEdit: () => void;
  onShare: () => void;
  onToggleFavourite: () => void;
  onDelete: () => void;

  // Editor default state & handlers
  hasEditorChanges: boolean;
  isSavingEdit: boolean;
  onResetAllEdits: () => void;
  onSaveEdits: () => void;
  onExitEditor: () => void;

  // Shared tool handlers
  isComparing: boolean;
  onCompareChange: (holding: boolean) => void;

  // Crop mode
  isRatioOpen: boolean;
  onApplyCrop: () => void;
  onRotateCrop: () => void;
  onToggleRatioPanel: () => void;
  onCancelCrop: () => void;

  // Filters mode
  isIntensityFocused: boolean;
  onApplyFilters: () => void;
  onFocusFilterIntensity: () => void;
  onCancelFilters: () => void;

  // Adjust mode
  onApplyAdjust: () => void;
  onResetCurrentAdjustGroup: () => void;
  onCancelAdjust: () => void;

  // Markup mode
  canUndoMarkup: boolean;
  canRedoMarkup: boolean;
  isEraserActive: boolean;
  onUndoMarkup: () => void;
  onRedoMarkup: () => void;
  onToggleEraser: () => void;
  onDoneMarkup: () => void;
}

export function getCapsuleActionsForMode(
  mode: CapsuleMode,
  ctx: CapsuleActionContext
): CapsuleActionItem[] {
  switch (mode) {
    case 'viewer':
      return [
        {
          id: 'viewer-edit',
          label: 'Edit',
          icon: Pencil,
          onClick: ctx.onEdit,
        },
        {
          id: 'viewer-share',
          label: 'Share',
          icon: Share2,
          onClick: ctx.onShare,
        },
        {
          id: 'viewer-favourite',
          label: 'Favourite',
          icon: Heart,
          active: ctx.isFavourite,
          filledIcon: ctx.isFavourite,
          ariaLabel: ctx.isFavourite
            ? 'Remove from favourites'
            : 'Add to favourites',
          onClick: ctx.onToggleFavourite,
        },
        {
          id: 'viewer-delete',
          label: 'Delete',
          icon: Trash2,
          onClick: ctx.onDelete,
        },
      ];

    case 'editor':
      return [
        {
          id: 'editor-reset',
          label: 'Reset',
          icon: RotateCcw,
          disabled: !ctx.hasEditorChanges || ctx.isSavingEdit,
          onClick: ctx.onResetAllEdits,
        },
        {
          id: 'editor-compare',
          label: 'Compare',
          icon: Eye,
          active: ctx.isComparing,
          disabled: !ctx.hasEditorChanges,
          holdToActivate: true,
          ariaLabel: 'Hold to compare with original image',
          onHoldChange: ctx.onCompareChange,
        },
        {
          id: 'editor-save',
          label: ctx.isSavingEdit ? 'Saving' : 'Save',
          icon: Check,
          active: ctx.hasEditorChanges,
          disabled: !ctx.hasEditorChanges || ctx.isSavingEdit,
          onClick: ctx.onSaveEdits,
        },
        {
          id: 'editor-exit',
          label: 'Cancel',
          icon: X,
          disabled: ctx.isSavingEdit,
          ariaLabel: 'Exit editor',
          onClick: ctx.onExitEditor,
        },
      ];

    case 'crop':
      return [
        {
          id: 'crop-apply',
          label: 'Apply',
          icon: Check,
          onClick: ctx.onApplyCrop,
        },
        {
          id: 'crop-rotate',
          label: 'Rotate',
          icon: RotateCw,
          ariaLabel: 'Rotate 90 degrees',
          onClick: ctx.onRotateCrop,
        },
        {
          id: 'crop-ratio',
          label: 'Ratio',
          icon: Ratio,
          active: ctx.isRatioOpen,
          ariaLabel: 'Select aspect ratio',
          onClick: ctx.onToggleRatioPanel,
        },
        {
          id: 'crop-cancel',
          label: 'Cancel',
          icon: X,
          onClick: ctx.onCancelCrop,
        },
      ];

    case 'filters':
      return [
        {
          id: 'filters-apply',
          label: 'Apply',
          icon: Check,
          onClick: ctx.onApplyFilters,
        },
        {
          id: 'filters-intensity',
          label: 'Intensity',
          icon: SlidersHorizontal,
          active: ctx.isIntensityFocused,
          ariaLabel: 'Adjust filter intensity',
          onClick: ctx.onFocusFilterIntensity,
        },
        {
          id: 'filters-compare',
          label: 'Compare',
          icon: Eye,
          active: ctx.isComparing,
          holdToActivate: true,
          ariaLabel: 'Hold to compare with original image',
          onHoldChange: ctx.onCompareChange,
        },
        {
          id: 'filters-cancel',
          label: 'Cancel',
          icon: X,
          onClick: ctx.onCancelFilters,
        },
      ];

    case 'adjust':
      return [
        {
          id: 'adjust-apply',
          label: 'Apply',
          icon: Check,
          onClick: ctx.onApplyAdjust,
        },
        {
          id: 'adjust-reset',
          label: 'Reset',
          icon: RotateCcw,
          ariaLabel: 'Reset current adjustment group',
          onClick: ctx.onResetCurrentAdjustGroup,
        },
        {
          id: 'adjust-compare',
          label: 'Compare',
          icon: Eye,
          active: ctx.isComparing,
          holdToActivate: true,
          ariaLabel: 'Hold to compare with original image',
          onHoldChange: ctx.onCompareChange,
        },
        {
          id: 'adjust-cancel',
          label: 'Cancel',
          icon: X,
          onClick: ctx.onCancelAdjust,
        },
      ];

    case 'markup':
      return [
        {
          id: 'markup-undo',
          label: 'Undo',
          icon: Undo2,
          disabled: !ctx.canUndoMarkup,
          onClick: ctx.onUndoMarkup,
        },
        {
          id: 'markup-redo',
          label: 'Redo',
          icon: Redo2,
          disabled: !ctx.canRedoMarkup,
          onClick: ctx.onRedoMarkup,
        },
        {
          id: 'markup-eraser',
          label: 'Eraser',
          icon: Eraser,
          active: ctx.isEraserActive,
          ariaLabel: ctx.isEraserActive
            ? 'Switch back to markup pen'
            : 'Activate eraser',
          onClick: ctx.onToggleEraser,
        },
        {
          id: 'markup-done',
          label: 'Done',
          icon: Check,
          onClick: ctx.onDoneMarkup,
        },
      ];
  }
}
