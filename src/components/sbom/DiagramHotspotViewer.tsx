import { useEffect, useRef, useState, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ZoomIn, ZoomOut, RotateCcw, MousePointer2, Plus, Trash2, Pencil } from "lucide-react";

pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

interface Hotspot {
  id: string;
  article_number: string;
  x_norm: number;
  y_norm: number;
  w_norm: number;
  h_norm: number;
  source: "auto" | "manual" | "auto_textlayer" | "auto_vision";
}

interface CatalogItem {
  article_number: string;
  part_number?: string | null;
  description?: string | null;
  model_key: string;
}

interface DiagramHotspotViewerProps {
  pdfUrl: string;
  pageIndex: number;
  hotspots: Hotspot[];
  editable?: boolean;
  partsCatalog?: CatalogItem[];
  modelKey?: string | null;
  onAddHotspot?: (hotspot: Omit<Hotspot, "id" | "source">) => void;
  onUpdateHotspot?: (id: string, data: Partial<Hotspot>) => void;
  onDeleteHotspot?: (id: string) => void;
  onHotspotClick?: (hotspot: Hotspot) => void;
}

export function DiagramHotspotViewer({
  pdfUrl,
  pageIndex,
  hotspots,
  editable = false,
  partsCatalog,
  modelKey,
  onAddHotspot,
  onUpdateHotspot,
  onDeleteHotspot,
  onHotspotClick,
}: DiagramHotspotViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  // Zoom & pan
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });

  // Add mode
  const [addMode, setAddMode] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [drawStart, setDrawStart] = useState({ x: 0, y: 0 });
  const [drawEnd, setDrawEnd] = useState({ x: 0, y: 0 });

  // Dialog for article number input
  const [hotspotDialog, setHotspotDialog] = useState(false);
  const [pendingRect, setPendingRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [articleInput, setArticleInput] = useState("");

  // Edit dialog
  const [editDialog, setEditDialog] = useState(false);
  const [editingHotspot, setEditingHotspot] = useState<Hotspot | null>(null);
  const [editArticle, setEditArticle] = useState("");

  const BASE_RENDER_WIDTH = 900;

  // Render PDF page
  useEffect(() => {
    let cancelled = false;

    async function render() {
      setLoading(true);
      setError(null);
      try {
        const pdf = await pdfjsLib.getDocument(pdfUrl).promise;
        if (cancelled) return;
        const page = await pdf.getPage(pageIndex + 1);
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;

        const vp = page.getViewport({ scale: BASE_RENDER_WIDTH / page.getViewport({ scale: 1 }).width });
        canvas.width = vp.width;
        canvas.height = vp.height;
        setCanvasSize({ width: vp.width, height: vp.height });

        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        setLoading(false);
      } catch (err: any) {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      }
    }

    // Reset zoom/pan on page change
    setScale(1);
    setOffset({ x: 0, y: 0 });
    render();
    return () => { cancelled = true; };
  }, [pdfUrl, pageIndex]);

  // Zoom controls
  const zoomIn = () => setScale((s) => Math.min(s * 1.3, 5));
  const zoomOut = () => setScale((s) => Math.max(s / 1.3, 0.3));
  const resetView = () => { setScale(1); setOffset({ x: 0, y: 0 }); };

  // Wheel zoom
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setScale((s) => Math.min(Math.max(s * delta, 0.3), 5));
  }, []);

  // Pan handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (addMode && editable) {
      // Start drawing rectangle
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = (e.clientX - rect.left - offset.x) / scale;
      const y = (e.clientY - rect.top - offset.y) / scale;
      setDrawing(true);
      setDrawStart({ x, y });
      setDrawEnd({ x, y });
      return;
    }

    setIsPanning(true);
    setPanStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (drawing && addMode) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = (e.clientX - rect.left - offset.x) / scale;
      const y = (e.clientY - rect.top - offset.y) / scale;
      setDrawEnd({ x, y });
      return;
    }

    if (!isPanning) return;
    setOffset({
      x: e.clientX - panStart.x,
      y: e.clientY - panStart.y,
    });
  };

  const handleMouseUp = () => {
    if (drawing && addMode) {
      setDrawing(false);
      // Calculate normalized rect
      const x = Math.min(drawStart.x, drawEnd.x);
      const y = Math.min(drawStart.y, drawEnd.y);
      const w = Math.abs(drawEnd.x - drawStart.x);
      const h = Math.abs(drawEnd.y - drawStart.y);

      // Minimum size check (at least 10px)
      if (w > 10 && h > 10 && canvasSize.width > 0) {
        setPendingRect({
          x: x / canvasSize.width,
          y: y / canvasSize.height,
          w: w / canvasSize.width,
          h: h / canvasSize.height,
        });
        setArticleInput("");
        setHotspotDialog(true);
      }
      return;
    }
    setIsPanning(false);
  };

  const confirmAddHotspot = () => {
    if (!pendingRect || !articleInput.trim() || !onAddHotspot) return;
    onAddHotspot({
      article_number: articleInput.trim(),
      x_norm: pendingRect.x,
      y_norm: pendingRect.y,
      w_norm: pendingRect.w,
      h_norm: pendingRect.h,
    });
    setHotspotDialog(false);
    setPendingRect(null);
    setAddMode(false);
  };

  const openEdit = (hs: Hotspot) => {
    setEditingHotspot(hs);
    setEditArticle(hs.article_number);
    setEditDialog(true);
  };

  const confirmEdit = () => {
    if (!editingHotspot || !onUpdateHotspot) return;
    onUpdateHotspot(editingHotspot.id, { article_number: editArticle.trim() });
    setEditDialog(false);
    setEditingHotspot(null);
  };

  if (error) {
    return (
      <div className="flex items-center justify-center h-40 bg-muted rounded text-sm text-destructive">
        Chyba: {error}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        <Button variant="outline" size="sm" onClick={zoomIn}>
          <ZoomIn className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="sm" onClick={zoomOut}>
          <ZoomOut className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="sm" onClick={resetView}>
          <RotateCcw className="h-4 w-4" />
        </Button>
        <span className="text-xs text-muted-foreground">{Math.round(scale * 100)}%</span>

        {editable && (
          <>
            <div className="w-px h-6 bg-border mx-1" />
            <Button
              variant={addMode ? "default" : "outline"}
              size="sm"
              onClick={() => setAddMode(!addMode)}
            >
              {addMode ? (
                <>
                  <MousePointer2 className="mr-1 h-4 w-4" />
                  Kreslenie aktívne
                </>
              ) : (
                <>
                  <Plus className="mr-1 h-4 w-4" />
                  Pridať hotspot
                </>
              )}
            </Button>
            {addMode && (
              <span className="text-xs text-muted-foreground">
                Nakresli obdĺžnik na diagrame
              </span>
            )}
          </>
        )}
      </div>

      {/* Viewer container */}
      <div
        ref={containerRef}
        className="relative overflow-hidden rounded border border-border bg-muted/30"
        style={{
          cursor: addMode ? "crosshair" : isPanning ? "grabbing" : "grab",
          height: "70vh",
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => { setIsPanning(false); setDrawing(false); }}
        onWheel={handleWheel}
      >
        <div
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
            transformOrigin: "0 0",
            position: "relative",
            display: "inline-block",
          }}
        >
          {loading && (
            <div className="flex items-center justify-center h-64 w-[900px]">
              <span className="text-sm text-muted-foreground">Načítava sa strana {pageIndex + 1}…</span>
            </div>
          )}
          <canvas ref={canvasRef} style={{ display: "block" }} />

          {/* Hotspot overlays */}
          {canvasSize.width > 0 &&
            hotspots.map((hs) => (
              <Tooltip key={hs.id}>
                <TooltipTrigger asChild>
                  <div
                    className="absolute border-2 border-primary/70 bg-primary/10 hover:bg-primary/25 transition-colors group"
                    style={{
                      left: hs.x_norm * canvasSize.width,
                      top: hs.y_norm * canvasSize.height,
                      width: hs.w_norm * canvasSize.width,
                      height: hs.h_norm * canvasSize.height,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onHotspotClick && !editable) {
                        onHotspotClick(hs);
                      } else if (!addMode && editable) {
                        openEdit(hs);
                      }
                    }}
                  >
                    <span className="absolute -top-5 left-0 text-[10px] font-bold bg-primary text-primary-foreground px-1 rounded whitespace-nowrap">
                      {(() => {
                        const catalogMatch = partsCatalog?.find(
                          (c) => c.article_number === hs.article_number && (!modelKey || c.model_key === modelKey)
                        );
                        return catalogMatch?.part_number
                          ? `${hs.article_number} → ${catalogMatch.part_number}`
                          : hs.article_number;
                      })()}
                    </span>
                    {editable && !addMode && (
                      <div className="absolute -top-5 right-0 hidden group-hover:flex gap-0.5">
                        <button
                          className="bg-background border border-border rounded p-0.5"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(hs);
                          }}
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          className="bg-background border border-border rounded p-0.5"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirm("Zmazať hotspot?")) onDeleteHotspot?.(hs.id);
                          }}
                        >
                          <Trash2 className="h-3 w-3 text-destructive" />
                        </button>
                      </div>
                    )}
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Číslo dielu: <strong>{hs.article_number}</strong></p>
                  <p className="text-xs text-muted-foreground">
                    {hs.source === "manual" ? "Manuálne" : hs.source === "auto_textlayer" ? "Auto (text)" : hs.source === "auto_vision" ? "Auto (vision)" : "Automaticky"}
                  </p>
                </TooltipContent>
              </Tooltip>
            ))}

          {/* Drawing preview rectangle */}
          {drawing && canvasSize.width > 0 && (
            <div
              className="absolute border-2 border-dashed border-primary/80 bg-primary/15 pointer-events-none"
              style={{
                left: Math.min(drawStart.x, drawEnd.x),
                top: Math.min(drawStart.y, drawEnd.y),
                width: Math.abs(drawEnd.x - drawStart.x),
                height: Math.abs(drawEnd.y - drawStart.y),
              }}
            />
          )}
        </div>
      </div>

      {/* Hotspot count */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{hotspots.length} hotspot{hotspots.length !== 1 ? "ov" : ""}</span>
      </div>

      {/* Add hotspot dialog */}
      <Dialog open={hotspotDialog} onOpenChange={(o) => { if (!o) { setHotspotDialog(false); setPendingRect(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nový hotspot</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Label>Číslo dielu (article number)</Label>
            <Input
              value={articleInput}
              onChange={(e) => setArticleInput(e.target.value)}
              placeholder="napr. 1, 202-1, 3210-A…"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && confirmAddHotspot()}
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Zrušiť</Button>
            </DialogClose>
            <Button onClick={confirmAddHotspot} disabled={!articleInput.trim()}>
              Pridať
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit hotspot dialog */}
      <Dialog open={editDialog} onOpenChange={(o) => { if (!o) setEditDialog(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upraviť hotspot</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Label>Číslo dielu</Label>
            <Input
              value={editArticle}
              onChange={(e) => setEditArticle(e.target.value)}
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && confirmEdit()}
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Zrušiť</Button>
            </DialogClose>
            <Button onClick={confirmEdit} disabled={!editArticle.trim()}>
              Uložiť
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
