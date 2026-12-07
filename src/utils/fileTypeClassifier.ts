export type ClassifiedFileFormat =
  | 'pdf'
  | 'word'
  | 'spreadsheet'
  | 'presentation'
  | 'text'
  | 'richtext'
  | 'code'
  | 'markdown'
  | 'archive'
  | 'audio'
  | 'video'
  | 'image'
  | 'generic';

export type FileIconKind =
  | 'pdf'
  | 'word'
  | 'excel'
  | 'csv'
  | 'powerpoint'
  | 'text'
  | 'richtext'
  | 'json'
  | 'xml'
  | 'markdown'
  | 'archive'
  | 'audio'
  | 'video'
  | 'image'
  | 'generic';

export interface FileTypeInfo {
  format: ClassifiedFileFormat;
  iconKind: FileIconKind;
  extension: string;
  label: string;
  mimeType: string;
  badgeText: string;
}

const PDF_EXTS = new Set(['pdf']);
const WORD_EXTS = new Set(['doc', 'docx', 'dot', 'dotx']);
const EXCEL_EXTS = new Set(['xls', 'xlsx', 'xlsm']);
const CSV_EXTS = new Set(['csv']);
const SPREADSHEET_EXTS = new Set(['xls', 'xlsx', 'xlsm', 'csv']);
const PRESENTATION_EXTS = new Set(['ppt', 'pptx', 'pps', 'ppsx']);
const TEXT_EXTS = new Set(['txt']);
const RICHTEXT_EXTS = new Set(['rtf']);
const CODE_EXTS = new Set(['json', 'xml']);
const MARKDOWN_EXTS = new Set(['md']);
const ARCHIVE_EXTS = new Set(['zip', 'rar', '7z', 'tar', 'gz']);
const AUDIO_EXTS = new Set([
  'mp3',
  'wav',
  'm4a',
  'aac',
  'ogg',
  'flac',
  'wma',
  'opus',
]);
const VIDEO_EXTS = new Set([
  'mp4',
  'mov',
  'm4v',
  'webm',
  'mkv',
  'avi',
  '3gp',
  '3g2',
  'wmv',
  'flv',
  'mpeg',
  'mpg',
  'ogv',
]);
const IMAGE_EXTS = new Set([
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'heic',
  'heif',
  'bmp',
  'svg',
  'avif',
  'ico',
  'tif',
  'tiff',
]);

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  dot: 'application/msword',
  dotx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  csv: 'text/csv',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  pps: 'application/vnd.ms-powerpoint',
  ppsx: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
  txt: 'text/plain',
  rtf: 'application/rtf',
  json: 'application/json',
  xml: 'application/xml',
  md: 'text/markdown',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
  tar: 'application/x-tar',
  gz: 'application/gzip',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

export function normalizeExtension(
  fileNameOrExt: string | undefined | null
): string {
  if (!fileNameOrExt) return '';
  const trimmed = fileNameOrExt.trim();
  if (!trimmed) return '';
  if (!trimmed.includes('.')) {
    return trimmed.toLowerCase();
  }
  const match = trimmed.toLowerCase().match(/\.([a-z0-9]{1,12})$/);
  return match ? match[1] : '';
}

export function deriveMimeType(
  fileName: string,
  explicitMime?: string,
  explicitExtension?: string
): string {
  const cleanExplicit = (explicitMime || '').trim();
  if (cleanExplicit && cleanExplicit !== 'application/octet-stream') {
    return cleanExplicit;
  }
  const ext =
    normalizeExtension(explicitExtension) || normalizeExtension(fileName);
  return MIME_BY_EXTENSION[ext] || cleanExplicit || 'application/octet-stream';
}

