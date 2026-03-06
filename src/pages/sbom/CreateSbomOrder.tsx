import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, ArrowRight, ShoppingCart, Trash2, Plus, Minus, ChevronLeft, ChevronRight, Send, Search } from "lucide-react";
import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { DiagramHotspotViewer } from "@/components/sbom/DiagramHotspotViewer";

interface CartItem {
  article_number: string;
  qty: number;
  diagram_code: string | null;
  page_index: number | null;
  description?: string;
  part_number?: string;
}

type WizardStep = "category" | "model" | "diagram" | "review";

export default function CreateSbomOrder() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [step, setStep] = useState<WizardStep>("category");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(null);
  const [selectedModelKey, setSelectedModelKey] = useState<string | null>(null);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [note, setNote] = useState("");
  const [snSearch, setSnSearch] = useState("");

  // Hotspot click popup
  const [hotspotPopup, setHotspotPopup] = useState(false);
  const [popupArticle, setPopupArticle] = useState("");
  const [popupQty, setPopupQty] = useState(1);
  const [popupDiagramCode, setPopupDiagramCode] = useState<string | null>(null);
  const [popupPageIndex, setPopupPageIndex] = useState<number | null>(null);
  const [popupDescription, setPopupDescription] = useState("");
  const [popupPartNumber, setPopupPartNumber] = useState("");

  // Fetch categories
  const { data: categories = [] } = useQuery({
    queryKey: ["sbom-categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("sbom_categories").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });

  // Fetch documents for selected category
  const { data: documents = [] } = useQuery({
    queryKey: ["sbom-documents-cat", selectedCategoryId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_documents")
        .select("*")
        .eq("category_id", selectedCategoryId!)
        .eq("status", "ready")
        .order("uploaded_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCategoryId,
  });

  // Fetch model index for selected document
  const { data: modelIndex = [] } = useQuery({
    queryKey: ["sbom-model-index", selectedDocumentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_model_index")
        .select("*")
        .eq("document_id", selectedDocumentId!)
        .order("model");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedDocumentId,
  });

  // Fetch model sections for selected document
  const { data: sections = [] } = useQuery({
    queryKey: ["sbom-sections", selectedDocumentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_model_sections")
        .select("*")
        .eq("document_id", selectedDocumentId!)
        .order("start_page");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedDocumentId,
  });

  // Fetch pages for selected document
  const { data: allPages = [] } = useQuery({
    queryKey: ["sbom-pages", selectedDocumentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_diagram_pages")
        .select("*")
        .eq("document_id", selectedDocumentId!)
        .order("page_index");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedDocumentId,
  });

  // Fetch parts catalog for selected document
  const { data: partsCatalog = [] } = useQuery({
    queryKey: ["sbom-parts-catalog", selectedDocumentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_parts_catalog_items")
        .select("*")
        .eq("document_id", selectedDocumentId!);
      if (error) throw error;
      return data;
    },
    enabled: !!selectedDocumentId,
  });

  // Filter pages by selected model (diagram pages only)
  const selectedSection = sections.find((s) => s.model_key === selectedModelKey);
  const pages = selectedSection
    ? allPages.filter(
        (p) =>
          p.page_index >= selectedSection.start_page &&
          p.page_index <= selectedSection.end_page &&
          ((p as any).page_type === "diagram" || (p as any).page_type === "intro" || !(p as any).page_type)
      )
    : allPages.filter(p => (p as any).page_type === "diagram" || !(p as any).page_type);

  const currentPage = pages[currentPageIndex];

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

  // PDF URL
  const selectedDoc = documents.find((d) => d.id === selectedDocumentId);
  const pdfUrl = selectedDoc
    ? supabase.storage.from("sbom-documents").getPublicUrl(selectedDoc.storage_path).data.publicUrl
    : null;

  // SN-based model filtering
  const filteredModelIndex = useMemo(() => {
    if (!snSearch.trim()) return modelIndex;
    const sn = parseInt(snSearch.trim());
    if (isNaN(sn)) return modelIndex;
    return modelIndex.filter((m: any) => {
      const start = parseInt(m.sn_start);
      const end = parseInt(m.sn_end);
      if (isNaN(start) || isNaN(end)) return true;
      return sn >= start && sn <= end;
    });
  }, [modelIndex, snSearch]);

  // Cart helpers
  const addToCart = () => {
    if (!popupArticle.trim()) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.article_number === popupArticle.trim());
      if (existing) {
        return prev.map((i) =>
          i.article_number === popupArticle.trim() ? { ...i, qty: i.qty + popupQty } : i
        );
      }
      return [
        ...prev,
        {
          article_number: popupArticle.trim(),
          qty: popupQty,
          diagram_code: popupDiagramCode,
          page_index: popupPageIndex,
          description: popupDescription || undefined,
          part_number: popupPartNumber || undefined,
        },
      ];
    });
    setHotspotPopup(false);
    toast.success(`${popupArticle.trim()} pridané do košíka`);
  };

  const removeFromCart = (article: string) => {
    setCart((prev) => prev.filter((i) => i.article_number !== article));
  };

  const updateCartQty = (article: string, qty: number) => {
    if (qty < 1) return;
    setCart((prev) => prev.map((i) => (i.article_number === article ? { ...i, qty } : i)));
  };

  // Handle hotspot click — lookup parts catalog
  const handleHotspotClick = (hs: any) => {
    const normalizedArticle = String(hs.article_number).replace(/\s+/g, "").replace(/–/g, "-");
    
    // Lookup in parts catalog
    const catalogMatch = partsCatalog.find(
      (p: any) => p.article_number === normalizedArticle && (!selectedModelKey || p.model_key === selectedModelKey)
    );

    setPopupArticle(normalizedArticle);
    setPopupQty(catalogMatch?.default_qty || 1);
    setPopupDescription(catalogMatch?.description || "");
    setPopupPartNumber(catalogMatch?.part_number || "");
    setPopupDiagramCode(currentPage?.diagram_code || null);
    setPopupPageIndex(currentPage?.page_index ?? null);
    setHotspotPopup(true);
  };

  // Submit order
  const submitOrder = useMutation({
    mutationFn: async () => {
      if (cart.length === 0) throw new Error("Košík je prázdny");

      // Create order
      const { data: order, error: orderError } = await supabase
        .from("sbom_orders")
        .insert({
          dealer_id: user!.id,
          category_id: selectedCategoryId,
          model_key: selectedModelKey,
          status: "prijate" as any,
          note: note || null,
          order_number: "",
        })
        .select()
        .single();

      if (orderError) throw orderError;

      // Insert items
      const items = cart.map((item) => ({
        sbom_order_id: order.id,
        article_number: item.article_number,
        qty: item.qty,
        diagram_code: item.diagram_code,
        page_index: item.page_index,
      }));

      const { error: itemsError } = await supabase.from("sbom_order_items").insert(items);
      if (itemsError) throw itemsError;

      // Insert status history
      await supabase.from("sbom_order_status_history").insert({
        sbom_order_id: order.id,
        new_status: "prijate" as any,
        changed_by: user!.id,
      });

      // Send email notification
      supabase.functions.invoke("notify-sbom-order", {
        body: {
          orderNumber: order.order_number,
          companyName: "Dealer",
          modelKey: selectedModelKey,
          categoryName: categories.find((c) => c.id === selectedCategoryId)?.name,
          items: cart.map((i) => ({ article_number: i.article_number, qty: i.qty })),
        },
      }).catch(console.error);

      return order;
    },
    onSuccess: (order) => {
      toast.success("Objednávka odoslaná");
      navigate(`/dealer/sbom/orders/${order.id}`);
    },
    onError: (err: any) => toast.error(err.message),
  });

  // Step navigation helpers
  const goToModel = () => {
    if (documents.length === 1) {
      setSelectedDocumentId(documents[0].id);
    }
    setStep("model");
    setCurrentPageIndex(0);
  };

  const selectedCategoryName = categories.find((c) => c.id === selectedCategoryId)?.name;

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate("/dealer/sbom")}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <h1 className="text-2xl font-bold">Nová objednávka dielov</h1>
          </div>
          <Button variant="outline" className="relative" onClick={() => setCartOpen(true)}>
            <ShoppingCart className="h-4 w-4 mr-2" />
            Košík
            {cart.length > 0 && (
              <Badge className="absolute -top-2 -right-2 h-5 w-5 flex items-center justify-center p-0 text-[10px]">
                {cart.length}
              </Badge>
            )}
          </Button>
        </div>

        {/* Step indicator */}
        <div className="flex items-center gap-2 text-sm">
          {(["category", "model", "diagram", "review"] as WizardStep[]).map((s, i) => (
            <div key={s} className="flex items-center gap-2">
              {i > 0 && <ArrowRight className="h-3 w-3 text-muted-foreground" />}
              <span
                className={`px-2 py-1 rounded ${
                  step === s ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                {s === "category" && "Kategória"}
                {s === "model" && "Model"}
                {s === "diagram" && "Diagramy"}
                {s === "review" && "Odoslanie"}
              </span>
            </div>
          ))}
        </div>

        {/* Step: Category */}
        {step === "category" && (
          <Card>
            <CardHeader>
              <CardTitle>Vyberte kategóriu</CardTitle>
            </CardHeader>
            <CardContent>
              {categories.length === 0 ? (
                <p className="text-muted-foreground">Žiadne kategórie nie sú k dispozícii.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      className={`p-4 rounded-lg border text-left transition-colors ${
                        selectedCategoryId === cat.id
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-primary/50"
                      }`}
                      onClick={() => setSelectedCategoryId(cat.id)}
                    >
                      <span className="font-medium">{cat.name}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="flex justify-end mt-4">
                <Button disabled={!selectedCategoryId} onClick={goToModel}>
                  Ďalej <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step: Model — now uses model index with SN lookup */}
        {step === "model" && (
          <Card>
            <CardHeader>
              <CardTitle>Vyberte model</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {documents.length > 1 && (
                <div>
                  <Label>Dokument</Label>
                  <Select
                    value={selectedDocumentId || ""}
                    onValueChange={(v) => { setSelectedDocumentId(v); setSelectedModelKey(null); }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Vyberte dokument" />
                    </SelectTrigger>
                    <SelectContent>
                      {documents.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.filename}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {selectedDocumentId && (
                <>
                  {/* SN Search */}
                  <div>
                    <Label>Vyhľadať podľa sériového čísla (voliteľné)</Label>
                    <div className="flex gap-2 mt-1">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          value={snSearch}
                          onChange={(e) => setSnSearch(e.target.value)}
                          placeholder="Zadajte SN pre odporučenie modelu..."
                          className="pl-9"
                        />
                      </div>
                      {snSearch && (
                        <Button variant="ghost" size="sm" onClick={() => setSnSearch("")}>
                          Vyčistiť
                        </Button>
                      )}
                    </div>
                    {snSearch && filteredModelIndex.length === 0 && (
                      <p className="text-sm text-destructive mt-1">Žiadny model pre toto SN</p>
                    )}
                    {snSearch && filteredModelIndex.length > 0 && filteredModelIndex.length < modelIndex.length && (
                      <p className="text-sm text-muted-foreground mt-1">
                        Odporúčané modely: {filteredModelIndex.length} z {modelIndex.length}
                      </p>
                    )}
                  </div>

                  {/* Model index list */}
                  {modelIndex.length > 0 ? (
                    <div>
                      <Label>Model z indexu</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2 max-h-[400px] overflow-y-auto">
                        {(snSearch ? filteredModelIndex : modelIndex).map((m: any) => {
                          const modelKey = `${m.model}${m.version ? `_${m.version}` : ""}`;
                          const matchingSection = sections.find(s => s.model_key === modelKey);
                          return (
                            <button
                              key={m.id}
                              className={`p-3 rounded-lg border text-left transition-colors ${
                                selectedModelKey === modelKey
                                  ? "border-primary bg-primary/5"
                                  : "border-border hover:border-primary/50"
                              } ${!matchingSection ? "opacity-60" : ""}`}
                              onClick={() => {
                                setSelectedModelKey(modelKey);
                              }}
                            >
                              <span className="font-medium">{m.model}</span>
                              {m.version && <span className="text-muted-foreground ml-1">v{m.version}</span>}
                              <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                                {m.year && <span className="block">Rok: {m.year}</span>}
                                {m.sn_start && (
                                  <span className="block">SN: {m.sn_start} – {m.sn_end || "?"}</span>
                                )}
                                {matchingSection && (
                                  <span className="block">Strany {matchingSection.start_page + 1}–{matchingSection.end_page + 1}</span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : sections.length > 0 ? (
                    /* Fallback to model sections if no index */
                    <div>
                      <Label>Model</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mt-2">
                        {sections.map((s) => (
                          <button
                            key={s.id}
                            className={`p-3 rounded-lg border text-left transition-colors ${
                              selectedModelKey === s.model_key
                                ? "border-primary bg-primary/5"
                                : "border-border hover:border-primary/50"
                            }`}
                            onClick={() => setSelectedModelKey(s.model_key)}
                          >
                            <span className="font-medium">{s.model_key}</span>
                            <span className="block text-xs text-muted-foreground mt-1">
                              Strany {s.start_page + 1}–{s.end_page + 1}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">
                      Žiadne modely v tomto dokumente. Môžete prehliadať všetky strany.
                    </p>
                  )}
                </>
              )}

              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setStep("category")}>
                  <ArrowLeft className="mr-2 h-4 w-4" /> Späť
                </Button>
                <Button
                  disabled={!selectedDocumentId}
                  onClick={() => { setStep("diagram"); setCurrentPageIndex(0); }}
                >
                  Prehliadať diagramy <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step: Diagram browser */}
        {step === "diagram" && pdfUrl && (
          <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
            <div className="xl:col-span-3 space-y-3">
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">
                      {selectedModelKey || selectedCategoryName} — Strana {currentPageIndex + 1} z {pages.length}
                      {currentPage?.diagram_code && (
                        <Badge variant="secondary" className="ml-2">
                          Diagram {currentPage.diagram_code}
                        </Badge>
                      )}
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline" size="icon"
                        disabled={currentPageIndex === 0}
                        onClick={() => setCurrentPageIndex((p) => p - 1)}
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <span className="text-sm w-16 text-center">
                        {currentPageIndex + 1} / {pages.length}
                      </span>
                      <Button
                        variant="outline" size="icon"
                        disabled={currentPageIndex >= pages.length - 1}
                        onClick={() => setCurrentPageIndex((p) => p + 1)}
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {currentPage && (
                    <DiagramHotspotViewer
                      pdfUrl={pdfUrl}
                      pageIndex={currentPage.page_index}
                      hotspots={hotspots}
                      partsCatalog={partsCatalog}
                      modelKey={selectedModelKey}
                      onHotspotClick={handleHotspotClick}
                    />
                  )}
                </CardContent>
              </Card>

              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setStep("model")}>
                  <ArrowLeft className="mr-2 h-4 w-4" /> Späť
                </Button>
                <Button onClick={() => setStep("review")} disabled={cart.length === 0}>
                  Pokračovať na odoslanie <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Cart sidebar */}
            <div className="space-y-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <ShoppingCart className="h-4 w-4" />
                    Košík ({cart.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {cart.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Kliknite na hotspot na diagrame pre pridanie dielu.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-96 overflow-y-auto">
                      {cart.map((item) => (
                        <div
                          key={item.article_number}
                          className="flex items-center justify-between p-2 rounded border border-border text-sm"
                        >
                          <div>
                            <span className="font-medium">{item.article_number}</span>
                            {item.description && (
                              <span className="block text-xs text-muted-foreground truncate max-w-[120px]">
                                {item.description}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost" size="icon" className="h-6 w-6"
                              onClick={() => updateCartQty(item.article_number, item.qty - 1)}
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <span className="w-6 text-center">{item.qty}</span>
                            <Button
                              variant="ghost" size="icon" className="h-6 w-6"
                              onClick={() => updateCartQty(item.article_number, item.qty + 1)}
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="ghost" size="icon" className="h-6 w-6"
                              onClick={() => removeFromCart(item.article_number)}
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
            </div>
          </div>
        )}

        {/* Step: Review & submit */}
        {step === "review" && (
          <Card>
            <CardHeader>
              <CardTitle>Odoslanie objednávky</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground">Kategória:</span>{" "}
                  <span className="font-medium">{selectedCategoryName || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Model:</span>{" "}
                  <span className="font-medium">{selectedModelKey || "všetky"}</span>
                </div>
              </div>

              <div>
                <Label>Poznámka (voliteľné)</Label>
                <Textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Doplňujúce informácie k objednávke..."
                  rows={3}
                />
              </div>

              <div>
                <h3 className="font-medium mb-2">Položky ({cart.length})</h3>
                <div className="space-y-1">
                  {cart.map((item) => (
                    <div
                      key={item.article_number}
                      className="flex items-center justify-between p-2 rounded border border-border text-sm"
                    >
                      <div>
                        <span className="font-medium">{item.article_number}</span>
                        {item.description && (
                          <span className="text-xs text-muted-foreground ml-2">{item.description}</span>
                        )}
                        {item.part_number && (
                          <span className="text-xs text-muted-foreground ml-1">[{item.part_number}]</span>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        {item.diagram_code && (
                          <span className="text-xs text-muted-foreground">Diagram {item.diagram_code}</span>
                        )}
                        <span>×{item.qty}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setStep("diagram")}>
                  <ArrowLeft className="mr-2 h-4 w-4" /> Späť
                </Button>
                <Button
                  onClick={() => submitOrder.mutate()}
                  disabled={cart.length === 0 || submitOrder.isPending}
                >
                  <Send className="mr-2 h-4 w-4" />
                  {submitOrder.isPending ? "Odosiela sa..." : "Odoslať objednávku"}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Hotspot click popup — with parts catalog info */}
      <Dialog open={hotspotPopup} onOpenChange={setHotspotPopup}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pridať diel do objednávky</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Číslo dielu</Label>
              <Input value={popupArticle} readOnly className="bg-muted" />
            </div>
            {popupPartNumber && (
              <div>
                <Label>Part Number</Label>
                <Input value={popupPartNumber} readOnly className="bg-muted" />
              </div>
            )}
            {popupDescription && (
              <div>
                <Label>Popis</Label>
                <Input value={popupDescription} readOnly className="bg-muted" />
              </div>
            )}
            <div>
              <Label>Množstvo</Label>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline" size="icon"
                  onClick={() => setPopupQty((q) => Math.max(1, q - 1))}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <Input
                  type="number"
                  min={1}
                  value={popupQty}
                  onChange={(e) => setPopupQty(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-20 text-center"
                />
                <Button
                  variant="outline" size="icon"
                  onClick={() => setPopupQty((q) => q + 1)}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Zrušiť</Button>
            </DialogClose>
            <Button onClick={addToCart}>
              <ShoppingCart className="mr-2 h-4 w-4" />
              Pridať do košíka
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cart dialog */}
      <Dialog open={cartOpen} onOpenChange={setCartOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Košík ({cart.length} položiek)</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            {cart.length === 0 ? (
              <p className="text-muted-foreground">Košík je prázdny.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {cart.map((item) => (
                  <div
                    key={item.article_number}
                    className="flex items-center justify-between p-2 rounded border border-border text-sm"
                  >
                    <div>
                      <span className="font-medium">{item.article_number}</span>
                      {item.description && (
                        <span className="block text-xs text-muted-foreground">{item.description}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost" size="icon" className="h-6 w-6"
                        onClick={() => updateCartQty(item.article_number, item.qty - 1)}
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="w-6 text-center">{item.qty}</span>
                      <Button
                        variant="ghost" size="icon" className="h-6 w-6"
                        onClick={() => updateCartQty(item.article_number, item.qty + 1)}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost" size="icon" className="h-6 w-6"
                        onClick={() => removeFromCart(item.article_number)}
                      >
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Zavrieť</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
