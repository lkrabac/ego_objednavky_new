import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Plus, Pencil, Trash2, Save, ChevronLeft, ChevronRight, AlertTriangle, RefreshCw, Loader2 } from "lucide-react";
import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { DiagramHotspotViewer } from "@/components/sbom/DiagramHotspotViewer";

export default function AdminSbomDocumentDetail() {
  const { id: documentId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [sectionDialogOpen, setSectionDialogOpen] = useState(false);
  const [editingSection, setEditingSection] = useState<any>(null);
  const [sectionForm, setSectionForm] = useState({ model_key: "", start_page: 0, end_page: 0 });
  const [showNeedsReviewOnly, setShowNeedsReviewOnly] = useState(false);
  const [reprocessing, setReprocessing] = useState(false);

  // Fetch document
  const { data: doc } = useQuery({
    queryKey: ["sbom-document", documentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_documents")
        .select("*, sbom_categories(name)")
        .eq("id", documentId!)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!documentId,
  });

  // Fetch pages
  const { data: pages = [] } = useQuery({
    queryKey: ["sbom-pages", documentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_diagram_pages")
        .select("*")
        .eq("document_id", documentId!)
        .order("page_index");
      if (error) throw error;
      return data;
    },
    enabled: !!documentId,
  });

  // Fetch model sections
  const { data: sections = [] } = useQuery({
    queryKey: ["sbom-sections", documentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_model_sections")
        .select("*")
        .eq("document_id", documentId!)
        .order("start_page");
      if (error) throw error;
      return data;
    },
    enabled: !!documentId,
  });

  // Fetch model index
  const { data: modelIndex = [] } = useQuery({
    queryKey: ["sbom-model-index", documentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_model_index")
        .select("*")
        .eq("document_id", documentId!)
        .order("model");
      if (error) throw error;
      return data;
    },
    enabled: !!documentId,
  });

  // Fetch parts catalog
  const { data: partsCatalog = [] } = useQuery({
    queryKey: ["sbom-parts-catalog", documentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_parts_catalog_items")
        .select("*")
        .eq("document_id", documentId!)
        .order("model_key")
        .order("article_number");
      if (error) throw error;
      return data;
    },
    enabled: !!documentId,
  });

  // PDF public URL
  const pdfUrl = doc
    ? supabase.storage.from("sbom-documents").getPublicUrl(doc.storage_path).data.publicUrl
    : null;

  const filteredPages = showNeedsReviewOnly ? pages.filter(p => (p as any).needs_review) : pages;
  const currentPage = filteredPages[currentPageIndex];

  // Fetch hotspots for current page
  const { data: hotspots = [] } = useQuery({
    queryKey: ["sbom-hotspots", currentPage?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_diagram_hotspots")
        .select("*")
        .eq("diagram_page_id", currentPage!.id);
      if (error) throw error;
      return data;
    },
    enabled: !!currentPage?.id,
  });

  const autoHotspots = hotspots.filter(h => h.source !== "manual");
  const manualHotspots = hotspots.filter(h => h.source === "manual");
  const needsReviewPages = pages.filter(p => (p as any).needs_review);

  // Hotspot mutations
  const addHotspot = useMutation({
    mutationFn: async (hs: { article_number: string; x_norm: number; y_norm: number; w_norm: number; h_norm: number }) => {
      const { error } = await supabase.from("sbom_diagram_hotspots").insert({
        diagram_page_id: currentPage!.id,
        article_number: hs.article_number,
        x_norm: hs.x_norm,
        y_norm: hs.y_norm,
        w_norm: hs.w_norm,
        h_norm: hs.h_norm,
        source: "manual" as any,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-hotspots", currentPage?.id] });
      toast.success("Hotspot pridaný");
    },
    onError: (err: any) => toast.error(err.message),
  });

  const updateHotspot = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const { error } = await supabase.from("sbom_diagram_hotspots").update(data).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-hotspots", currentPage?.id] });
      toast.success("Hotspot upravený");
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteHotspot = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("sbom_diagram_hotspots").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-hotspots", currentPage?.id] });
      toast.success("Hotspot zmazaný");
    },
    onError: (err: any) => toast.error(err.message),
  });

  // Reprocess document
  const handleReprocess = async () => {
    setReprocessing(true);
    try {
      const { error } = await supabase.functions.invoke("process-sbom-pdf", {
        body: { document_id: documentId },
      });
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["sbom-pages", documentId] });
      queryClient.invalidateQueries({ queryKey: ["sbom-sections", documentId] });
      queryClient.invalidateQueries({ queryKey: ["sbom-model-index", documentId] });
      queryClient.invalidateQueries({ queryKey: ["sbom-parts-catalog", documentId] });
      toast.success("Dokument preprocesovaný");
    } catch (err: any) {
      toast.error(err.message || "Chyba pri preprocesovaní");
    } finally {
      setReprocessing(false);
    }
  };

  // Save diagram_code for current page
  const updatePageDiagramCode = useMutation({
    mutationFn: async ({ pageId, diagram_code }: { pageId: string; diagram_code: string | null }) => {
      const { error } = await supabase
        .from("sbom_diagram_pages")
        .update({ diagram_code })
        .eq("id", pageId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-pages", documentId] });
      toast.success("Diagram kód uložený");
    },
    onError: (err: any) => toast.error(err.message),
  });

  // Assign page to model section
  const updatePageSection = useMutation({
    mutationFn: async ({ pageId, model_section_id }: { pageId: string; model_section_id: string | null }) => {
      const { error } = await supabase
        .from("sbom_diagram_pages")
        .update({ model_section_id })
        .eq("id", pageId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-pages", documentId] });
      toast.success("Sekcia priradená");
    },
    onError: (err: any) => toast.error(err.message),
  });

  // CRUD model sections
  const saveSection = useMutation({
    mutationFn: async () => {
      if (editingSection) {
        const { error } = await supabase
          .from("sbom_model_sections")
          .update({
            model_key: sectionForm.model_key,
            start_page: sectionForm.start_page,
            end_page: sectionForm.end_page,
          })
          .eq("id", editingSection.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("sbom_model_sections")
          .insert({
            document_id: documentId!,
            model_key: sectionForm.model_key,
            start_page: sectionForm.start_page,
            end_page: sectionForm.end_page,
          });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-sections", documentId] });
      setSectionDialogOpen(false);
      setEditingSection(null);
      toast.success(editingSection ? "Sekcia upravená" : "Sekcia vytvorená");
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteSection = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("sbom_model_sections").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-sections", documentId] });
      toast.success("Sekcia zmazaná");
    },
    onError: (err: any) => toast.error(err.message),
  });

  // Delete model index entry
  const deleteModelIndex = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("sbom_model_index").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-model-index", documentId] });
      toast.success("Model zmazaný z indexu");
    },
    onError: (err: any) => toast.error(err.message),
  });

  const openAddSection = () => {
    setEditingSection(null);
    setSectionForm({ model_key: "", start_page: 0, end_page: pages.length - 1 });
    setSectionDialogOpen(true);
  };

  const openEditSection = (section: any) => {
    setEditingSection(section);
    setSectionForm({
      model_key: section.model_key,
      start_page: section.start_page,
      end_page: section.end_page,
    });
    setSectionDialogOpen(true);
  };

  // Local diagram code state for current page
  const [localDiagramCode, setLocalDiagramCode] = useState("");
  const [diagramCodeInit, setDiagramCodeInit] = useState<string | null>(null);

  // Sync local state when page changes
  if (currentPage && currentPage.diagram_code !== diagramCodeInit) {
    setLocalDiagramCode(currentPage.diagram_code || "");
    setDiagramCodeInit(currentPage.diagram_code);
  }

  const sectionForCurrentPage = sections.find(
    (s) => currentPage && currentPage.page_index >= s.start_page && currentPage.page_index <= s.end_page
  );

  // URL param for page jump
  const urlParams = new URLSearchParams(window.location.search);
  const pageParam = urlParams.get("page");
  if (pageParam && pages.length > 0) {
    const pi = parseInt(pageParam);
    if (!isNaN(pi) && pi >= 0 && pi < pages.length && currentPageIndex !== pi) {
      setCurrentPageIndex(pi);
    }
  }

  if (!doc) {
    return (
      <AppLayout>
        <div className="p-6 text-muted-foreground">Načítava sa dokument…</div>
      </AppLayout>
    );
  }

  const pageTypeBadge = (type: string) => {
    const map: Record<string, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
      index: { label: "Index", variant: "secondary" },
      intro: { label: "Intro", variant: "outline" },
      diagram: { label: "Diagram", variant: "default" },
      parts_table: { label: "Parts", variant: "secondary" },
    };
    const m = map[type] || { label: type, variant: "outline" as const };
    return <Badge variant={m.variant} className="text-[10px]">{m.label}</Badge>;
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate("/admin/sbom/categories")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex-1">
            <h1 className="text-2xl font-bold">{doc.filename}</h1>
            <p className="text-sm text-muted-foreground">
              {(doc as any).sbom_categories?.name} · {pages.length} strán
              {needsReviewPages.length > 0 && (
                <span className="text-destructive ml-2">
                  · {needsReviewPages.length} vyžaduje kontrolu
                </span>
              )}
            </p>
          </div>
          <Button variant="outline" onClick={handleReprocess} disabled={reprocessing}>
            {reprocessing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Preprocesovať
          </Button>
        </div>

        <Tabs defaultValue="viewer">
          <TabsList>
            <TabsTrigger value="viewer">Prehliadač</TabsTrigger>
            <TabsTrigger value="models">
              Index modelov ({modelIndex.length})
            </TabsTrigger>
            <TabsTrigger value="parts">
              Katalóg dielov ({partsCatalog.length})
            </TabsTrigger>
          </TabsList>

          {/* Tab: Viewer */}
          <TabsContent value="viewer" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left: PDF viewer + page controls */}
              <div className="lg:col-span-2 space-y-4">
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-base">
                          Strana {(currentPage?.page_index ?? 0) + 1} z {pages.length}
                        </CardTitle>
                        {currentPage && pageTypeBadge((currentPage as any).page_type || "diagram")}
                        {currentPage && (currentPage as any).needs_review && (
                          <Badge variant="destructive" className="text-[10px]">
                            <AlertTriangle className="h-3 w-3 mr-1" />
                            Kontrola
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant={showNeedsReviewOnly ? "default" : "outline"}
                          size="sm"
                          onClick={() => { setShowNeedsReviewOnly(!showNeedsReviewOnly); setCurrentPageIndex(0); }}
                        >
                          <AlertTriangle className="h-3 w-3 mr-1" />
                          {needsReviewPages.length}
                        </Button>
                        <Button
                          variant="outline" size="icon"
                          disabled={currentPageIndex === 0}
                          onClick={() => setCurrentPageIndex((p) => p - 1)}
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Input
                          type="number"
                          min={1}
                          max={filteredPages.length}
                          value={currentPageIndex + 1}
                          onChange={(e) => {
                            const v = parseInt(e.target.value) - 1;
                            if (v >= 0 && v < filteredPages.length) setCurrentPageIndex(v);
                          }}
                          className="w-16 text-center"
                        />
                        <Button
                          variant="outline" size="icon"
                          disabled={currentPageIndex >= filteredPages.length - 1}
                          onClick={() => setCurrentPageIndex((p) => p + 1)}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {pdfUrl && currentPage && (
                      <DiagramHotspotViewer
                        pdfUrl={pdfUrl}
                        pageIndex={currentPage.page_index}
                        hotspots={hotspots}
                        editable
                        partsCatalog={partsCatalog}
                        modelKey={(currentPage as any).model_key_from_header || undefined}
                        onAddHotspot={(hs) => addHotspot.mutate(hs)}
                        onUpdateHotspot={(id, data) => updateHotspot.mutate({ id, data })}
                        onDeleteHotspot={(id) => deleteHotspot.mutate(id)}
                      />
                    )}
                    {/* Hotspot stats */}
                    <div className="flex gap-3 mt-2 text-xs text-muted-foreground">
                      <span>Auto: {autoHotspots.length}</span>
                      <span>Manuálne: {manualHotspots.length}</span>
                      {currentPage && (currentPage as any).model_key_from_header && (
                        <span>Model: {(currentPage as any).model_key_from_header}</span>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* Page metadata */}
                {currentPage && (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Nastavenie strany</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label>Diagram kód</Label>
                          <div className="flex gap-2">
                            <Input
                              value={localDiagramCode}
                              onChange={(e) => setLocalDiagramCode(e.target.value)}
                              placeholder="napr. 200, 201, 202…"
                            />
                            <Button
                              size="icon"
                              variant="outline"
                              onClick={() =>
                                updatePageDiagramCode.mutate({
                                  pageId: currentPage.id,
                                  diagram_code: localDiagramCode || null,
                                })
                              }
                            >
                              <Save className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                        <div>
                          <Label>Model sekcia</Label>
                          <Select
                            value={currentPage.model_section_id || "none"}
                            onValueChange={(v) =>
                              updatePageSection.mutate({
                                pageId: currentPage.id,
                                model_section_id: v === "none" ? null : v,
                              })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Žiadna" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Žiadna</SelectItem>
                              {sections.map((s) => (
                                <SelectItem key={s.id} value={s.id}>
                                  {s.model_key} (str. {s.start_page + 1}–{s.end_page + 1})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      {(currentPage as any).page_label_text && (
                        <p className="text-xs text-muted-foreground">Header: {(currentPage as any).page_label_text}</p>
                      )}
                      {sectionForCurrentPage && (
                        <Badge variant="secondary">
                          Model: {sectionForCurrentPage.model_key}
                        </Badge>
                      )}
                    </CardContent>
                  </Card>
                )}
              </div>

              {/* Right: Model sections + page overview */}
              <div className="space-y-4">
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base">Model sekcie</CardTitle>
                      <Button variant="outline" size="sm" onClick={openAddSection}>
                        <Plus className="mr-1 h-3 w-3" />
                        Pridať
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {sections.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        Žiadne sekcie. Pridajte model a rozsah strán.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {sections.map((s) => (
                          <div
                            key={s.id}
                            className="flex items-center justify-between p-2 rounded border border-border text-sm"
                          >
                            <div>
                              <span className="font-medium">{s.model_key}</span>
                              <span className="text-muted-foreground ml-2">
                                str. {s.start_page + 1}–{s.end_page + 1}
                              </span>
                            </div>
                            <div className="flex gap-1">
                              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditSection(s)}>
                                <Pencil className="h-3 w-3" />
                              </Button>
                              <Button
                                variant="ghost" size="icon" className="h-7 w-7"
                                onClick={() => {
                                  if (confirm("Zmazať túto sekciu?")) deleteSection.mutate(s.id);
                                }}
                              >
                                <Trash2 className="h-3 w-3 text-destructive" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Page overview */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Prehľad strán</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-5 gap-1">
                      {pages.map((p, i) => {
                        const pt = (p as any).page_type || "diagram";
                        const nr = (p as any).needs_review;
                        return (
                          <button
                            key={p.id}
                            onClick={() => {
                              if (showNeedsReviewOnly) {
                                const idx = filteredPages.findIndex(fp => fp.id === p.id);
                                if (idx >= 0) setCurrentPageIndex(idx);
                              } else {
                                setCurrentPageIndex(i);
                              }
                            }}
                            className={`p-1 text-xs rounded border text-center transition-colors relative ${
                              currentPage?.id === p.id
                                ? "bg-primary text-primary-foreground border-primary"
                                : pt === "parts_table"
                                ? "bg-accent border-accent text-accent-foreground"
                                : pt === "index"
                                ? "bg-secondary border-secondary text-secondary-foreground"
                                : "border-border hover:bg-muted"
                            }`}
                          >
                            {i + 1}
                            {nr && (
                              <span className="absolute -top-1 -right-1 w-2 h-2 bg-destructive rounded-full" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-2 flex gap-3 text-xs text-muted-foreground flex-wrap">
                      <span className="flex items-center gap-1">
                        <div className="w-3 h-3 rounded bg-primary" /> Aktuálna
                      </span>
                      <span className="flex items-center gap-1">
                        <div className="w-3 h-3 rounded bg-accent" /> Parts
                      </span>
                      <span className="flex items-center gap-1">
                        <div className="w-3 h-3 rounded bg-secondary" /> Index
                      </span>
                      <span className="flex items-center gap-1">
                        <div className="w-2 h-2 rounded-full bg-destructive" /> Kontrola
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* Tab: Model Index */}
          <TabsContent value="models">
            <Card>
              <CardHeader>
                <CardTitle>Index modelov (z PDF)</CardTitle>
              </CardHeader>
              <CardContent>
                {modelIndex.length === 0 ? (
                  <p className="text-muted-foreground">Žiadne modely. Preprocesujte dokument.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Model</TableHead>
                        <TableHead>Verzia</TableHead>
                        <TableHead>SN Start</TableHead>
                        <TableHead>SN End</TableHead>
                        <TableHead>Rok</TableHead>
                        <TableHead className="w-16"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {modelIndex.map((m: any) => (
                        <TableRow key={m.id}>
                          <TableCell className="font-medium">{m.model}</TableCell>
                          <TableCell>{m.version || "—"}</TableCell>
                          <TableCell>{m.sn_start || "—"}</TableCell>
                          <TableCell>{m.sn_end || "—"}</TableCell>
                          <TableCell>{m.year || "—"}</TableCell>
                          <TableCell>
                            <Button
                              variant="ghost" size="icon" className="h-7 w-7"
                              onClick={() => {
                                if (confirm("Zmazať model z indexu?")) deleteModelIndex.mutate(m.id);
                              }}
                            >
                              <Trash2 className="h-3 w-3 text-destructive" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab: Parts Catalog */}
          <TabsContent value="parts">
            <Card>
              <CardHeader>
                <CardTitle>Katalóg dielov (z PDF)</CardTitle>
              </CardHeader>
              <CardContent>
                {partsCatalog.length === 0 ? (
                  <p className="text-muted-foreground">Žiadne diely. Preprocesujte dokument.</p>
                ) : (
                  <div className="max-h-[600px] overflow-y-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Model</TableHead>
                          <TableHead>#</TableHead>
                          <TableHead>Part Number</TableHead>
                          <TableHead>Popis</TableHead>
                          <TableHead>Qty</TableHead>
                          <TableHead>Náhrada</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {partsCatalog.map((p: any) => (
                          <TableRow key={p.id}>
                            <TableCell className="text-xs">{p.model_key}</TableCell>
                            <TableCell className="font-medium">{p.article_number}</TableCell>
                            <TableCell className="text-xs">{p.part_number || "—"}</TableCell>
                            <TableCell className="text-xs max-w-[200px] truncate">{p.description || "—"}</TableCell>
                            <TableCell>{p.default_qty}</TableCell>
                            <TableCell className="text-xs">{p.replacement || "—"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Section dialog */}
      <Dialog open={sectionDialogOpen} onOpenChange={setSectionDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingSection ? "Upraviť sekciu" : "Nová model sekcia"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Model key</Label>
              <Input
                value={sectionForm.model_key}
                onChange={(e) => setSectionForm((f) => ({ ...f, model_key: e.target.value }))}
                placeholder="napr. LM1700E_A"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Od strany (0-based)</Label>
                <Input
                  type="number"
                  min={0}
                  max={pages.length - 1}
                  value={sectionForm.start_page}
                  onChange={(e) => setSectionForm((f) => ({ ...f, start_page: parseInt(e.target.value) || 0 }))}
                />
              </div>
              <div>
                <Label>Do strany (0-based)</Label>
                <Input
                  type="number"
                  min={0}
                  max={pages.length - 1}
                  value={sectionForm.end_page}
                  onChange={(e) => setSectionForm((f) => ({ ...f, end_page: parseInt(e.target.value) || 0 }))}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Zrušiť</Button>
            </DialogClose>
            <Button
              onClick={() => saveSection.mutate()}
              disabled={!sectionForm.model_key.trim() || saveSection.isPending}
            >
              {editingSection ? "Uložiť" : "Vytvoriť"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
