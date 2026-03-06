import { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";

// Set worker source
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

interface PdfPageViewerProps {
  pdfUrl: string;
  pageIndex: number;
  width?: number;
}

export function PdfPageViewer({ pdfUrl, pageIndex, width = 600 }: PdfPageViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function render() {
      setLoading(true);
      setError(null);

      try {
        const pdf = await pdfjsLib.getDocument(pdfUrl).promise;
        if (cancelled) return;

        // pageIndex is 0-based, pdf.js uses 1-based
        const page = await pdf.getPage(pageIndex + 1);
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;

        const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
        canvas.width = viewport.width;
        canvas.height = viewport.height;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        await page.render({ canvasContext: ctx, viewport }).promise;
        setLoading(false);
      } catch (err: any) {
        if (!cancelled) {
          setError(err.message || "Failed to render page");
          setLoading(false);
        }
      }
    }

    render();
    return () => { cancelled = true; };
  }, [pdfUrl, pageIndex, width]);

  if (error) {
    return (
      <div className="flex items-center justify-center h-40 bg-muted rounded text-sm text-destructive">
        Chyba: {error}
      </div>
    );
  }

  return (
    <div className="relative">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted/50 rounded">
          <span className="text-sm text-muted-foreground">Načítava sa strana {pageIndex + 1}…</span>
        </div>
      )}
      <canvas ref={canvasRef} className="rounded border border-border" />
    </div>
  );
}
