import React from 'react';
import { classifyFileType, type FileIconKind } from '../../utils/fileTypeClassifier';
import pdfIconUrl from '../../assets/icons/pdf.svg?url';
import wordIconUrl from '../../assets/icons/word.svg?url';
import excelIconUrl from '../../assets/icons/excel.svg?url';
import csvIconUrl from '../../assets/icons/csv.svg?url';
import powerpointIconUrl from '../../assets/icons/powerpoint.svg?url';
import textIconUrl from '../../assets/icons/text.svg?url';
import richtextIconUrl from '../../assets/icons/richtext.svg?url';
import jsonIconUrl from '../../assets/icons/json.svg?url';
import xmlIconUrl from '../../assets/icons/xml.svg?url';
import markdownIconUrl from '../../assets/icons/markdown.svg?url';
import archiveIconUrl from '../../assets/icons/archive.svg?url';
import audioIconUrl from '../../assets/icons/audio.svg?url';
import videoIconUrl from '../../assets/icons/video.svg?url';
import imageIconUrl from '../../assets/icons/image.svg?url';
import genericIconUrl from '../../assets/icons/generic.svg?url';

const ICON_SRC_BY_KIND: Record<FileIconKind, string> = {
  pdf: pdfIconUrl,
  word: wordIconUrl,
  excel: excelIconUrl,
  csv: csvIconUrl,
  powerpoint: powerpointIconUrl,
  text: textIconUrl,
  richtext: richtextIconUrl,
  json: jsonIconUrl,
  xml: xmlIconUrl,
  markdown: markdownIconUrl,
  archive: archiveIconUrl,
  audio: audioIconUrl,
  video: videoIconUrl,
  image: imageIconUrl,
  generic: genericIconUrl,
};

interface FileIconProps {
  fileName: string;
  mimeType?: string;
  extension?: string;
  className?: string;
}

export const FileIcon: React.FC<FileIconProps> = ({
  fileName,
  mimeType,
  extension,
  className = 'w-9 h-9 rounded-xl border border-white/15 bg-white/[0.03] flex items-center justify-center shrink-0 relative',
}) => {
  const info = classifyFileType(fileName, mimeType, extension);
  const iconSrc = ICON_SRC_BY_KIND[info.iconKind] ?? genericIconUrl;

  return (
    <span className={className} aria-label={info.label}>
      <img
        src={iconSrc}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="w-[22px] h-[22px] object-contain pointer-events-none select-none"
      />
    </span>
  );
};
