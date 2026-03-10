import { useEffect, useRef, useState, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";

pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/5.5.207/pdf.worker.min.mjs";

interface PdfViewerProps {
  storageUrl: string;
  initialPage?: number;
  onPageChange?: (pageIndex: number) => void;
  totalPages?: number;
  minPage?: number;
  maxPage?: number;
}

export function PdfViewer({
  storageUrl,
  initialPage = 0,
  onPageChange,
  totalPages,
  minPage,
  maxPage,
}: PdfViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [pageCount, setPageCount] = useState(totalPages || 0);
  const [scale, setScale] = useState(1.0);
  const [loading, setLoading] = useState(true);
  const [pageInput, setPageInput] = useState(String(initialPage + 1));

  const effectiveMin = minPage ?? 0;
  const effectiveMax = maxPage ?? (pageCount > 0 ? pageCount - 1 : 0);

  // Load PDF document
  useEffect(() => {
    let cancelled = false;

    async function loadPdf() {
      try {
        setLoading(true);
        const doc = await pdfjsLib.getDocument(storageUrl).promise;
        if (cancelled) {
          doc.destroy();
          return;
        }
        pdfDocRef.current = doc;
        setPageCount(doc.numPages);
      } catch (err) {
        console.error("Failed to load PDF:", err);
      }
    }

    loadPdf();
    return () => {
      cancelled = true;
    };
  }, [storageUrl]);

  // Render current page
  useEffect(() => {
    async function renderPage() {
      const doc = pdfDocRef.current;
      const canvas = canvasRef.current;
      if (!doc || !canvas) return;

      try {
        setLoading(true);
        // pdfjs uses 1-based page numbers
        const page = await doc.getPage(currentPage + 1);
        const viewport = page.getViewport({ scale });
        const context = canvas.getContext("2d");
        if (!context) return;

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        await page.render({ canvasContext: context, viewport, canvas } as any).promise;
        setLoading(false);
      } catch (err) {
        console.error("Failed to render page:", err);
        setLoading(false);
      }
    }

    renderPage();
  }, [currentPage, scale, pageCount]);

  const goToPage = useCallback(
    (page: number) => {
      const clamped = Math.max(effectiveMin, Math.min(effectiveMax, page));
      setCurrentPage(clamped);
      setPageInput(String(clamped + 1));
      onPageChange?.(clamped);
    },
    [effectiveMin, effectiveMax, onPageChange]
  );

  const handlePageInput = () => {
    const num = parseInt(pageInput, 10);
    if (!isNaN(num)) {
      goToPage(num - 1);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Controls */}
      <div className="flex items-center gap-2 flex-wrap">
        <Button
          variant="outline"
          size="icon"
          onClick={() => goToPage(currentPage - 1)}
          disabled={currentPage <= effectiveMin}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        <div className="flex items-center gap-1">
          <Input
            className="w-16 text-center h-9"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handlePageInput()}
            onBlur={handlePageInput}
          />
          <span className="text-sm text-muted-foreground">/ {pageCount}</span>
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={() => goToPage(currentPage + 1)}
          disabled={currentPage >= effectiveMax}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>

        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setScale((s) => Math.max(0.3, s - 0.2))}
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="text-sm text-muted-foreground w-14 text-center">
            {Math.round(scale * 100)}%
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setScale((s) => Math.min(4, s + 0.2))}
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" onClick={() => setScale(1.0)}>
            <RotateCcw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Canvas */}
      <div className="overflow-auto border rounded-md bg-muted/30 max-h-[70vh]">
        {loading && (
          <div className="flex items-center justify-center h-40 text-muted-foreground text-sm">
            Načítavanie...
          </div>
        )}
        <canvas ref={canvasRef} className={loading ? "hidden" : "mx-auto"} />
      </div>
    </div>
  );
}
