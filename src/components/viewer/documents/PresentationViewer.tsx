import React, { useCallback, useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  StickyNote,
} from 'lucide-react';
import { normalizeExtension } from '../../../utils/fileTypeClassifier';
import { DocumentZoomPanStage } from './DocumentZoomPanStage';

interface PresentationViewerProps {
  blob: Blob;
  fileName: string;
  extension?: string;
  onShareFallback: () => void;
}

interface ParsedSlide {
  index: number;
  title: string;
  paragraphs: string[];
  tables: string[][][];
  imageUrls: string[];
  notes: string;
}

function getElementsByLocalName(root: Document | Element, localName: string): Element[] {
  const all = root.getElementsByTagName('*');
  const matches: Element[] = [];
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === localName) {
      matches.push(all[i]);
    }
  }
  return matches;
}

function extractTextFromElement(el: Element): string {
  const tNodes = getElementsByLocalName(el, 't');
  return tNodes
    .map((n) => n.textContent || '')
    .join('')
    .trim();
}

export const PresentationViewer: React.FC<PresentationViewerProps> = ({
  blob,
  fileName,
  extension,
  onShareFallback,
}) => {
  const [slides, setSlides] = useState<ParsedSlide[]>([]);
  const [currentSlideIdx, setCurrentSlideIdx] = useState(0);
  const [showNotes, setShowNotes] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const createdUrlsRef = useRef<string[]>([]);

  const handleSwipeAtRest = useCallback(
    (direction: 'prev' | 'next') => {
      if (direction === 'next') {
        setCurrentSlideIdx((i) => Math.min(slides.length - 1, i + 1));
      } else {
        setCurrentSlideIdx((i) => Math.max(0, i - 1));
      }
    },
    [slides.length]
  );

  useEffect(() => {
    let active = true;
    const revocableUrls: string[] = [];

    const loadPresentation = async () => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const buffer = await blob.arrayBuffer();
        if (!active) return;

        const sig = new Uint8Array(buffer.slice(0, 4));
        const isZip = sig[0] === 0x50 && sig[1] === 0x4b;
        const ext = normalizeExtension(extension) || normalizeExtension(fileName);

        if (!isZip) {
          setErrorMsg(
            `Legacy binary ${ext ? ext.toUpperCase() : 'PPT'} files require an external presentation app.`
          );
          setIsLoading(false);
          return;
        }

        const zip = await JSZip.loadAsync(buffer);
        const parser = new DOMParser();

        // Determine ordered slide paths from ppt/presentation.xml + rels
        let slidePaths: string[] = [];
        const presXmlText = await zip.file('ppt/presentation.xml')?.async('text');
        const presRelsText = await zip
          .file('ppt/_rels/presentation.xml.rels')
          ?.async('text');

        if (presXmlText && presRelsText) {
          const presDoc = parser.parseFromString(presXmlText, 'application/xml');
          const relsDoc = parser.parseFromString(presRelsText, 'application/xml');
          const relMap = new Map<string, string>();
          getElementsByLocalName(relsDoc, 'Relationship').forEach((rel) => {
            const id = rel.getAttribute('Id');
            const target = rel.getAttribute('Target');
            if (id && target) {
              const normalized = target.startsWith('/')
                ? target.slice(1)
                : target.startsWith('ppt/')
                  ? target
                  : `ppt/${target.replace(/^\.\//, '')}`;
              relMap.set(id, normalized);
            }
          });

          getElementsByLocalName(presDoc, 'sldId').forEach((sldId) => {
            const rId =
              sldId.getAttribute('r:id') || sldId.getAttribute('id') || '';
            const mapped = relMap.get(rId);
            if (mapped) slidePaths.push(mapped);
          });
        }

        if (slidePaths.length === 0) {
          slidePaths = Object.keys(zip.files)
            .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
            .sort((a, b) => {
              const numA = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
              const numB = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
              return numA - numB;
            });
        }

        const parsedSlides: ParsedSlide[] = [];

        for (let i = 0; i < slidePaths.length; i++) {
          const slidePath = slidePaths[i];
          const slideXml = await zip.file(slidePath)?.async('text');
          if (!slideXml) continue;

          const slideDoc = parser.parseFromString(slideXml, 'application/xml');
          let title = '';
          const paragraphs: string[] = [];

          // Parse shapes for title vs body paragraphs
          const shapes = getElementsByLocalName(slideDoc, 'sp');
          shapes.forEach((sp) => {
            const ph = getElementsByLocalName(sp, 'ph')[0];
            const phType = ph?.getAttribute('type') || '';
            const pNodes = getElementsByLocalName(sp, 'p');
            const shapeLines = pNodes
              .map((p) => extractTextFromElement(p))
              .filter(Boolean);

            if (shapeLines.length === 0) return;

            if (
              !title &&
              (phType === 'title' || phType === 'ctrTitle' || phType === 'subTitle')
            ) {
              title = shapeLines.join(' ');
            } else {
              shapeLines.forEach((line) => paragraphs.push(line));
            }
          });

          // Parse tables if present
          const tables: string[][][] = [];
          getElementsByLocalName(slideDoc, 'tbl').forEach((tbl) => {
            const rows: string[][] = [];
            getElementsByLocalName(tbl, 'tr').forEach((tr) => {
              const cells: string[] = [];
              getElementsByLocalName(tr, 'tc').forEach((tc) => {
                cells.push(extractTextFromElement(tc));
              });
              if (cells.length > 0) rows.push(cells);
            });
            if (rows.length > 0) tables.push(rows);
          });

          // Resolve embedded images and speaker notes via slide rels
          const imageUrls: string[] = [];
          let notes = '';
          const slideFileName = slidePath.split('/').pop() || '';
          const relsPath = `ppt/slides/_rels/${slideFileName}.rels`;
          const slideRelsText = await zip.file(relsPath)?.async('text');

          if (slideRelsText) {
            const slideRelsDoc = parser.parseFromString(
              slideRelsText,
              'application/xml'
            );
            for (const rel of getElementsByLocalName(
              slideRelsDoc,
              'Relationship'
            )) {
              const relType = rel.getAttribute('Type') || '';
              const target = rel.getAttribute('Target') || '';
              if (!target) continue;

              const resolvedTarget = target.replace(/^(\.\.\/)+/, 'ppt/');

              if (relType.includes('/image')) {
                const mediaEntry =
                  zip.file(resolvedTarget) ||
                  zip.file(`ppt/media/${target.split('/').pop()}`);
                if (mediaEntry) {
                  const mediaBlob = await mediaEntry.async('blob');
                  const objUrl = URL.createObjectURL(mediaBlob);
                  revocableUrls.push(objUrl);
                  imageUrls.push(objUrl);
                }
              } else if (relType.includes('/notesSlide')) {
                const notesEntry = zip.file(resolvedTarget);
                if (notesEntry) {
                  const notesXml = await notesEntry.async('text');
                  const notesDoc = parser.parseFromString(
                    notesXml,
                    'application/xml'
                  );
                  const noteLines = getElementsByLocalName(notesDoc, 'p')
                    .map((p) => extractTextFromElement(p))
                    .filter((line) => line && !/^\d+$/.test(line));
                  notes = noteLines.join('\n');
                }
              }
            }
          }

          if (!title && paragraphs.length > 0) {
            title = paragraphs.shift() || '';
          }

          parsedSlides.push({
            index: i + 1,
            title: title || `Slide ${i + 1}`,
            paragraphs,
            tables,
            imageUrls,
            notes,
          });
        }

        if (!active) {
          revocableUrls.forEach((u) => URL.revokeObjectURL(u));
          return;
        }

        createdUrlsRef.current = revocableUrls;
        if (parsedSlides.length === 0) {
          setErrorMsg('No readable slides found in this presentation.');
        } else {
          setSlides(parsedSlides);
          setCurrentSlideIdx(0);
        }
        setIsLoading(false);
      } catch {
        if (active) {
          setErrorMsg(
            `Unable to render "${fileName}". Try opening it via Share.`
          );
          setIsLoading(false);
        }
      }
    };

    void loadPresentation();

    return () => {
      active = false;
      createdUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      createdUrlsRef.current = [];
    };
  }, [blob, extension, fileName]);

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[#A0A0A0]">
        <Loader2 className="w-6 h-6 animate-spin text-white" strokeWidth={2} />
        <p className="text-[13px]">Loading slides...</p>
      </div>
    );
  }

  if (errorMsg || slides.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div className="w-12 h-12 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white mb-3">
          <AlertCircle className="w-5 h-5" strokeWidth={1.8} />
        </div>
        <p className="text-[14px] font-semibold text-white">
          Presentation preview unavailable
        </p>
        <p className="mt-1.5 text-[12.5px] text-[#A0A0A0] max-w-[30ch]">
          {errorMsg}
        </p>
        <button
          type="button"
          onClick={onShareFallback}
          className="mt-5 h-10 px-5 rounded-full bg-white text-black text-[12.5px] font-semibold"
        >
          Open With / Share
        </button>
      </div>
    );
  }

  const activeSlide = slides[currentSlideIdx] || slides[0];

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-black">
      {/* Slide Stage (supports zoom, 2D pan, and left/right swipe at 1x) */}
      <DocumentZoomPanStage
        layoutMode="fit-width"
        centerVertically={true}
        minScale={1}
        maxScale={4}
        doubleTapScale={2}
        resetKey={`${fileName}-${currentSlideIdx}`}
        onHorizontalSwipeAtRest={handleSwipeAtRest}
      >
        <div className="px-4 py-4">
          <div className="mx-auto w-full max-w-[680px] rounded-2xl border border-white/20 bg-[#0A0A0A] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <span className="text-[11px] font-medium text-[#A0A0A0] tabular-nums">
                Slide {activeSlide.index} of {slides.length}
              </span>
              {activeSlide.notes && (
                <button
                  type="button"
                  onClick={() => setShowNotes((prev) => !prev)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] inline-flex items-center gap-1 transition-colors ${
                    showNotes
                      ? 'border-white bg-white text-black font-semibold'
                      : 'border-white/20 text-[#A0A0A0] hover:text-white'
                  }`}
                >
                  <StickyNote className="w-3 h-3" />
                  <span>Notes</span>
                </button>
              )}
            </div>

            <h2 className="text-[18px] font-semibold leading-snug text-white">
              {activeSlide.title}
            </h2>

            {activeSlide.paragraphs.length > 0 && (
              <ul className="space-y-2 text-[13.5px] leading-relaxed text-[#E5E5E5]">
                {activeSlide.paragraphs.map((line, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span
                      className="mt-[7px] w-1.5 h-1.5 rounded-full bg-white/60 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="break-words">{line}</span>
                  </li>
                ))}
              </ul>
            )}

            {activeSlide.tables.map((table, tblIdx) => (
              <div key={tblIdx} className="overflow-x-auto no-scrollbar">
                <table className="w-full border-collapse text-[12px] tabular-nums">
                  <tbody>
                    {table.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`border border-white/15 px-2.5 py-1.5 ${
                              rIdx === 0
                                ? 'bg-white/10 font-semibold text-white'
                                : 'text-[#E5E5E5]'
                            }`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}

            {activeSlide.imageUrls.length > 0 && (
              <div className="grid grid-cols-1 gap-2.5 pt-1">
                {activeSlide.imageUrls.map((url, imgIdx) => (
                  <img
                    key={imgIdx}
                    src={url}
                    alt={`Slide ${activeSlide.index} graphic ${imgIdx + 1}`}
                    draggable={false}
                    className="w-full max-h-[260px] object-contain rounded-xl border border-white/10 bg-black"
                  />
                ))}
              </div>
            )}

            {showNotes && activeSlide.notes && (
              <div className="pt-3 border-t border-white/10">
                <p className="text-[11px] font-semibold text-[#A0A0A0] mb-1">
                  Speaker Notes
                </p>
                <p className="text-[12.5px] leading-relaxed text-[#D4D4D4] whitespace-pre-wrap">
                  {activeSlide.notes}
                </p>
              </div>
            )}
          </div>
        </div>
      </DocumentZoomPanStage>

      {/* Bottom Slide Navigation Controls */}
      <div
        className="shrink-0 border-t border-white/10 bg-black px-4 py-2.5 flex items-center justify-between gap-3"
        style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
      >
        <button
          type="button"
          disabled={currentSlideIdx <= 0}
          onClick={() => setCurrentSlideIdx((i) => Math.max(0, i - 1))}
          aria-label="Previous slide"
          className="h-10 px-4 rounded-full border border-[#555555] text-white text-[12.5px] font-medium inline-flex items-center gap-1 disabled:opacity-35 active:scale-95 transition-all"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Previous</span>
        </button>

        <span className="text-[12.5px] font-semibold text-white tabular-nums">
          {currentSlideIdx + 1} / {slides.length}
        </span>

        <button
          type="button"
          disabled={currentSlideIdx >= slides.length - 1}
          onClick={() =>
            setCurrentSlideIdx((i) => Math.min(slides.length - 1, i + 1))
          }
          aria-label="Next slide"
          className="h-10 px-4 rounded-full border border-[#555555] text-white text-[12.5px] font-medium inline-flex items-center gap-1 disabled:opacity-35 active:scale-95 transition-all"
        >
          <span>Next</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
