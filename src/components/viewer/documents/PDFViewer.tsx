import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Loader2,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import {
  DocumentZoomPanStage,
  type DocumentZoomPanHandle,
} from './DocumentZoomPanStage';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PDFViewerProps {
  blob: Blob;
  fileName: string;
  onShareFallback: () => void;
}

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  settledZoom: number;
  containerWidth: number;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  settledZoom,
  containerWidth,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [renderedSize, setRenderedSize] = useState<{
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        // Keep 1x CSS dimensions so DocumentZoomPanStage handles zoom transform cleanly without double-scaling
        const baseViewport = page.getViewport({ scale: 1 });
        const targetCssWidth = Math.max(240, containerWidth - 24);
        const cssScale = targetCssWidth / Math.max(1, baseViewport.width);
        const cssViewport = page.getViewport({ scale: cssScale });
        const cssW = Math.max(1, Math.floor(cssViewport.width));
        const cssH = Math.max(1, Math.floor(cssViewport.height));

        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const desiredPixelScale = Math.min(3, Math.max(1, settledZoom)) * dpr;
        const maxSafeScale = 2400 / Math.max(1, cssW, cssH);
        const pixelScale = Math.min(desiredPixelScale, Math.max(dpr, maxSafeScale));

        const renderViewport = page.getViewport({
          scale: cssScale * pixelScale,
        });

        const offscreen = document.createElement('canvas');
        offscreen.width = Math.max(1, Math.floor(renderViewport.width));
        offscreen.height = Math.max(1, Math.floor(renderViewport.height));

        const offCtx = offscreen.getContext('2d');
        if (!offCtx || cancelled) return;

        renderTask = page.render({
          canvasContext: offCtx,
          viewport: renderViewport,
          canvas: offscreen,
        });
        await renderTask.promise;
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;

        canvas.width = offscreen.width;
        canvas.height = offscreen.height;
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(offscreen, 0, 0);
        }

        setRenderedSize((prev) =>
          prev?.width === cssW && prev?.height === cssH
            ? prev
            : { width: cssW, height: cssH }
        );
      } catch {
        // Ignore cancelled render tasks
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [containerWidth, pageNumber, pdfDoc, settledZoom]);

  return (
    <div
      ref={wrapperRef}
      data-pdf-page={pageNumber}
      className="flex justify-center"
      style={{
        minHeight: renderedSize ? `${renderedSize.height}px` : '320px',
      }}
    >
      <div className="rounded-lg overflow-hidden border border-white/10 bg-white">
        <canvas ref={canvasRef} className="block" />
      </div>
    </div>
  );
};

