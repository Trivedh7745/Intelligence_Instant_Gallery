import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  X,
  Check,
  FolderPlus,
  Plus,
  FileText,
  Download,
  Share2,
  Smartphone,
  Shield,
  Trash2,
  Loader2,
} from 'lucide-react';
import {
  generateImagePdfBlob,
  type PdfOrientation,
  type PdfPageSize,
} from '../../utils/pdfExport';
import type { ImportedMediaItem } from '../../types/navigation';

export type ViewerModalMode =
  | 'copy-album'
  | 'move-album'
  | 'rename'
  | 'details'
  | 'pdf'
  | 'wallpaper'
  | 'vault'
  | 'delete'
  | null;

interface ViewerSecondaryModalsProps {
  mode: ViewerModalMode;
  item: ImportedMediaItem;
  dimensions: { width: number; height: number } | null;
  durationLabel?: string;
  albums: string[];
  onClose: () => void;
  onCopyToAlbum: (albumName: string) => void;
  onMoveToAlbum: (albumName: string) => void;
  onCreateAlbum: (albumName: string) => void;
  onRename: (
    newFullName: string
  ) =>
    | void
    | { ok: boolean; error?: string }
    | Promise<void | { ok: boolean; error?: string }>;
  onMoveToVault: () => void;
  onRemoveFromGalleryX: () => void;
  onNotify: (message: string) => void;
}

const INVALID_FILENAME_CHARS_RE = /[\\/:*?"<>|\u0000-\u001F]/;

function splitNameAndExtension(fullName: string): { base: string; ext: string } {
  const lastDot = fullName.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === fullName.length - 1) {
    return { base: fullName, ext: '' };
  }
  return {
    base: fullName.slice(0, lastDot),
    ext: fullName.slice(lastDot),
  };
}

function validateAndNormalizeFilename(
  rawInput: string,
  preservedExt: string
): { ok: true; fullName: string } | { ok: false; error: string } {
  let base = rawInput.trim();
  if (
    preservedExt &&
    base.toLowerCase().endsWith(preservedExt.toLowerCase()) &&
    base.length > preservedExt.length
  ) {
    base = base.slice(0, base.length - preservedExt.length).trim();
  }

  if (!base) {
    return { ok: false, error: 'Filename cannot be empty.' };
  }
  if (base === '.' || base === '..' || base.endsWith('.')) {
    return { ok: false, error: 'Enter a valid filename.' };
  }
  if (INVALID_FILENAME_CHARS_RE.test(base)) {
    return {
      ok: false,
      error: 'Filename cannot contain \\ / : * ? " < > | characters.',
    };
  }

  const fullName = `${base}${preservedExt}`;
  if (fullName.length > 200) {
    return {
      ok: false,
      error: 'Filename is too long (maximum 200 characters).',
    };
  }
  return { ok: true, fullName };
}

