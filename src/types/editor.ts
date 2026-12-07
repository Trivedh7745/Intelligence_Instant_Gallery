import type React from 'react';

export type EditorToolId = 'crop' | 'filters' | 'adjust' | 'markup';

export type CapsuleMode = 'viewer' | 'editor' | EditorToolId;

export type CropAspectRatio =
  | 'free'
  | 'original'
  | '1:1'
  | '3:4'
  | '4:3'
  | '9:16'
  | '16:9';

export interface NormalizedCropBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type FilterPresetId =
  | 'none'
  | 'mono'
  | 'noir'
  | 'silver'
  | 'fade'
  | 'vivid'
  | 'warm'
  | 'cool';

export type AdjustParamKey =
  | 'exposure'
  | 'brightness'
  | 'contrast'
  | 'saturation'
  | 'warmth'
  | 'vignette';

export type AdjustValues = Record<AdjustParamKey, number>;

export type MarkupToolType = 'pen' | 'highlighter';

export interface MarkupPoint {
  x: number;
  y: number;
}

export interface MarkupStroke {
  id: string;
  tool: MarkupToolType;
  isEraser: boolean;
  color: string;
  sizeNormalized: number;
  points: MarkupPoint[];
}

export interface PhotoEditorState {
  rotationDeg: number;
  cropAspect: CropAspectRatio;
  cropBox: NormalizedCropBox;
  filterId: FilterPresetId;
  filterIntensity: number; // 0..100
  adjustments: AdjustValues;
  markupStrokes: MarkupStroke[];
}

export const DEFAULT_CROP_BOX: NormalizedCropBox = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
};

export const DEFAULT_ADJUST_VALUES: AdjustValues = {
  exposure: 0,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  vignette: 0,
};

export const createDefaultEditorState = (): PhotoEditorState => ({
  rotationDeg: 0,
  cropAspect: 'free',
  cropBox: { ...DEFAULT_CROP_BOX },
  filterId: 'none',
  filterIntensity: 100,
  adjustments: { ...DEFAULT_ADJUST_VALUES },
  markupStrokes: [],
});

export function isCropBoxModified(box: NormalizedCropBox): boolean {
  return (
    Math.abs(box.x) > 0.004 ||
    Math.abs(box.y) > 0.004 ||
    Math.abs(box.width - 1) > 0.004 ||
    Math.abs(box.height - 1) > 0.004
  );
}

export function areAdjustmentsModified(adjustments: AdjustValues): boolean {
  return (Object.keys(DEFAULT_ADJUST_VALUES) as AdjustParamKey[]).some(
    (key) => adjustments[key] !== DEFAULT_ADJUST_VALUES[key]
  );
}

export function hasEditorChanges(state: PhotoEditorState): boolean {
  return (
    state.rotationDeg !== 0 ||
    isCropBoxModified(state.cropBox) ||
    state.filterId !== 'none' ||
    areAdjustmentsModified(state.adjustments) ||
    state.markupStrokes.length > 0
  );
}

export interface CapsuleActionItem {
  id: string;
  label: string;
  icon: React.FC<{
    className?: string;
    strokeWidth?: number;
    fill?: string;
  }>;
  ariaLabel?: string;
  active?: boolean;
  filledIcon?: boolean;
  disabled?: boolean;
  holdToActivate?: boolean;
  onClick?: () => void;
  onHoldChange?: (holding: boolean) => void;
}
