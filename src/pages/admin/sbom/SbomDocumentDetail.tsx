import { useEffect, useState } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ArrowLeft, RefreshCw, Plus, Trash2, Save } from "lucide-react";
import { PdfViewer } from "@/components/sbom/PdfViewer";
import {
  SBOM_DOCUMENT_STATUS_LABELS,
  SBOM_DOCUMENT_STATUS_COLORS,
  SBOM_PAGE_TYPE_LABELS,
} from "@/lib/sbom-constants";
import { toast } from "sonner";
import type {
  SbomDocument,
  SbomPage,
  SbomModelSection,
  SbomModelIndex,
  SbomPartsCatalogItem,
  SbomPageType,
} from "@/types/sbom";

export default function SbomDocumentDetail() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const initialPage = parseInt(searchParams.get("page") || "0", 10);

  const [document, setDocument] = useState<SbomDocument | null>(null);
  const [pages, setPages] = useState<SbomPage[]>([]);
  const [sections, setSections] = useState<SbomModelSection[]>([]);
  const [modelIndex, setModelIndex] = useState<SbomModelIndex[]>([]);
  const [catalogItems, setCatalogItems] = useState<SbomPartsCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [reprocessing, setReprocessing] = useState(false);

  // Pages tab
  const [currentPage, setCurrentPage] = useState(initialPage);

  // Sections dialog
  const [sectionDialog, setSectionDialog] = useState(false);
  const [editSection, setEditSection] = useState<SbomModelSection | null>(null);
  const [sectionModelKey, setSectionModelKey] = useState("");
  const [sectionStartPage, setSectionStartPage] = useState(0);
  const [sectionEndPage, setSectionEndPage] = useState(0);

  // Catalog filter
  const [catalogModelFilter, setCatalogModelFilter] = useState<string>("");

  useEffect(() => {
    if (!id) return;
    loadAll();
  }, [id]);

  async function loadAll() {
    const [docRes, pagesRes, sectionsRes, indexRes, catalogRes] = await Promise.all([
      supabase.from("sbom_documents").select("*").eq("id", id!).single(),
      supabase.from("sbom_pages").select("*").eq("document_id", id!).order("page_index"),
      supabase.from("sbom_model_sections").select("*").eq("document_id", id!).order("start_page"),
      supabase.from("sbom_model_index").select("*").eq("document_id", id!).order("model"),
      supabase.from("sbom_parts_catalog_items").select("*").eq("document_id", id!).order("article_number"),
    ]);

    setDocument((docRes.data as unknown as SbomDocument) || null);
    setPages((pagesRes.data as unknown as SbomPage[]) || []);
    setSections((sectionsRes.data as unknown as SbomModelSection[]) || []);
    setModelIndex((indexRes.data as unknown as SbomModelIndex[]) || []);
    setCatalogItems((catalogRes.data as unknown as SbomPartsCatalogItem[]) || []);
    setLoading(false);
  }

  function getPdfUrl() {
    if (!document) return "";
    const { data } = supabase.storage
      .from("sbom-documents")
      .getPublicUrl(document.storage_path);
    return data.publicUrl;
  }

  async function handleReprocess() {
    if (!document) return;
    setReprocessing(true);
    try {
      await supabase
        .from("sbom_documents")
        .update({ status: "processing" })
        .eq("id", document.id);

      await supabase.functions.invoke("process-sbom-pdf", {
        body: { documentId: document.id },
      });

      toast.success("Reprocess spustený");
      setTimeout(loadAll, 3000);
    } catch (err) {
      toast.error("Chyba pri reprocesse");
    }
    setReprocessing(false);
  }

  // Page inline editing
  async function updatePage(pageId: string, updates: Partial<SbomPage>) {
    await supabase.from("sbom_pages").update(updates).eq("id", pageId);
    setPages((prev) => prev.map((p) => (p.id === pageId ? { ...p, ...updates } : p)));
    toast.success("Strana aktualizovaná");
  }

  // Section CRUD
  function openAddSection() {
    setEditSection(null);
    setSectionModelKey("");
    setSectionStartPage(0);
    setSectionEndPage(0);
    setSectionDialog(true);
  }

  function openEditSection(s: SbomModelSection) {
    setEditSection(s);
    setSectionModelKey(s.model_key);
    setSectionStartPage(s.start_page);
    setSectionEndPage(s.end_page);
    setSectionDialog(true);
  }

  async function saveSection() {
    if (!sectionModelKey.trim() || !id) return;

    if (editSection) {
      await supabase
        .from("sbom_model_sections")
        .update({
          model_key: sectionModelKey.trim(),
          start_page: sectionStartPage,
          end_page: sectionEndPage,
        })
        .eq("id", editSection.id);
    } else {
      await supabase.from("sbom_model_sections").insert({
        document_id: id,
        model_key: sectionModelKey.trim(),
        start_page: sectionStartPage,
        end_page: sectionEndPage,
      });
    }

    setSectionDialog(false);
    toast.success("Sekcia uložená");
    loadAll();
  }

  async function deleteSection(sectionId: string) {
    await supabase.from("sbom_model_sections").delete().eq("id", sectionId);
    toast.success("Sekcia zmazaná");
    loadAll();
  }

  async function deleteModelIndexEntry(entryId: string) {
    await supabase.from("sbom_model_index").delete().eq("id", entryId);
    setModelIndex((prev) => prev.filter((m) => m.id !== entryId));
    toast.success("Záznam zmazaný");
  }

  async function deleteCatalogItem(itemId: string) {
    await supabase.from("sbom_parts_catalog_items").delete().eq("id", itemId);
    setCatalogItems((prev) => prev.filter((c) => c.id !== itemId));
    toast.success("Položka zmazaná");
  }

  const filteredCatalog = catalogModelFilter
    ? catalogItems.filter((c) => c.model_key === catalogModelFilter)
    : catalogItems;

  if (loading) {
    return (
      <AppLayout title="SBOM Dokument">
        <div className="p-6 text-muted-foreground">Načítavanie...</div>
      </AppLayout>
    );
  }

  if (!document) {
    return (
      <AppLayout title="SBOM Dokument">
        <div className="p-6">Dokument nenájdený</div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title={document.title}>
      <div className="p-4 md:p-6 space-y-4">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Link to="/admin/sbom/categories">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold">{document.title}</h1>
            <div className="flex items-center gap-2 mt-1">
              <Badge className={SBOM_DOCUMENT_STATUS_COLORS[document.status]}>
                {SBOM_DOCUMENT_STATUS_LABELS[document.status]}
              </Badge>
              <span className="text-sm text-muted-foreground">
                {document.page_count} strán · {document.file_name}
              </span>
            </div>
          </div>
          <Button
            variant="outline"
            className="ml-auto"
            onClick={handleReprocess}
            disabled={reprocessing}
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${reprocessing ? "animate-spin" : ""}`} />
            Reprocess
          </Button>
        </div>

        {document.error_message && (
          <Card className="border-destructive">
            <CardContent className="pt-4">
              <p className="text-sm text-destructive">{document.error_message}</p>
            </CardContent>
          </Card>
        )}

        <Tabs defaultValue="pages">
          <TabsList>
            <TabsTrigger value="pages">Strany ({pages.length})</TabsTrigger>
            <TabsTrigger value="sections">Model sekcie ({sections.length})</TabsTrigger>
            <TabsTrigger value="index">Model Index ({modelIndex.length})</TabsTrigger>
            <TabsTrigger value="catalog">Parts katalóg ({catalogItems.length})</TabsTrigger>
          </TabsList>

          {/* Tab: Pages */}
          <TabsContent value="pages" className="space-y-4">
            <PdfViewer
              storageUrl={getPdfUrl()}
              initialPage={initialPage}
              onPageChange={setCurrentPage}
              totalPages={document.page_count || undefined}
            />

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Prehľad strán</CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="max-h-64">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-background">
                      <tr className="border-b">
                        <th className="text-left p-2">#</th>
                        <th className="text-left p-2">Typ</th>
                        <th className="text-left p-2">Diagram kód</th>
                        <th className="text-left p-2">Model sekcia</th>
                        <th className="p-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {pages.map((page) => (
                        <tr
                          key={page.id}
                          className={`border-b hover:bg-muted/50 cursor-pointer ${
                            page.page_index === currentPage ? "bg-primary/5" : ""
                          }`}
                          onClick={() => setCurrentPage(page.page_index)}
                        >
                          <td className="p-2">{page.page_index + 1}</td>
                          <td className="p-2">
                            <Select
                              value={page.page_type}
                              onValueChange={(v) =>
                                updatePage(page.id, { page_type: v as SbomPageType })
                              }
                            >
                              <SelectTrigger className="h-7 w-32 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {(["diagram", "parts_table", "intro", "unknown"] as SbomPageType[]).map(
                                  (t) => (
                                    <SelectItem key={t} value={t}>
                                      {SBOM_PAGE_TYPE_LABELS[t]}
                                    </SelectItem>
                                  )
                                )}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="p-2">
                            <Input
                              className="h-7 w-24 text-xs"
                              defaultValue={page.diagram_code || ""}
                              onBlur={(e) => {
                                const val = e.target.value.trim() || null;
                                if (val !== page.diagram_code) {
                                  updatePage(page.id, { diagram_code: val } as any);
                                }
                              }}
                              onClick={(e) => e.stopPropagation()}
                            />
                          </td>
                          <td className="p-2">
                            <Select
                              value={page.model_section_id || "none"}
                              onValueChange={(v) =>
                                updatePage(page.id, {
                                  model_section_id: v === "none" ? null : v,
                                } as any)
                              }
                            >
                              <SelectTrigger className="h-7 w-40 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">—</SelectItem>
                                {sections.map((s) => (
                                  <SelectItem key={s.id} value={s.id}>
                                    {s.model_key}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="p-2">
                            <Badge
                              variant="outline"
                              className={
                                page.page_type === "diagram"
                                  ? "border-blue-400 text-blue-600"
                                  : page.page_type === "parts_table"
                                  ? "border-green-400 text-green-600"
                                  : ""
                              }
                            >
                              {SBOM_PAGE_TYPE_LABELS[page.page_type]}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab: Model Sections */}
          <TabsContent value="sections" className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={openAddSection}>
                <Plus className="mr-2 h-4 w-4" /> Pridať sekciu
              </Button>
            </div>

            <Card>
              <CardContent className="pt-6">
                {sections.length === 0 ? (
                  <p className="text-muted-foreground text-sm">Žiadne model sekcie</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left p-2">Model Key</th>
                        <th className="text-center p-2">Od strany</th>
                        <th className="text-center p-2">Do strany</th>
                        <th className="p-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {sections.map((s) => (
                        <tr key={s.id} className="border-b hover:bg-muted/50">
                          <td className="p-2 font-mono font-medium">{s.model_key}</td>
                          <td className="p-2 text-center">{s.start_page + 1}</td>
                          <td className="p-2 text-center">{s.end_page + 1}</td>
                          <td className="p-2">
                            <div className="flex gap-1 justify-end">
                              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditSection(s)}>
                                <Save className="h-3 w-3" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteSection(s.id)}>
                                <Trash2 className="h-3 w-3 text-destructive" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab: Model Index */}
          <TabsContent value="index">
            <Card>
              <CardContent className="pt-6">
                {modelIndex.length === 0 ? (
                  <p className="text-muted-foreground text-sm">Žiadne záznamy v model indexe</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left p-2">Model</th>
                        <th className="text-left p-2">Version</th>
                        <th className="text-left p-2">SN Start</th>
                        <th className="text-left p-2">SN End</th>
                        <th className="text-left p-2">Year</th>
                        <th className="p-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {modelIndex.map((m) => (
                        <tr key={m.id} className="border-b hover:bg-muted/50">
                          <td className="p-2 font-mono">{m.model || "—"}</td>
                          <td className="p-2">{m.version || "—"}</td>
                          <td className="p-2">{m.sn_start || "—"}</td>
                          <td className="p-2">{m.sn_end || "—"}</td>
                          <td className="p-2">{m.year || "—"}</td>
                          <td className="p-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => deleteModelIndexEntry(m.id)}
                            >
                              <Trash2 className="h-3 w-3 text-destructive" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab: Parts Catalog */}
          <TabsContent value="catalog" className="space-y-4">
            <div className="flex items-center gap-2">
              <Select
                value={catalogModelFilter || "all"}
                onValueChange={(v) => setCatalogModelFilter(v === "all" ? "" : v)}
              >
                <SelectTrigger className="w-56">
                  <SelectValue placeholder="Všetky modely" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Všetky modely</SelectItem>
                  {sections.map((s) => (
                    <SelectItem key={s.id} value={s.model_key}>
                      {s.model_key}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-sm text-muted-foreground">{filteredCatalog.length} položiek</span>
            </div>

            <Card>
              <CardContent className="pt-6">
                <ScrollArea className="max-h-96">
                  {filteredCatalog.length === 0 ? (
                    <p className="text-muted-foreground text-sm">Žiadne položky</p>
                  ) : (
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-background">
                        <tr className="border-b">
                          <th className="text-left p-2">Článok</th>
                          <th className="text-left p-2">Part No.</th>
                          <th className="text-left p-2">Popis</th>
                          <th className="text-center p-2">Ks</th>
                          <th className="text-center p-2">Strana</th>
                          <th className="text-left p-2">Model</th>
                          <th className="p-2" />
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCatalog.map((item) => (
                          <tr key={item.id} className="border-b hover:bg-muted/50">
                            <td className="p-2 font-mono">{item.article_number}</td>
                            <td className="p-2 text-muted-foreground">{item.part_number || "—"}</td>
                            <td className="p-2 text-muted-foreground truncate max-w-48">
                              {item.description || "—"}
                            </td>
                            <td className="p-2 text-center">{item.default_qty}</td>
                            <td className="p-2 text-center">
                              {item.source_page_index !== null ? item.source_page_index + 1 : "—"}
                            </td>
                            <td className="p-2 font-mono text-xs">{item.model_key}</td>
                            <td className="p-2">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => deleteCatalogItem(item.id)}
                              >
                                <Trash2 className="h-3 w-3 text-destructive" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Section dialog */}
        <Dialog open={sectionDialog} onOpenChange={setSectionDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editSection ? "Upraviť sekciu" : "Nová model sekcia"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium">Model Key</label>
                <Input
                  value={sectionModelKey}
                  onChange={(e) => setSectionModelKey(e.target.value)}
                  placeholder="napr. LM1700E_A"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium">Od strany (0-based)</label>
                  <Input
                    type="number"
                    value={sectionStartPage}
                    onChange={(e) => setSectionStartPage(parseInt(e.target.value) || 0)}
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Do strany (0-based)</label>
                  <Input
                    type="number"
                    value={sectionEndPage}
                    onChange={(e) => setSectionEndPage(parseInt(e.target.value) || 0)}
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setSectionDialog(false)}>Zrušiť</Button>
              <Button onClick={saveSection} disabled={!sectionModelKey.trim()}>Uložiť</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AppLayout>
  );
}
