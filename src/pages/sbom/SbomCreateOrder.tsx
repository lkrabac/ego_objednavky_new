import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, ArrowRight, Check, Search } from "lucide-react";
import { PdfViewer } from "@/components/sbom/PdfViewer";
import { QuickAdd } from "@/components/sbom/QuickAdd";
import { PartsCatalogList } from "@/components/sbom/PartsCatalogList";
import { SbomCart } from "@/components/sbom/SbomCart";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { toast } from "sonner";
import type {
  SbomCategory,
  SbomDocument,
  SbomModelSection,
  SbomModelIndex,
  SbomCartItem,
} from "@/types/sbom";

const STEPS = ["Kategória", "Dokument & Model", "Diagram & Diely", "Zhrnutie"];

export default function SbomCreateOrder() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  // Step 1
  const [categories, setCategories] = useState<SbomCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<SbomCategory | null>(null);

  // Step 2
  const [documents, setDocuments] = useState<SbomDocument[]>([]);
  const [selectedDocument, setSelectedDocument] = useState<SbomDocument | null>(null);
  const [modelSections, setModelSections] = useState<SbomModelSection[]>([]);
  const [selectedSection, setSelectedSection] = useState<SbomModelSection | null>(null);
  const [modelIndex, setModelIndex] = useState<SbomModelIndex[]>([]);
  const [snLookup, setSnLookup] = useState("");
  const [snResult, setSnResult] = useState<string | null>(null);

  // Step 3
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [cartItems, setCartItems] = useState<SbomCartItem[]>([]);
  const [catalogFilterMode, setCatalogFilterMode] = useState<"current_page" | "all">("current_page");

  // Step 4
  const [note, setNote] = useState("");

  // Load categories
  useEffect(() => {
    supabase
      .from("sbom_categories")
      .select("*")
      .order("name")
      .then(({ data }) => setCategories((data as unknown as SbomCategory[]) || []));
  }, []);

  // Load documents when category selected
  useEffect(() => {
    if (!selectedCategory) return;
    supabase
      .from("sbom_documents")
      .select("*")
      .eq("category_id", selectedCategory.id)
      .eq("status", "ready")
      .order("title")
      .then(({ data }) => setDocuments((data as unknown as SbomDocument[]) || []));
  }, [selectedCategory]);

  // Load model sections + index when document selected
  useEffect(() => {
    if (!selectedDocument) return;
    Promise.all([
      supabase
        .from("sbom_model_sections")
        .select("*")
        .eq("document_id", selectedDocument.id)
        .order("start_page"),
      supabase
        .from("sbom_model_index")
        .select("*")
        .eq("document_id", selectedDocument.id)
        .order("model"),
    ]).then(([sectionsRes, indexRes]) => {
      setModelSections((sectionsRes.data as unknown as SbomModelSection[]) || []);
      setModelIndex((indexRes.data as unknown as SbomModelIndex[]) || []);
    });
  }, [selectedDocument]);

  // SN Lookup
  function handleSnLookup() {
    if (!snLookup.trim() || modelIndex.length === 0) return;
    const sn = snLookup.trim();
    const match = modelIndex.find((m) => {
      if (!m.sn_start || !m.sn_end) return false;
      return sn >= m.sn_start && sn <= m.sn_end;
    });
    if (match?.model) {
      setSnResult(match.model);
      // Auto-select matching section
      const section = modelSections.find(
        (s) => s.model_key.toLowerCase() === match.model!.toLowerCase()
      );
      if (section) setSelectedSection(section);
    } else {
      setSnResult(null);
      toast.info("Model pre zadané SN nebol nájdený");
    }
  }

  // Cart handlers
  const handleAddItem = useCallback((item: SbomCartItem) => {
    setCartItems((prev) => {
      const existing = prev.find((i) => i.article_number === item.article_number);
      if (existing) {
        return prev.map((i) =>
          i.article_number === item.article_number
            ? { ...i, quantity: i.quantity + item.quantity }
            : i
        );
      }
      return [...prev, item];
    });
  }, []);

  const handleUpdateQuantity = useCallback((articleNumber: string, delta: number) => {
    setCartItems((prev) =>
      prev.map((i) =>
        i.article_number === articleNumber
          ? { ...i, quantity: Math.max(1, i.quantity + delta) }
          : i
      )
    );
  }, []);

  const handleRemoveItem = useCallback((articleNumber: string) => {
    setCartItems((prev) => prev.filter((i) => i.article_number !== articleNumber));
  }, []);

  // Submit
  async function handleSubmit(asDraft: boolean) {
    if (!user || !selectedCategory || !selectedDocument || !selectedSection) return;

    setSaving(true);
    try {
      const status = asDraft ? "sbom_draft" : "sbom_prijate";

      const { data: order, error: orderError } = await supabase
        .from("sbom_orders")
        .insert({
          dealer_id: user.id,
          status,
          category_id: selectedCategory.id,
          document_id: selectedDocument.id,
          model_key: selectedSection.model_key,
          note: note || null,
        })
        .select()
        .single();

      if (orderError) throw orderError;

      const orderData = order as unknown as { id: string };

      // Insert items
      if (cartItems.length > 0) {
        const items = cartItems.map((item) => ({
          order_id: orderData.id,
          article_number: item.article_number,
          part_number: item.part_number,
          description: item.description,
          quantity: item.quantity,
          source_page_index: item.source_page_index,
        }));

        const { error: itemsError } = await supabase.from("sbom_order_items").insert(items);
        if (itemsError) throw itemsError;
      }

      // Status history
      await supabase.from("sbom_order_status_history").insert({
        order_id: orderData.id,
        old_status: null,
        new_status: status,
        changed_by: user.id,
      });

      // Notification (fire-and-forget)
      if (!asDraft) {
        supabase.functions.invoke("notify-sbom-order", {
          body: {
            orderNumber: (order as any).order_number,
            companyName: "",
            categoryName: selectedCategory.name,
            documentTitle: selectedDocument.title,
            modelKey: selectedSection.model_key,
            note: note || null,
            items: cartItems.map((i) => ({
              article_number: i.article_number,
              part_number: i.part_number,
              description: i.description,
              quantity: i.quantity,
            })),
          },
        }).catch(console.error);
      }

      toast.success(asDraft ? "Draft uložený" : "Objednávka odoslaná");
      navigate("/dealer/sbom");
    } catch (err: any) {
      console.error(err);
      toast.error("Chyba: " + (err.message || "Nepodarilo sa uložiť"));
    }
    setSaving(false);
  }

  // Get PDF URL
  function getPdfUrl() {
    if (!selectedDocument) return "";
    const { data } = supabase.storage
      .from("sbom-documents")
      .getPublicUrl(selectedDocument.storage_path);
    return data.publicUrl;
  }

  return (
    <AppLayout title="Nová SBOM objednávka">
      <div className="p-4 md:p-6 space-y-4">
        {/* Steps indicator */}
        <div className="flex items-center gap-2 mb-4">
          {STEPS.map((s, i) => (
            <div key={s} className="flex items-center gap-2">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 ${
                  i < step
                    ? "bg-success border-success text-success-foreground"
                    : i === step
                    ? "bg-primary border-primary text-primary-foreground"
                    : "bg-muted border-muted-foreground/30 text-muted-foreground"
                }`}
              >
                {i < step ? <Check className="h-3 w-3" /> : i + 1}
              </div>
              <span className={`text-sm hidden md:inline ${i === step ? "font-medium" : "text-muted-foreground"}`}>
                {s}
              </span>
              {i < STEPS.length - 1 && <div className="w-8 h-0.5 bg-muted-foreground/20" />}
            </div>
          ))}
        </div>

        {/* Step 1: Category */}
        {step === 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Vyberte kategóriu</h2>
            {categories.length === 0 ? (
              <p className="text-muted-foreground">Žiadne kategórie</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {categories.map((cat) => (
                  <Card
                    key={cat.id}
                    className={`cursor-pointer hover:border-primary transition-colors ${
                      selectedCategory?.id === cat.id ? "border-primary ring-2 ring-primary/20" : ""
                    }`}
                    onClick={() => {
                      setSelectedCategory(cat);
                      setSelectedDocument(null);
                      setSelectedSection(null);
                    }}
                  >
                    <CardHeader>
                      <CardTitle className="text-base">{cat.name}</CardTitle>
                    </CardHeader>
                    {cat.description && (
                      <CardContent>
                        <p className="text-sm text-muted-foreground">{cat.description}</p>
                      </CardContent>
                    )}
                  </Card>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <Button onClick={() => setStep(1)} disabled={!selectedCategory}>
                Ďalej <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: Document & Model */}
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Vyberte dokument a model</h2>

            {/* Document selection */}
            <div>
              <h3 className="text-sm font-medium mb-2">Dokumenty v kategórii "{selectedCategory?.name}"</h3>
              {documents.length === 0 ? (
                <p className="text-muted-foreground text-sm">Žiadne pripravené dokumenty</p>
              ) : (
                <div className="space-y-2">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      className={`p-3 rounded-md border cursor-pointer hover:bg-muted/50 transition-colors ${
                        selectedDocument?.id === doc.id ? "border-primary bg-primary/5" : ""
                      }`}
                      onClick={() => {
                        setSelectedDocument(doc);
                        setSelectedSection(null);
                        setSnResult(null);
                      }}
                    >
                      <span className="font-medium">{doc.title}</span>
                      <span className="ml-2 text-sm text-muted-foreground">{doc.file_name}</span>
                      {doc.page_count && (
                        <Badge variant="outline" className="ml-2">{doc.page_count} strán</Badge>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* SN Lookup */}
            {selectedDocument && modelIndex.length > 0 && (
              <div>
                <h3 className="text-sm font-medium mb-2">Vyhľadať model podľa SN (voliteľné)</h3>
                <div className="flex gap-2">
                  <Input
                    placeholder="Zadajte sériové číslo"
                    value={snLookup}
                    onChange={(e) => setSnLookup(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSnLookup()}
                    className="w-64"
                  />
                  <Button variant="outline" onClick={handleSnLookup}>
                    <Search className="h-4 w-4 mr-1" />
                    Hľadať
                  </Button>
                </div>
                {snResult && (
                  <p className="text-sm text-success mt-1">Nájdený model: <strong>{snResult}</strong></p>
                )}
              </div>
            )}

            {/* Model selection */}
            {selectedDocument && modelSections.length > 0 && (
              <div>
                <h3 className="text-sm font-medium mb-2">Vyberte model</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {modelSections.map((section) => (
                    <div
                      key={section.id}
                      className={`p-3 rounded-md border cursor-pointer hover:bg-muted/50 transition-colors ${
                        selectedSection?.id === section.id ? "border-primary bg-primary/5" : ""
                      }`}
                      onClick={() => setSelectedSection(section)}
                    >
                      <span className="font-mono font-medium">{section.model_key}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        strany {section.start_page + 1}–{section.end_page + 1}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedDocument && modelSections.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Dokument nemá definované modelové sekcie. Kontaktujte administrátora.
              </p>
            )}

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(0)}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Späť
              </Button>
              <Button
                onClick={() => {
                  if (selectedSection) {
                    setCurrentPageIndex(selectedSection.start_page);
                    setStep(2);
                  }
                }}
                disabled={!selectedSection}
              >
                Ďalej <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Diagram Browser + Cart */}
        {step === 2 && selectedDocument && selectedSection && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {selectedSection.model_key} — Diagram & Diely
              </h2>
              <Badge variant="outline">
                Strana {currentPageIndex + 1} / {selectedDocument.page_count || "?"}
              </Badge>
            </div>

            <ResizablePanelGroup direction="horizontal" className="min-h-[60vh] border rounded-md">
              <ResizablePanel defaultSize={70} minSize={50}>
                <div className="p-4 space-y-4 overflow-auto">
                  <PdfViewer
                    storageUrl={getPdfUrl()}
                    initialPage={selectedSection.start_page}
                    onPageChange={setCurrentPageIndex}
                    minPage={selectedSection.start_page}
                    maxPage={selectedSection.end_page}
                  />

                  <div className="border-t pt-4">
                    <h3 className="text-sm font-medium mb-2">Quick-Add</h3>
                    <QuickAdd
                      documentId={selectedDocument.id}
                      modelKey={selectedSection.model_key}
                      currentPageIndex={currentPageIndex}
                      onAddItem={handleAddItem}
                    />
                  </div>

                  <div className="border-t pt-4">
                    <h3 className="text-sm font-medium mb-2">Katalóg dielov</h3>
                    <PartsCatalogList
                      documentId={selectedDocument.id}
                      modelKey={selectedSection.model_key}
                      currentPageIndex={currentPageIndex}
                      onAddItem={handleAddItem}
                      filterMode={catalogFilterMode}
                      onFilterModeChange={setCatalogFilterMode}
                    />
                  </div>
                </div>
              </ResizablePanel>

              <ResizableHandle withHandle />

              <ResizablePanel defaultSize={30} minSize={20}>
                <div className="p-4 h-full">
                  <SbomCart
                    items={cartItems}
                    onUpdateQuantity={handleUpdateQuantity}
                    onRemoveItem={handleRemoveItem}
                  />
                </div>
              </ResizablePanel>
            </ResizablePanelGroup>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(1)}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Späť
              </Button>
              <Button onClick={() => setStep(3)} disabled={cartItems.length === 0}>
                Pokračovať na zhrnutie <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 4: Review & Submit */}
        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Zhrnutie objednávky</h2>

            <Card>
              <CardContent className="pt-6 space-y-3">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span className="text-muted-foreground">Kategória:</span>
                  <span className="font-medium">{selectedCategory?.name}</span>
                  <span className="text-muted-foreground">Dokument:</span>
                  <span className="font-medium">{selectedDocument?.title}</span>
                  <span className="text-muted-foreground">Model:</span>
                  <span className="font-mono font-medium">{selectedSection?.model_key}</span>
                  <span className="text-muted-foreground">Počet dielov:</span>
                  <span className="font-medium">{cartItems.length}</span>
                  <span className="text-muted-foreground">Celkom kusov:</span>
                  <span className="font-medium">
                    {cartItems.reduce((sum, i) => sum + i.quantity, 0)}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Položky</CardTitle>
              </CardHeader>
              <CardContent>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2">Článok</th>
                      <th className="text-left p-2">Part No.</th>
                      <th className="text-left p-2">Popis</th>
                      <th className="text-center p-2">Ks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cartItems.map((item) => (
                      <tr key={item.article_number} className="border-b">
                        <td className="p-2 font-mono">{item.article_number}</td>
                        <td className="p-2 text-muted-foreground">{item.part_number || "—"}</td>
                        <td className="p-2 text-muted-foreground">{item.description || "—"}</td>
                        <td className="p-2 text-center">{item.quantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <div>
              <label className="text-sm font-medium">Poznámka (voliteľné)</label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Poznámka k objednávke..."
                className="mt-1"
              />
            </div>

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(2)}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Späť
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => handleSubmit(true)} disabled={saving}>
                  Uložiť draft
                </Button>
                <Button onClick={() => handleSubmit(false)} disabled={saving}>
                  Odoslať objednávku
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