export const PDFViewer: React.FC<PDFViewerProps> = ({
  blob,
  fileName,
  onShareFallback,
}) => {
  const stageRef = useRef<DocumentZoomPanHandle | null>(null);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomScale, setZoomScale] = useState(1);
  const [containerWidth, setContainerWidth] = useState(360);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;

    const loadPdf = async () => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const buffer = await blob.arrayBuffer();
        if (!active) return;
        loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        loadedDoc = await loadingTask.promise;
        if (!active) {
          void loadedDoc.cleanup();
          void loadingTask.destroy();
          return;
        }
        setPdfDoc(loadedDoc);
        setTotalPages(loadedDoc.numPages);
        setCurrentPage(1);
        setZoomScale(1);
        setIsLoading(false);
      } catch {
        if (active) {
          setErrorMsg(
            `Could not render "${fileName}". It may be encrypted or corrupted.`
          );
          setIsLoading(false);
        }
      }
    };

    void loadPdf();

    return () => {
      active = false;
      if (loadedDoc) {
        void loadedDoc.cleanup();
      }
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
  }, [blob, fileName, reloadNonce]);

  const handleViewportResize = useCallback(
    (size: { width: number; height: number }) => {
      if (size.width > 0) {
        const boundedWidth = Math.min(360, size.width);
        setContainerWidth((prev) =>
          Math.abs(prev - boundedWidth) < 2 ? prev : boundedWidth
        );
      }
    },
    []
  );

  const handleStageScroll = useCallback((vp: HTMLDivElement) => {
    const vpRect = vp.getBoundingClientRect();
    const probeY = vpRect.top + vpRect.height * 0.4;
    const pageEls = vp.querySelectorAll<HTMLElement>('[data-pdf-page]');
    let bestPage: number | null = null;
    let bestDist = Infinity;

    for (let i = 0; i < pageEls.length; i++) {
      const el = pageEls[i];
      const rect = el.getBoundingClientRect();
      if (rect.top <= probeY && rect.bottom >= probeY) {
        const pageNum = Number(el.dataset.pdfPage);
        if (pageNum) {
          bestPage = pageNum;
          break;
        }
      }
      const center = (rect.top + rect.bottom) / 2;
      const dist = Math.abs(center - probeY);
      if (dist < bestDist) {
        const pageNum = Number(el.dataset.pdfPage);
        if (pageNum) {
          bestDist = dist;
          bestPage = pageNum;
        }
      }
    }

    if (bestPage !== null) {
      setCurrentPage((prev) => (prev === bestPage ? prev : bestPage));
    }
  }, []);

  const jumpToPage = useCallback(
    (targetPage: number) => {
      if (!totalPages) return;
      const clamped = Math.max(1, Math.min(totalPages, targetPage));
      setCurrentPage(clamped);
      stageRef.current?.scrollToElement(`[data-pdf-page="${clamped}"]`);
    },
    [totalPages]
  );

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[#A0A0A0]">
        <Loader2 className="w-6 h-6 animate-spin text-white" strokeWidth={2} />
        <p className="text-[13px]">Rendering PDF pages...</p>
      </div>
    );
  }

  if (errorMsg || !pdfDoc) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div className="w-12 h-12 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white mb-3">
          <AlertCircle className="w-5 h-5" strokeWidth={1.8} />
        </div>
        <p className="text-[14px] font-semibold text-white">Unable to open PDF</p>
        <p className="mt-1.5 text-[12.5px] text-[#A0A0A0] max-w-[30ch]">
          {errorMsg || 'PDF rendering failed.'}
        </p>
        <div className="mt-5 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="h-10 px-4 rounded-full border border-[#555555] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
          <button
            type="button"
            onClick={onShareFallback}
            className="h-10 px-4 rounded-full bg-white text-black text-[12.5px] font-semibold"
          >
            Open With / Share
          </button>
        </div>
      </div>
    );
  }

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-black">
      {/* Zoomable & 2D Pannable PDF Canvas Stage */}
      <DocumentZoomPanStage
        ref={stageRef}
        layoutMode="fit-width"
        minScale={0.75}
        pinchMinScale={1}
        maxScale={3}
        doubleTapScale={2}
        resetKey={fileName}
        onViewportResize={handleViewportResize}
        onSettledScaleChange={setZoomScale}
        onScroll={handleStageScroll}
      >
        <div className="px-3 py-3 space-y-3">
          {pageNumbers.map((pageNum) => (
            <PdfPageCanvas
              key={pageNum}
              pdfDoc={pdfDoc}
              pageNumber={pageNum}
              settledZoom={zoomScale}
              containerWidth={containerWidth}
            />
          ))}
        </div>
      </DocumentZoomPanStage>

      {/* Bottom Compact Page & Zoom Navigation Bar */}
      <div
        className="shrink-0 border-t border-white/10 bg-black px-4 py-2.5 flex items-center justify-between gap-2"
        style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => jumpToPage(currentPage - 1)}
            aria-label="Previous page"
            className="w-9 h-9 rounded-full border border-[#555555] flex items-center justify-center text-white disabled:opacity-35 active:scale-95 transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <span className="px-2 text-[12px] font-medium text-white tabular-nums whitespace-nowrap">
            {currentPage} / {totalPages}
          </span>

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => jumpToPage(currentPage + 1)}
            aria-label="Next page"
            className="w-9 h-9 rounded-full border border-[#555555] flex items-center justify-center text-white disabled:opacity-35 active:scale-95 transition-all"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={zoomScale <= 0.75}
            onClick={() => {
              const next = Math.max(0.75, Number((zoomScale - 0.25).toFixed(2)));
              stageRef.current?.setScale(next);
            }}
            aria-label="Zoom out"
            className="w-9 h-9 rounded-full border border-[#555555] flex items-center justify-center text-white disabled:opacity-35 active:scale-95 transition-all"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={zoomScale >= 3}
            onClick={() => {
              const next = Math.min(3, Number((zoomScale + 0.25).toFixed(2)));
              stageRef.current?.setScale(next);
            }}
            aria-label="Zoom in"
            className="w-9 h-9 rounded-full border border-[#555555] flex items-center justify-center text-white disabled:opacity-35 active:scale-95 transition-all"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
