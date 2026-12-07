import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { Loader2, AlertCircle } from 'lucide-react';
import { DocumentZoomPanStage } from './DocumentZoomPanStage';

interface SpreadsheetViewerProps {
  blob: Blob;
  fileName: string;
  onShareFallback: () => void;
}

interface ParsedSheet {
  name: string;
  rows: string[][];
  maxCols: number;
}

function getColumnLabel(index: number): string {
  let label = '';
  let n = index;
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

export const SpreadsheetViewer: React.FC<SpreadsheetViewerProps> = ({
  blob,
  fileName,
  onShareFallback,
}) => {
  const [sheets, setSheets] = useState<ParsedSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const loadWorkbook = async () => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const buffer = await blob.arrayBuffer();
        if (!active) return;

        const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
        const parsed: ParsedSheet[] = workbook.SheetNames.map((sheetName) => {
          const ws = workbook.Sheets[sheetName];
          const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
            header: 1,
            defval: '',
            blankrows: true,
          });
          const rows = rawRows.slice(0, 800).map((row) =>
            (Array.isArray(row) ? row : []).map((cell) =>
              cell === null || cell === undefined ? '' : String(cell)
            )
          );
          const maxCols = Math.max(
            1,
            rows.reduce((max, r) => Math.max(max, r.length), 0)
          );
          return { name: sheetName, rows, maxCols };
        });

        if (!active) return;
        if (parsed.length === 0) {
          setErrorMsg('No worksheets found in this spreadsheet.');
        } else {
          setSheets(parsed);
          setActiveSheetIdx(0);
        }
        setIsLoading(false);
      } catch {
        if (active) {
          setErrorMsg(
            `Unable to parse "${fileName}". Check that the file is a valid spreadsheet.`
          );
          setIsLoading(false);
        }
      }
    };

    void loadWorkbook();
    return () => {
      active = false;
    };
  }, [blob, fileName]);

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[#A0A0A0]">
        <Loader2 className="w-6 h-6 animate-spin text-white" strokeWidth={2} />
        <p className="text-[13px]">Loading spreadsheet...</p>
      </div>
    );
  }

  if (errorMsg || sheets.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div className="w-12 h-12 rounded-full border border-[#555555] bg-[#0B0B0B] flex items-center justify-center text-white mb-3">
          <AlertCircle className="w-5 h-5" strokeWidth={1.8} />
        </div>
        <p className="text-[14px] font-semibold text-white">
          Unable to open spreadsheet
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

  const activeSheet = sheets[activeSheetIdx] || sheets[0];
  const colIndices = Array.from({ length: activeSheet.maxCols }, (_, i) => i);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-black">
      {/* Worksheet Navigation Tabs */}
      {sheets.length > 1 && (
        <div className="shrink-0 flex items-center gap-1.5 px-3 py-2 border-b border-white/10 overflow-x-auto no-scrollbar bg-[#070707]">
          {sheets.map((sheet, idx) => {
            const isActive = idx === activeSheetIdx;
            return (
              <button
                key={sheet.name}
                type="button"
                onClick={() => setActiveSheetIdx(idx)}
                className={`px-3 py-1.5 rounded-full text-[12px] font-medium whitespace-nowrap transition-colors shrink-0 ${
                  isActive
                    ? 'bg-white text-black font-semibold'
                    : 'border border-white/20 text-[#A0A0A0] hover:text-white'
                }`}
              >
                {sheet.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Horizontally & Vertically Scrollable Spreadsheet Grid */}
      {activeSheet.rows.length === 0 ? (
        <div className="flex-1 min-h-0 flex items-center justify-center text-[13px] text-[#A0A0A0]">
          This worksheet is empty
        </div>
      ) : (
        <DocumentZoomPanStage
          layoutMode="intrinsic"
          allowHorizontalScrollAtRest={true}
          minScale={1}
          maxScale={4}
          doubleTapScale={2}
          resetKey={`${fileName}-${activeSheetIdx}`}
        >
          <table className="border-collapse text-left tabular-nums min-w-full">
            <thead className="sticky top-0 z-20 bg-[#121212]">
              <tr>
                <th className="sticky left-0 z-30 bg-[#121212] border border-white/15 px-2.5 py-1.5 text-[10.5px] font-semibold text-[#A0A0A0] text-center min-w-[40px]">
                  #
                </th>
                {colIndices.map((colIdx) => (
                  <th
                    key={colIdx}
                    className="border border-white/15 px-3 py-1.5 text-[10.5px] font-semibold text-[#A0A0A0] text-center min-w-[96px]"
                  >
                    {getColumnLabel(colIdx)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeSheet.rows.map((row, rowIdx) => (
                <tr key={rowIdx} className="hover:bg-white/[0.03]">
                  <td className="sticky left-0 z-10 bg-[#0D0D0D] border border-white/15 px-2.5 py-1.5 text-[11px] font-medium text-[#A0A0A0] text-center">
                    {rowIdx + 1}
                  </td>
                  {colIndices.map((colIdx) => (
                    <td
                      key={colIdx}
                      className={`border border-white/12 px-3 py-1.5 text-[12.5px] whitespace-nowrap ${
                        rowIdx === 0
                          ? 'font-semibold text-white bg-white/[0.03]'
                          : 'text-[#EAEAEA]'
                      }`}
                    >
                      {row[colIdx] ?? ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </DocumentZoomPanStage>
      )}
    </div>
  );
};
