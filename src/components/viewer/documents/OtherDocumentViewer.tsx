import React, { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { Loader2, Share2, FileArchive } from 'lucide-react';
import { FileIcon } from '../../common/FileIcon';
import {
  classifyFileType,
  type FileTypeInfo,
} from '../../../utils/fileTypeClassifier';
import { formatImportDateHeading } from '../../../utils/importClassifier';
import { DocumentZoomPanStage } from './DocumentZoomPanStage';
import type { ImportedMediaItem } from '../../../types/navigation';

interface OtherDocumentViewerProps {
  item: ImportedMediaItem;
  blob: Blob | null;
  fileInfo: FileTypeInfo;
  onShare: () => void;
}

function stripRtfToText(rtfSource: string): string {
  return rtfSource
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\tab/g, '\t')
    .replace(/\{\*?\\[^{}]+\}/g, '')
    .replace(/\\'[0-9a-fA-F]{2}/g, '')
    .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const OtherDocumentViewer: React.FC<OtherDocumentViewerProps> = ({
  item,
  blob,
  fileInfo,
  onShare,
}) => {
  const [textBody, setTextBody] = useState<string | null>(null);
  const [archiveEntries, setArchiveEntries] = useState<string[] | null>(null);
  const [mediaObjectUrl, setMediaObjectUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    const loadContent = async () => {
      setIsLoading(true);
      setTextBody(null);
      setArchiveEntries(null);
      setMediaObjectUrl(null);

      if (!blob) {
        setIsLoading(false);
        return;
      }

      try {
        if (
          fileInfo.format === 'text' ||
          fileInfo.format === 'markdown' ||
          fileInfo.format === 'code' ||
          fileInfo.format === 'richtext'
        ) {
          const rawText = await blob.text();
          if (!active) return;

          if (fileInfo.format === 'richtext') {
            setTextBody(stripRtfToText(rawText) || rawText);
          } else if (fileInfo.extension === 'json') {
            try {
              const parsed = JSON.parse(rawText);
              setTextBody(JSON.stringify(parsed, null, 2));
            } catch {
              setTextBody(rawText);
            }
          } else {
            setTextBody(rawText);
          }
          setIsLoading(false);
          return;
        }

        if (
          fileInfo.format === 'audio' ||
          fileInfo.format === 'image' ||
          fileInfo.format === 'video'
        ) {
          createdUrl = URL.createObjectURL(blob);
          if (!active) {
            URL.revokeObjectURL(createdUrl);
            return;
          }
          setMediaObjectUrl(createdUrl);
          setIsLoading(false);
          return;
        }

        if (fileInfo.format === 'archive' && fileInfo.extension === 'zip') {
          const buf = await blob.arrayBuffer();
          const zip = await JSZip.loadAsync(buf);
          if (!active) return;
          const entries = Object.values(zip.files)
            .filter((f) => !f.dir)
            .map((f) => f.name)
            .slice(0, 200);
          setArchiveEntries(entries);
          setIsLoading(false);
          return;
        }
      } catch {
        // Fall through cleanly to file info view
      }

      if (active) {
        setIsLoading(false);
      }
    };

    void loadContent();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [blob, fileInfo.extension, fileInfo.format]);

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[#A0A0A0]">
        <Loader2 className="w-6 h-6 animate-spin text-white" strokeWidth={2} />
        <p className="text-[13px]">Loading file...</p>
      </div>
    );
  }

  if (textBody !== null) {
    return (
      <DocumentZoomPanStage
        layoutMode="fit-width"
        minScale={1}
        maxScale={4}
        doubleTapScale={2}
        resetKey={item.id}
      >
        <div
          className="px-4 py-4"
          style={{ paddingBottom: 'max(28px, env(safe-area-inset-bottom))' }}
        >
          <div className="mx-auto max-w-[680px] rounded-2xl border border-white/15 bg-[#0A0A0A] p-4">
            <pre
              className={`text-[13px] leading-[1.6] text-[#EAEAEA] whitespace-pre-wrap break-words ${
                fileInfo.format === 'code' ? 'font-mono text-[12px]' : 'font-sans'
              }`}
            >
              {textBody || '(Empty file)'}
            </pre>
          </div>
        </div>
      </DocumentZoomPanStage>
    );
  }

  if (mediaObjectUrl && fileInfo.format === 'audio') {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <FileIcon
          fileName={item.name}
          mimeType={item.mimeType}
          extension={item.extension}
          className="w-16 h-16 rounded-2xl border border-white/20 bg-[#0B0B0B] flex items-center justify-center text-white mb-4"
        />
        <p className="text-[15px] font-semibold text-white max-w-[28ch] truncate">
          {item.name}
        </p>
        <p className="mt-1 text-[12px] text-[#A0A0A0] tabular-nums">
          {fileInfo.badgeText} · {item.sizeLabel}
        </p>
        <audio
          src={mediaObjectUrl}
          controls
          className="mt-6 w-full max-w-[320px]"
        />
      </div>
    );
  }

  if (mediaObjectUrl && fileInfo.format === 'image') {
    return (
      <DocumentZoomPanStage
        layoutMode="fit-width"
        centerVertically={true}
        minScale={1}
        maxScale={4}
        doubleTapScale={2}
        resetKey={item.id}
      >
        <div className="p-4 flex items-center justify-center">
          <img
            src={mediaObjectUrl}
            alt={item.name}
            draggable={false}
            className="max-w-full max-h-[75dvh] object-contain"
          />
        </div>
      </DocumentZoomPanStage>
    );
  }

  if (mediaObjectUrl && fileInfo.format === 'video') {
    return (
      <div className="flex-1 min-h-0 flex items-center justify-center p-4">
        <video
          src={mediaObjectUrl}
          controls
          playsInline
          className="max-w-full max-h-full object-contain"
        />
      </div>
    );
  }

  if (archiveEntries !== null) {
    return (
      <DocumentZoomPanStage
        layoutMode="fit-width"
        minScale={1}
        maxScale={4}
        doubleTapScale={2}
        resetKey={item.id}
      >
        <div
          className="px-4 py-4"
          style={{ paddingBottom: 'max(28px, env(safe-area-inset-bottom))' }}
        >
          <div className="mx-auto max-w-[680px] rounded-2xl border border-white/15 bg-[#0A0A0A] divide-y divide-white/10">
            <div className="px-4 py-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-white">
                <FileArchive className="w-4 h-4 text-white" />
                <span>Archive contents</span>
              </span>
              <span className="text-[12px] text-[#A0A0A0] tabular-nums">
                {archiveEntries.length} files
              </span>
            </div>
            {archiveEntries.length === 0 ? (
              <p className="px-4 py-6 text-center text-[13px] text-[#A0A0A0]">
                Empty archive
              </p>
            ) : (
              archiveEntries.map((entry, idx) => (
                <div
                  key={idx}
                  className="px-4 py-2.5 text-[12.5px] text-[#E5E5E5] break-all"
                >
                  {entry}
                </div>
              ))
            )}
          </div>
        </div>
      </DocumentZoomPanStage>
    );
  }

  // Honest file-information screen for unsupported binary formats (never fake preview)
  const resolvedInfo = classifyFileType(
    item.name,
    item.mimeType,
    item.extension
  );

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
      <FileIcon
        fileName={item.name}
        mimeType={item.mimeType}
        extension={item.extension}
        className="w-16 h-16 rounded-2xl border border-white/20 bg-[#0B0B0B] flex items-center justify-center text-white mb-4"
      />

      <h2 className="text-[16px] font-semibold text-white max-w-[28ch] break-words">
        {item.name}
      </h2>

      <p className="mt-1.5 text-[12.5px] text-[#A0A0A0] max-w-[30ch]">
        Preview is not supported natively for {resolvedInfo.badgeText} files.
      </p>

      <div className="mt-5 w-full max-w-[310px] rounded-2xl border border-white/15 bg-[#0A0A0A] divide-y divide-white/10 text-left">
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
          <span className="text-[12px] text-[#A0A0A0]">Type</span>
          <span className="text-[12.5px] font-medium text-white">
            {resolvedInfo.label}
          </span>
        </div>
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
          <span className="text-[12px] text-[#A0A0A0]">Size</span>
          <span className="text-[12.5px] font-medium text-white tabular-nums">
            {item.sizeLabel}
          </span>
        </div>
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
          <span className="text-[12px] text-[#A0A0A0]">MIME</span>
          <span className="text-[12px] text-white truncate max-w-[175px]">
            {resolvedInfo.mimeType}
          </span>
        </div>
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
          <span className="text-[12px] text-[#A0A0A0]">Imported</span>
          <span className="text-[12.5px] text-white">
            {formatImportDateHeading(item.importedAt)}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={onShare}
        className="mt-6 h-11 px-6 rounded-full bg-white text-black text-[13px] font-semibold inline-flex items-center gap-2 hover:bg-[#EAEAEA] active:scale-[0.97] transition-all"
      >
        <Share2 className="w-4 h-4" strokeWidth={2} />
        <span>Open With / Share</span>
      </button>
    </div>
  );
};