export function classifyFileType(
  fileNameOrExt: string,
  mimeType?: string,
  explicitExtension?: string
): FileTypeInfo {
  const ext =
    normalizeExtension(explicitExtension) || normalizeExtension(fileNameOrExt);
  const mime = (mimeType || '').toLowerCase();
  const resolvedMime = deriveMimeType(fileNameOrExt, mimeType, ext);
  const badgeText = ext ? ext.toUpperCase() : 'FILE';

  if (PDF_EXTS.has(ext) || mime === 'application/pdf') {
    return {
      format: 'pdf',
      iconKind: 'pdf',
      extension: ext || 'pdf',
      label: 'PDF Document',
      mimeType: resolvedMime,
      badgeText: 'PDF',
    };
  }

  if (
    WORD_EXTS.has(ext) ||
    mime.includes('msword') ||
    mime.includes('wordprocessingml')
  ) {
    return {
      format: 'word',
      iconKind: 'word',
      extension: ext || 'docx',
      label: 'Word Document',
      mimeType: resolvedMime,
      badgeText: badgeText || 'DOC',
    };
  }

  if (
    SPREADSHEET_EXTS.has(ext) ||
    mime.includes('spreadsheetml') ||
    mime.includes('ms-excel') ||
    mime === 'text/csv'
  ) {
    const isCsv =
      CSV_EXTS.has(ext) || (!EXCEL_EXTS.has(ext) && mime === 'text/csv');
    return {
      format: 'spreadsheet',
      iconKind: isCsv ? 'csv' : 'excel',
      extension: ext || (isCsv ? 'csv' : 'xlsx'),
      label: isCsv ? 'CSV Spreadsheet' : 'Excel Spreadsheet',
      mimeType: resolvedMime,
      badgeText: badgeText || (isCsv ? 'CSV' : 'XLS'),
    };
  }

  if (
    PRESENTATION_EXTS.has(ext) ||
    mime.includes('presentationml') ||
    mime.includes('ms-powerpoint')
  ) {
    return {
      format: 'presentation',
      iconKind: 'powerpoint',
      extension: ext || 'pptx',
      label: 'PowerPoint Presentation',
      mimeType: resolvedMime,
      badgeText: badgeText || 'PPT',
    };
  }

  if (RICHTEXT_EXTS.has(ext) || mime === 'application/rtf' || mime === 'text/rtf') {
    return {
      format: 'richtext',
      iconKind: 'richtext',
      extension: ext || 'rtf',
      label: 'Rich Text',
      mimeType: resolvedMime,
      badgeText: 'RTF',
    };
  }

  if (CODE_EXTS.has(ext) || mime === 'application/json' || mime.includes('xml')) {
    const isXml = ext === 'xml' || (ext !== 'json' && mime.includes('xml'));
    return {
      format: 'code',
      iconKind: isXml ? 'xml' : 'json',
      extension: ext || (isXml ? 'xml' : 'json'),
      label: isXml ? 'XML Data' : 'JSON Data',
      mimeType: resolvedMime,
      badgeText: badgeText || (isXml ? 'XML' : 'JSON'),
    };
  }

  if (MARKDOWN_EXTS.has(ext) || mime === 'text/markdown') {
    return {
      format: 'markdown',
      iconKind: 'markdown',
      extension: ext || 'md',
      label: 'Markdown Document',
      mimeType: resolvedMime,
      badgeText: 'MD',
    };
  }

  if (TEXT_EXTS.has(ext) || mime === 'text/plain') {
    return {
      format: 'text',
      iconKind: 'text',
      extension: ext || 'txt',
      label: 'Text Document',
      mimeType: resolvedMime,
      badgeText: 'TXT',
    };
  }

  if (
    ARCHIVE_EXTS.has(ext) ||
    mime.includes('zip') ||
    mime.includes('compressed') ||
    mime.includes('tar') ||
    mime.includes('gzip')
  ) {
    return {
      format: 'archive',
      iconKind: 'archive',
      extension: ext || 'zip',
      label: 'Archive',
      mimeType: resolvedMime,
      badgeText: badgeText || 'ZIP',
    };
  }

  if (AUDIO_EXTS.has(ext) || mime.startsWith('audio/')) {
    return {
      format: 'audio',
      iconKind: 'audio',
      extension: ext,
      label: 'Audio File',
      mimeType: resolvedMime,
      badgeText: badgeText || 'AUDIO',
    };
  }

  if (VIDEO_EXTS.has(ext) || mime.startsWith('video/')) {
    return {
      format: 'video',
      iconKind: 'video',
      extension: ext,
      label: 'Video File',
      mimeType: resolvedMime,
      badgeText: badgeText || 'VIDEO',
    };
  }

  if (IMAGE_EXTS.has(ext) || mime.startsWith('image/')) {
    return {
      format: 'image',
      iconKind: 'image',
      extension: ext,
      label: 'Image File',
      mimeType: resolvedMime,
      badgeText: badgeText || 'IMG',
    };
  }

  return {
    format: 'generic',
    iconKind: 'generic',
    extension: ext,
    label: 'Document',
    mimeType: resolvedMime,
    badgeText,
  };
}
