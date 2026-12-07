import React, { useEffect, useState } from 'react';
import mammoth from 'mammoth';
import { Loader2, AlertCircle } from 'lucide-react';
import { normalizeExtension } from '../../../utils/fileTypeClassifier';
import { DocumentZoomPanStage } from './DocumentZoomPanStage';

interface WordViewerProps {
  blob: Blob;
  fileName: string;
  extension?: string;
  onShareFallback: () => void;
}

function sanitizeDocHtml(rawHtml: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  doc.querySelectorAll('script, style, iframe, object, embed').forEach((el) => {
    el.remove();
  });
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.toLowerCase().startsWith('on')) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return doc.body.innerHTML;
}

function extractLegacyDocParagraphs(buffer: ArrayBuffer): string[] {
  const bytes = new Uint8Array(buffer);
  const runs: string[] = [];
  let current = '';

  // Scan printable ASCII / Latin-1 segments first
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 32 && b <= 126) || b === 10 || b === 13 || b === 9) {
      current += String.fromCharCode(b);
    } else {
      if (current.trim().length >= 24 && /[a-zA-Z]{3,}/.test(current)) {
        runs.push(current.trim());
      }
      current = '';
    }
  }
  if (current.trim().length >= 24 && /[a-zA-Z]{3,}/.test(current)) {
    runs.push(current.trim());
  }

  // Filter out common OLE metadata noise lines
  const filtered = runs.filter(
    (line) =>
      !/^(Root Entry|WordDocument|1Table|0Table|SummaryInformation|DocumentSummaryInformation|Microsoft Word)/i.test(
        line
      )
  );

  return filtered.slice(0, 120);
}

export const WordViewer: React.FC<WordViewerProps> = ({
  blob,
  fileName,
  extension,
  onShareFallback,
}) => {
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [legacyParagraphs, setLegacyParagraphs] = useState<string[] | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const ext = normalizeExtension(extension) || normalizeExtension(fileName);

    const loadWord = async () => {
      setIsLoading(true);
      setErrorMsg(null);
      setHtmlContent(null);
      setLegacyParagraphs(null);

      try {
        const arrayBuffer = await blob.arrayBuffer();
        if (!active) return;

        // Check ZIP signature (PK\x03\x04) for OOXML .docx / .dotx
        const sig = new Uint8Array(arrayBuffer.slice(0, 4));
        const isZip = sig[0] === 0x50 && sig[1] === 0x4b;

        if (isZip || ext === 'docx' || ext === 'dotx') {
          const result = await mammoth.convertToHtml({ arrayBuffer });
          if (!active) return;
          const cleaned = sanitizeDocHtml(result.value || '');
          if (cleaned.trim()) {
            setHtmlContent(cleaned);
            setIsLoading(false);
            return;
          }
        }

        // Legacy binary .doc / .dot extraction
        const paragraphs = extractLegacyDocParagraphs(arrayBuffer);
        if (active && paragraphs.length > 0) {
          setLegacyParagraphs(paragraphs);
          setIsLoading(false);
          return;
        }

        if (active) {
          setErrorMsg(
            `This ${ext ? ext.toUpperCase() : 'Word'} file uses an unsupported or encrypted binary format.`
          );
          setIsLoading(false);
        }
      } catch {
        if (active) {
          setErrorMsg(
            `Unable to render "${fileName}". Try opening it in another Word app via Share.`
          );
          setIsLoading(false);
        }
      }
    };

    void loadWord();
    return () => {
      active = false;
    };
  }, [blob, extension, fileName]);

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[#A0A0A0]">
        <Loader2 className="w-6 h-6 animate-spin text-white" strokeWidth={2} />
        <p className="text-[13px]">Loading document...</p>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div className="w-12 h-12 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white mb-3">
          <AlertCircle className="w-5 h-5" strokeWidth={1.8} />
        </div>
        <p className="text-[14px] font-semibold text-white">
          Preview unavailable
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

  return (
    <DocumentZoomPanStage
      layoutMode="fit-width"
      minScale={1}
      maxScale={4}
      doubleTapScale={2}
      resetKey={fileName}
    >
      <div
        className="px-4 py-4"
        style={{ paddingBottom: 'max(28px, env(safe-area-inset-bottom))' }}
      >
        <article className="mx-auto max-w-[680px] rounded-2xl border border-white/15 bg-[#0A0A0A] px-4 py-5 text-white">
          {htmlContent ? (
            <div
              className="text-[14px] leading-[1.65] text-[#EDEDED] space-y-3 [&_h1]:text-[20px] [&_h1]:font-bold [&_h1]:text-white [&_h1]:mt-2 [&_h2]:text-[17px] [&_h2]:font-semibold [&_h2]:text-white [&_h2]:mt-3 [&_h3]:text-[15px] [&_h3]:font-semibold [&_h3]:text-white [&_p]:text-[#E5E5E5] [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1 [&_table]:w-full [&_table]:border-collapse [&_table]:my-3 [&_th]:border [&_th]:border-white/20 [&_th]:bg-white/10 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:text-[12.5px] [&_td]:border [&_td]:border-white/15 [&_td]:px-2.5 [&_td]:py-1.5 [&_td]:text-[12.5px] [&_img]:max-w-full [&_img]:rounded-lg [&_img]:my-2 [&_a]:underline [&_strong]:text-white"
              dangerouslySetInnerHTML={{ __html: htmlContent }}
            />
          ) : (
            <div className="space-y-3 text-[13.5px] leading-[1.6] text-[#E5E5E5]">
              <p className="text-[11.5px] text-[#A0A0A0] pb-2 border-b border-white/10">
                Extracted text from legacy Word document
              </p>
              {legacyParagraphs?.map((para, idx) => (
                <p key={idx} className="whitespace-pre-wrap break-words">
                  {para}
                </p>
              ))}
            </div>
          )}
        </article>
      </div>
    </DocumentZoomPanStage>
  );
};
