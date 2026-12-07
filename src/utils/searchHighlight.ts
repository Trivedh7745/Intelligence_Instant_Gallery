import { classifyFileType, type FileTypeInfo } from './fileTypeClassifier';
import { formatImportDateHeading } from './importClassifier';
import type { ImportedMediaItem } from '../types/navigation';

export interface HighlightSegment {
  text: string;
  matched: boolean;
}

export interface SearchResultEntry {
  item: ImportedMediaItem;
  fileInfo: FileTypeInfo;
  importedDateLabel: string;
  capturedDateLabel?: string;
  score: number;
  matchedName: boolean;
  matchedMetadata: boolean;
  showMimeHint: boolean;
}

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'for',
  'from',
  'in',
  'my',
  'of',
  'on',
  'or',
  'the',
  'to',
  'with',
]);

const GENERIC_CATEGORY_WORDS = new Set([
  'doc',
  'docs',
  'document',
  'documents',
  'file',
  'files',
  'image',
  'images',
  'photo',
  'photos',
  'pic',
  'pics',
  'picture',
  'pictures',
  'video',
  'videos',
]);

export function extractSearchTerms(query: string): string[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const rawTokens = trimmed
    .split(/[\s,;|/]+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0);

  const uniqueLower = new Map<string, string>();
  for (const token of rawTokens) {
    const key = token.toLowerCase();
    if (!uniqueLower.has(key)) {
      uniqueLower.set(key, token);
    }
  }

  const allTokens = Array.from(uniqueLower.values());
  const nonStopTokens = allTokens.filter(
    (t) => !STOP_WORDS.has(t.toLowerCase())
  );

  const active = nonStopTokens.length > 0 ? nonStopTokens : allTokens;
  // Sort longest first so HighlightText prioritizes longest matches
  return active.sort((a, b) => b.length - a.length);
}

export function getHighlightSegments(
  text: string,
  terms: string[]
): HighlightSegment[] {
  if (!text) return [];
  const validTerms = terms
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0);

  if (validTerms.length === 0) {
    return [{ text, matched: false }];
  }

  const lowerText = text.toLowerCase();
  const ranges: Array<{ start: number; end: number }> = [];

  for (const term of validTerms) {
    let searchFrom = 0;
    while (searchFrom < lowerText.length) {
      const idx = lowerText.indexOf(term, searchFrom);
      if (idx === -1) break;
      ranges.push({ start: idx, end: idx + term.length });
      searchFrom = idx + Math.max(1, term.length);
    }
  }

  if (ranges.length === 0) {
    return [{ text, matched: false }];
  }

  ranges.sort((a, b) => a.start - b.start || b.end - a.end);

  const merged: Array<{ start: number; end: number }> = [];
  for (const range of ranges) {
    const prev = merged[merged.length - 1];
    if (!prev || range.start > prev.end) {
      merged.push({ ...range });
    } else {
      prev.end = Math.max(prev.end, range.end);
    }
  }

  const segments: HighlightSegment[] = [];
  let cursor = 0;

  for (const range of merged) {
    if (range.start > cursor) {
      segments.push({
        text: text.slice(cursor, range.start),
        matched: false,
      });
    }
    segments.push({
      text: text.slice(range.start, range.end),
      matched: true,
    });
    cursor = range.end;
  }

  if (cursor < text.length) {
    segments.push({
      text: text.slice(cursor),
      matched: false,
    });
  }

  return segments;
}

export function searchImportedItems(
  items: ImportedMediaItem[],
  query: string
): SearchResultEntry[] {
  const normalizedQuery = query.trim().toLowerCase();
  const terms = extractSearchTerms(query);
  if (!normalizedQuery || terms.length === 0 || items.length === 0) {
    return [];
  }

  const meaningfulTerms = terms.map((t) => t.toLowerCase());
  const specificTerms = meaningfulTerms.filter(
    (t) => !GENERIC_CATEGORY_WORDS.has(t)
  );
  const fallbackTerms =
    specificTerms.length > 0 ? specificTerms : meaningfulTerms;

  interface Candidate extends SearchResultEntry {
    allMatched: boolean;
    specificMatchedCount: number;
  }

  const candidates: Candidate[] = [];

  for (const item of items) {
    const fileInfo = classifyFileType(item.name, item.mimeType, item.extension);
    const importedDateLabel = formatImportDateHeading(item.importedAt);
    const capturedDateLabel = item.capturedAt
      ? formatImportDateHeading(item.capturedAt)
      : undefined;

    const categoryKeywords =
      item.category === 'documents'
        ? 'document documents file files'
        : item.category === 'images'
          ? 'image images photo photos picture pictures'
          : 'video videos clip clips';

    const searchableMetadata = [
      fileInfo.badgeText,
      fileInfo.label,
      item.extension,
      item.albumName,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const mimeLower = (fileInfo.mimeType || item.mimeType || '').toLowerCase();
    const allMetadataLower = `${searchableMetadata} ${mimeLower} ${categoryKeywords}`;
    const nameLower = item.name.toLowerCase();

    let matchedName = false;
    let matchedMetadata = false;
    let matchedCount = 0;
    let specificMatchedCount = 0;

    for (const term of meaningfulTerms) {
      const inName = nameLower.includes(term);
      const inMeta = allMetadataLower.includes(term);
      if (inName) matchedName = true;
      if (inMeta) matchedMetadata = true;
      if (inName || inMeta) {
        matchedCount += 1;
        if (fallbackTerms.includes(term)) {
          specificMatchedCount += 1;
        }
      }
    }

    const fullPhraseInName = nameLower.includes(normalizedQuery);
    const fullPhraseInMeta = allMetadataLower.includes(normalizedQuery);
    const allMatched = matchedCount === meaningfulTerms.length;

    if (matchedCount === 0 && !fullPhraseInName && !fullPhraseInMeta) {
      continue;
    }

    const showMimeHint =
      meaningfulTerms.some(
        (term) => mimeLower.includes(term) && !searchableMetadata.includes(term)
      ) ||
      (fullPhraseInMeta && !searchableMetadata.includes(normalizedQuery));

    let score = matchedCount * 20;
    if (fullPhraseInName) score += 100;
    if (fullPhraseInMeta) score += 45;
    if (matchedName) score += 40;
    if (matchedMetadata) score += 15;
    if (allMatched) score += 60;
    if (item.category === 'documents') score += 5;

    candidates.push({
      item,
      fileInfo,
      importedDateLabel,
      capturedDateLabel,
      score,
      matchedName,
      matchedMetadata,
      showMimeHint,
      allMatched,
      specificMatchedCount,
    });
  }

  if (candidates.length === 0) return [];

  const fullMatches = candidates.filter((c) => c.allMatched);
  const pool =
    fullMatches.length > 0
      ? fullMatches
      : candidates.filter((c) => c.specificMatchedCount > 0);

  return pool.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.item.importedAt - a.item.importedAt;
  });
}