function formatDateTime(ts?: number): string {
  if (!ts) return 'Unavailable';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

export const ViewerSecondaryModals: React.FC<ViewerSecondaryModalsProps> = ({
  mode,
  item,
  dimensions,
  durationLabel,
  albums,
  onClose,
  onCopyToAlbum,
  onMoveToAlbum,
  onCreateAlbum,
  onRename,
  onMoveToVault,
  onRemoveFromGalleryX,
  onNotify,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const isVideo = item.category === 'videos';
  const mediaNoun = isVideo ? 'video' : 'image';

  // Album creation state
  const [newAlbumName, setNewAlbumName] = useState('');

  // Rename state
  const { base: initialBase, ext: preservedExt } = splitNameAndExtension(
    item.name
  );
  const [renameBase, setRenameBase] = useState(initialBase);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);

  // PDF conversion state
  const [pdfSize, setPdfSize] = useState<PdfPageSize>('a4');
  const [pdfOrientation, setPdfOrientation] =
    useState<PdfOrientation>('portrait');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Wallpaper state
  const [wallpaperTarget, setWallpaperTarget] = useState<
    'home' | 'lock' | 'both'
  >('both');

  // Delete choice state
  const [deleteDeviceRequested, setDeleteDeviceRequested] = useState(false);

  useEffect(() => {
    setNewAlbumName('');
    setRenameBase(splitNameAndExtension(item.name).base);
    setRenameError(null);
    setIsRenaming(false);
    setDeleteDeviceRequested(false);
    setIsGeneratingPdf(false);
  }, [mode, item.id, item.name]);

  if (!mode) return null;

  const handleAlbumCreateAndSelect = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newAlbumName.trim();
    if (!trimmed) return;
    onCreateAlbum(trimmed);
    if (mode === 'copy-album') {
      onCopyToAlbum(trimmed);
    } else if (mode === 'move-album') {
      onMoveToAlbum(trimmed);
    }
    setNewAlbumName('');
    onClose();
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRenaming) return;

    const validated = validateAndNormalizeFilename(renameBase, preservedExt);
    if (validated.ok === false) {
      setRenameError(validated.error);
      return;
    }

    setRenameError(null);
    setIsRenaming(true);
    try {
      const result = await onRename(validated.fullName);
      if (result && result.ok === false) {
        setRenameError(
          result.error || 'Could not rename image. Original file is unchanged.'
        );
        return;
      }
      onClose();
    } catch {
      setRenameError('Could not rename image. Original file is unchanged.');
    } finally {
      setIsRenaming(false);
    }
  };

  const handlePdfAction = async (action: 'save' | 'share') => {
    if (!item.previewUrl || isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    try {
      const pdfBlob = await generateImagePdfBlob(
        item.previewUrl,
        pdfSize,
        pdfOrientation
      );
      const { base } = splitNameAndExtension(item.name);
      const pdfFileName = `${base || 'galleryx-image'}.pdf`;

      if (action === 'share' && typeof navigator !== 'undefined' && navigator.share) {
        const pdfFile = new File([pdfBlob], pdfFileName, {
          type: 'application/pdf',
        });
        if (navigator.canShare?.({ files: [pdfFile] })) {
          await navigator.share({
            title: pdfFileName,
            files: [pdfFile],
          });
          onNotify('Shared PDF document');
          onClose();
          return;
        }
      }

      // Download fallback (and Save action)
      const blobUrl = URL.createObjectURL(pdfBlob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = pdfFileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      onNotify(`Saved ${pdfFileName}`);
      onClose();
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        onNotify('Could not generate PDF');
      }
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleWallpaperApply = async () => {
    const labelMap = {
      home: 'Home screen',
      lock: 'Lock screen',
      both: 'Home & Lock screens',
    };

    if (item.previewUrl && typeof navigator !== 'undefined' && navigator.share) {
      try {
        const response = await fetch(item.previewUrl);
        const blob = await response.blob();
        const file = new File([blob], item.name, {
          type: item.mimeType || 'image/jpeg',
        });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: `Set as ${labelMap[wallpaperTarget]} wallpaper`,
            files: [file],
          });
          onNotify(`Opened system flow for ${labelMap[wallpaperTarget]}`);
          onClose();
          return;
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    onNotify(
      `Wallpaper preview prepared for ${labelMap[wallpaperTarget]}`
    );
    onClose();
  };

  const resolvedWidth = dimensions?.width || item.width;
  const resolvedHeight = dimensions?.height || item.height;
  const dimensionText =
    resolvedWidth && resolvedHeight
      ? `${resolvedWidth} × ${resolvedHeight} px`
      : 'Calculating...';

  if (mode === 'rename' && !isVideo) {
    return (
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center p-5"
        role="dialog"
        aria-modal="true"
        aria-label="Rename image"
      >
        {/* Slightly dimmed backdrop keeping the selected image visible behind */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.05 : 0.16 }}
          onClick={() => {
            if (!isRenaming) onClose();
          }}
          className="fixed inset-0 bg-black/72"
        />

        {/* Centered Compact Monochrome Rename Card */}
        <motion.form
          onSubmit={handleRenameSubmit}
          initial={
            prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }
          }
          animate={{ opacity: 1, scale: 1 }}
          exit={
            prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }
          }
          transition={{
            duration: prefersReducedMotion ? 0.06 : 0.18,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="relative z-10 w-full max-w-[330px] rounded-[22px] bg-[#0B0B0B] border border-[#555555] p-4"
        >
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-white mb-3">
            Rename
          </h2>

          {/* First row — Rename field */}
          <div className="flex items-center gap-2 rounded-xl border border-[#555555] bg-black px-3 py-2.5 focus-within:border-white transition-colors">
            <input
              type="text"
              autoFocus
              value={renameBase}
              onChange={(e) => {
                setRenameBase(e.target.value);
                if (renameError) setRenameError(null);
              }}
              placeholder="Enter filename"
              aria-label="Image filename"
              aria-invalid={Boolean(renameError)}
              disabled={isRenaming}
              className="flex-1 min-w-0 bg-transparent text-[14px] text-white placeholder-[#777777] focus:outline-none disabled:opacity-60"
            />
            {preservedExt && (
              <span className="px-2 py-0.5 rounded-md border border-[#555555]/80 bg-white/[0.04] text-[11.5px] text-[#A0A0A0] shrink-0 select-none">
                {preservedExt}
              </span>
            )}
          </div>

          {renameError && (
            <p
              role="alert"
              className="mt-2.5 rounded-xl border border-white/20 bg-white/[0.06] px-3 py-1.5 text-[11.5px] leading-snug text-white"
            >
              {renameError}
            </p>
          )}

          {/* Second row — Actions (Cancel & Save side by side) */}
          <div className="mt-3.5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isRenaming}
              onClick={onClose}
              className="min-h-[42px] rounded-full border border-[#555555] bg-black text-white text-[13px] font-medium hover:border-white/60 active:scale-[0.98] transition-all disabled:opacity-45"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isRenaming}
              className="min-h-[42px] rounded-full bg-white text-black text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#EAEAEA] active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {isRenaming ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving</span>
                </>
              ) : (
                <span>Save</span>
              )}
            </button>
          </div>
        </motion.form>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center"
      role="dialog"
      aria-modal="true"
    >
      {/* Dimmed backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: prefersReducedMotion ? 0.05 : 0.18 }}
        onClick={onClose}
        className="fixed inset-0 bg-black/75"
      />

      {/* Sheet / Dialog card */}
      <motion.div
        initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
        animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
        exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
        transition={{
          duration: prefersReducedMotion ? 0.08 : 0.26,
          ease: [0.22, 1, 0.36, 1],
        }}
        className="relative z-10 w-full max-h-[84%] overflow-y-auto no-scrollbar bg-black border-t border-x border-[#555555] rounded-t-[28px] px-4 pt-3 pb-6"
        style={{ paddingBottom: 'max(22px, env(safe-area-inset-bottom))' }}
      >
        <div
          className="w-10 h-1 rounded-full bg-white/30 mx-auto mb-3.5"
          aria-hidden="true"
        />

        {/* 1. COPY / MOVE TO ALBUM */}
        {(mode === 'copy-album' || mode === 'move-album') && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-[16px] font-semibold text-white">
                  {mode === 'copy-album' ? 'Copy to album' : 'Move to album'}
                </h2>
                <p className="text-[12px] text-[#A0A0A0] mt-0.5">
                  {mode === 'copy-album'
                    ? 'Select an album — original stays in gallery'
                    : `Choose destination album for this ${mediaNoun}`}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close album selector"
                className="w-8 h-8 rounded-full border border-[#555555] flex items-center justify-center text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" strokeWidth={1.9} />
              </button>
            </div>

            <form
              onSubmit={handleAlbumCreateAndSelect}
              className="flex items-center gap-2 mb-3.5"
            >
              <input
                type="text"
                value={newAlbumName}
                onChange={(e) => setNewAlbumName(e.target.value)}
                placeholder="Create new album..."
                className="flex-1 h-[42px] px-3.5 rounded-full border border-[#555555] bg-black text-[13px] text-white placeholder-[#A0A0A0] focus:outline-none focus:border-white"
              />
              <button
                type="submit"
                disabled={!newAlbumName.trim()}
                className="h-[42px] px-4 rounded-full bg-white text-black text-[12.5px] font-semibold inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
                <span>Create</span>
              </button>
            </form>

            <div className="space-y-2 max-h-[240px] overflow-y-auto no-scrollbar">
              {albums.map((album) => {
                const isCurrent = item.albumName === album;
                return (
                  <button
                    key={album}
                    type="button"
                    onClick={() => {
                      if (mode === 'copy-album') {
                        onCopyToAlbum(album);
                      } else {
                        onMoveToAlbum(album);
                      }
                      onClose();
                    }}
                    className="w-full min-h-[48px] px-3.5 py-2 rounded-2xl border border-[#555555]/70 bg-black hover:border-white active:bg-white active:text-black group flex items-center justify-between text-left transition-colors"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <FolderPlus
                        className="w-4 h-4 text-white group-active:text-black shrink-0"
                        strokeWidth={1.75}
                      />
                      <span className="text-[13.5px] font-medium text-white group-active:text-black truncate">
                        {album}
                      </span>
                    </span>
                    {isCurrent && (
                      <span className="text-[11px] text-[#A0A0A0] group-active:text-black/70 inline-flex items-center gap-1 shrink-0">
                        <Check className="w-3.5 h-3.5" strokeWidth={2} />
                        Current
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 2. RENAME */}
        {mode === 'rename' && (
          <form onSubmit={handleRenameSubmit}>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-[16px] font-semibold text-white">
                  Rename {mediaNoun}
                </h2>
                <p className="text-[12px] text-[#A0A0A0] mt-0.5">
                  Original extension {preservedExt || 'preserved'} is locked
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close rename"
                className="w-8 h-8 rounded-full border border-[#555555] flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" strokeWidth={1.9} />
              </button>
            </div>

            <div className="flex items-center gap-2 rounded-2xl border border-[#555555] bg-black px-3.5 py-2.5 focus-within:border-white">
              <input
                type="text"
                autoFocus
                value={renameBase}
                onChange={(e) => setRenameBase(e.target.value)}
                aria-label="File name"
                className="flex-1 min-w-0 bg-transparent text-[14px] text-white focus:outline-none"
              />
              {preservedExt && (
                <span className="px-2 py-0.5 rounded-md border border-[#555555] text-[12px] text-[#A0A0A0] shrink-0">
                  {preservedExt}
                </span>
              )}
            </div>

            <div className="mt-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] rounded-full border border-[#555555] bg-black text-white text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!renameBase.trim()}
                className="flex-1 min-h-[44px] rounded-full bg-white text-black text-[13px] font-semibold disabled:opacity-40"
              >
                Save name
              </button>
            </div>
          </form>
        )}

        {/* 3. SEE DETAILS */}
        {mode === 'details' && (
          <div>
            <div className="flex items-center justify-between mb-3.5">
              <h2 className="text-[16px] font-semibold text-white">Details</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close details"
                className="w-8 h-8 rounded-full border border-[#555555] flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" strokeWidth={1.9} />
              </button>
            </div>

            <div className="rounded-2xl border border-[#555555]/70 divide-y divide-white/10">
              {[
                { label: 'Filename', value: item.name },
                {
                  label: 'Format',
                  value:
                    item.extension?.toUpperCase() ||
                    item.mimeType ||
                    (isVideo ? 'Video' : 'Image'),
                },
                { label: 'File size', value: item.sizeLabel },
                {
                  label: isVideo ? 'Resolution' : 'Dimensions',
                  value: dimensionText,
                },
                ...(isVideo && durationLabel
                  ? [{ label: 'Duration', value: durationLabel }]
                  : []),
                {
                  label: 'Capture date',
                  value: formatDateTime(item.capturedAt ?? item.lastModified),
                },
                { label: 'Import date', value: formatDateTime(item.importedAt) },
                { label: 'Album', value: item.albumName || 'Recents' },
                {
                  label: 'Favourite',
                  value: item.isFavourite ? 'Yes' : 'No',
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-4"
                >
                  <span className="text-[12px] text-[#A0A0A0] shrink-0">
                    {row.label}
                  </span>
                  <span className="text-[12.5px] font-medium text-white text-right truncate">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. CONVERT TO PDF */}
        {mode === 'pdf' && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-[16px] font-semibold text-white">
                  Convert to PDF
                </h2>
                <p className="text-[12px] text-[#A0A0A0] mt-0.5">
                  Configure page layout and preview before saving
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close PDF converter"
                className="w-8 h-8 rounded-full border border-[#555555] flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" strokeWidth={1.9} />
              </button>
            </div>

            {/* Live PDF Sheet Preview */}
            <div className="my-3 h-[148px] rounded-2xl border border-[#555555]/60 bg-[#0A0A0A] flex items-center justify-center p-3">
              <div
                className={`bg-white p-1.5 shadow-lg flex items-center justify-center transition-all ${
                  pdfOrientation === 'landscape'
                    ? 'w-[144px] h-[102px]'
                    : 'w-[92px] h-[126px]'
                }`}
              >
                {item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <FileText className="w-6 h-6 text-black" />
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <span className="block text-[11.5px] text-[#A0A0A0] mb-1.5">
                  Page size
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'a4', label: 'A4' },
                      { id: 'letter', label: 'Letter' },
                      { id: 'fit', label: 'Fit Image' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPdfSize(opt.id)}
                      className={`py-2 rounded-full border text-[12px] font-medium transition-colors ${
                        pdfSize === opt.id
                          ? 'bg-white text-black border-white font-semibold'
                          : 'bg-black text-white border-[#555555]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-[11.5px] text-[#A0A0A0] mb-1.5">
                  Orientation
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'portrait', label: 'Portrait' },
                      { id: 'landscape', label: 'Landscape' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPdfOrientation(opt.id)}
                      className={`py-2 rounded-full border text-[12px] font-medium transition-colors ${
                        pdfOrientation === opt.id
                          ? 'bg-white text-black border-white font-semibold'
                          : 'bg-black text-white border-[#555555]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2.5">
              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={() => handlePdfAction('share')}
                className="flex-1 min-h-[44px] rounded-full border border-[#555555] bg-black text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Share2 className="w-4 h-4" strokeWidth={1.85} />
                <span>Share PDF</span>
              </button>
              <button
                type="button"
                disabled={isGeneratingPdf}
                onClick={() => handlePdfAction('save')}
                className="flex-1 min-h-[44px] rounded-full bg-white text-black text-[13px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isGeneratingPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" strokeWidth={2} />
                )}
                <span>Save PDF</span>
              </button>
            </div>
          </div>
        )}

        {/* 5. SET AS WALLPAPER */}
        {mode === 'wallpaper' && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <Smartphone
                  className="w-5 h-5 text-white shrink-0"
                  strokeWidth={1.75}
                />
                <div>
                  <h2 className="text-[16px] font-semibold text-white">
                    Set as wallpaper
                  </h2>
                  <p className="text-[12px] text-[#A0A0A0]">
                    Choose where to apply this image
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close wallpaper options"
                className="w-8 h-8 rounded-full border border-[#555555] flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" strokeWidth={1.9} />
              </button>
            </div>

            <div className="space-y-2 mt-3">
              {(
                [
                  { id: 'home', label: 'Home screen' },
                  { id: 'lock', label: 'Lock screen' },
                  { id: 'both', label: 'Home and lock screens' },
                ] as const
              ).map((target) => (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => setWallpaperTarget(target.id)}
                  className={`w-full min-h-[46px] px-3.5 rounded-2xl border flex items-center justify-between text-[13.5px] font-medium transition-colors ${
                    wallpaperTarget === target.id
                      ? 'bg-white text-black border-white'
                      : 'bg-black text-white border-[#555555]'
                  }`}
                >
                  <span>{target.label}</span>
                  {wallpaperTarget === target.id && (
                    <Check className="w-4 h-4" strokeWidth={2.2} />
                  )}
                </button>
              ))}
            </div>

            <div className="mt-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] rounded-full border border-[#555555] bg-black text-white text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleWallpaperApply}
                className="flex-1 min-h-[44px] rounded-full bg-white text-black text-[13px] font-semibold"
              >
                Continue
              </button>
            </div>
          </div>
        )}

        {/* 6. MOVE TO SECURE VAULT */}
        {mode === 'vault' && (
          <div>
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full border border-[#555555] flex items-center justify-center text-white shrink-0">
                <Shield className="w-5 h-5" strokeWidth={1.75} />
              </span>
              <div className="flex-1">
                <h2 className="text-[16px] font-semibold text-white">
                  Move to Secure Vault
                </h2>
                <p className="mt-1.5 text-[13px] leading-[1.45] text-[#A0A0A0]">
                  Import <span className="text-white">{item.name}</span> into
                  your encrypted Secure Vault and remove it from the Home
                  gallery. Your original device file will not be silently
                  deleted.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] rounded-full border border-[#555555] bg-black text-white text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onMoveToVault();
                  onClose();
                }}
                className="flex-1 min-h-[44px] rounded-full bg-white text-black text-[13px] font-semibold"
              >
                Move to Vault
              </button>
            </div>
          </div>
        )}

        {/* 7. DELETE CONFIRMATION */}
        {mode === 'delete' && (
          <div>
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full border border-[#555555] flex items-center justify-center text-white shrink-0">
                <Trash2 className="w-5 h-5" strokeWidth={1.75} />
              </span>
              <div className="flex-1">
                <h2 className="text-[16px] font-semibold text-white">
                  Delete {mediaNoun}
                </h2>
                <p className="mt-1.5 text-[12.5px] leading-[1.45] text-[#A0A0A0]">
                  Choose how to handle{' '}
                  <span className="text-white">{item.name}</span>. GalleryX
                  never silently deletes original device files.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  onRemoveFromGalleryX();
                  onClose();
                }}
                className="w-full px-3.5 py-3 rounded-2xl border border-white bg-white text-black text-left active:scale-[0.99] transition-transform"
              >
                <span className="block text-[13.5px] font-semibold">
                  Remove from GalleryX
                </span>
                <span className="block text-[11.5px] text-black/65 mt-0.5">
                  Removes from app view only · Original device file stays safe ·
                  Undo available
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDeleteDeviceRequested((prev) => !prev)}
                className="w-full px-3.5 py-3 rounded-2xl border border-[#555555] bg-black text-white text-left hover:border-white/60 transition-colors"
              >
                <span className="block text-[13.5px] font-medium">
                  Delete original device file
                </span>
                <span className="block text-[11.5px] text-[#A0A0A0] mt-0.5">
                  {deleteDeviceRequested
                    ? 'System device storage requires deleting original files directly in your device Files/Photos app.'
                    : 'Requires explicit OS storage permission'}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-3.5 w-full min-h-[44px] rounded-full border border-[#555555] bg-black text-[#A0A0A0] hover:text-white text-[13px] font-medium"
            >
              Cancel
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
};
