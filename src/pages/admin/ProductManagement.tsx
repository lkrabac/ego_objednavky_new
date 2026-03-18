import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { CATEGORY_LABELS, DISPLAY_CATEGORY_LABELS, removeDiacritics, detectCategoryBySku, detectDisplayCategory } from "@/lib/constants";
import type { Database } from "@/integrations/supabase/types";
import { Pencil, Plus, Search, Trash2, Upload } from "lucide-react";

type Product = Database["public"]["Tables"]["products"]["Row"];
type ProductCategory = Database["public"]["Enums"]["product_category"];

export default function ProductManagement() {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Add product form
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<ProductCategory>("stroje");
  const [displayCategory, setDisplayCategory] = useState<string>("kosacky");
  const [price, setPrice] = useState("");

  // Auto-detect category when SKU or name changes
  function handleSkuChange(val: string) {
    setSku(val);
    setCategory(detectCategoryBySku(val, name));
    setDisplayCategory(detectDisplayCategory(val, name));
  }
  function handleNameChange(val: string) {
    setName(val);
    setCategory(detectCategoryBySku(sku, val));
    setDisplayCategory(detectDisplayCategory(sku, val));
  }

  // Edit product form
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [editSku, setEditSku] = useState("");
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState<ProductCategory>("stroje");
  const [editDisplayCategory, setEditDisplayCategory] = useState<string>("kosacky");
  const [editPrice, setEditPrice] = useState("");
  const [editActive, setEditActive] = useState(true);

  // XML import form
  const [feedUrl, setFeedUrl] = useState("https://feeds.litcommerce.com/ac9f8978e44ea1f85ec2f707bf996d253ccaab60f2f76ce9a7aa807b82d74bb6.xml");
  const [itemElement, setItemElement] = useState("SHOPITEM");
  const [skuElement, setSkuElement] = useState("ITEM_ID");
  const [nameElement, setNameElement] = useState("PRODUCTNAME");
  const [priceElement, setPriceElement] = useState("PRICE_VAT");
  const [categoryElement, setCategoryElement] = useState("CATEGORYTEXT");
  const [defaultCategory, setDefaultCategory] = useState<ProductCategory>("stroje");

  useEffect(() => {
    loadProducts();
  }, []);

  async function loadProducts() {
    const { data } = await supabase
      .from("products")
      .select("*")
      .order("category")
      .order("name");
    setProducts(data || []);
    setLoading(false);
  }

  async function addProduct() {
    if (!sku || !name || !price) return;
    const { data, error } = await supabase
      .from("products")
      .insert({ sku, name, category, display_category: displayCategory, retail_price_with_vat: parseFloat(price) })
      .select()
      .single();

    if (error) {
      toast({ title: "Chyba", description: error.message, variant: "destructive" });
    } else if (data) {
      setProducts([...products, data]);
      setSku(""); setName(""); setPrice("");
      setDialogOpen(false);
      toast({ title: "Produkt pridaný" });
    }
  }

  function openEdit(p: Product) {
    setEditProduct(p);
    setEditSku(p.sku);
    setEditName(p.name);
    setEditCategory(p.category);
    setEditDisplayCategory(p.display_category || "kosacky");
    setEditPrice(String(p.retail_price_with_vat));
    setEditActive(p.active);
    setEditDialogOpen(true);
  }

  async function saveEdit() {
    if (!editProduct || !editSku || !editName || !editPrice) return;
    const { error } = await supabase
      .from("products")
      .update({
        sku: editSku,
        name: editName,
        category: editCategory,
        display_category: editDisplayCategory,
        retail_price_with_vat: parseFloat(editPrice),
        active: editActive,
      })
      .eq("id", editProduct.id);

    if (error) {
      toast({ title: "Chyba", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Produkt aktualizovaný" });
      setEditDialogOpen(false);
      loadProducts();
    }
  }

  async function deleteProduct(id: string) {
    const { error } = await supabase.from("products").update({ active: false }).eq("id", id);
    if (error) {
      toast({ title: "Chyba", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Produkt deaktivovaný" });
      loadProducts();
    }
  }

  async function importFromXml() {
    if (!feedUrl) return;
    setImporting(true);
    try {
      const res = await supabase.functions.invoke("import-products-xml", {
        body: {
          feed_url: feedUrl,
          item_element: itemElement,
          sku_element: skuElement,
          name_element: nameElement,
          price_element: priceElement,
          category_element: categoryElement || null,
          default_category: defaultCategory,
        },
      });
      if (res.error || res.data?.error) {
        toast({ title: "Chyba importu", description: res.data?.error || res.error?.message, variant: "destructive" });
      } else {
        const d = res.data;
        toast({ title: "Import dokončený", description: `Celkom: ${d.total}, Pridaných: ${d.inserted}, Aktualizovaných: ${d.updated}, Chýb: ${d.errors}` });
        setImportDialogOpen(false);
        loadProducts();
      }
    } catch (e: any) {
      toast({ title: "Chyba", description: e.message, variant: "destructive" });
    } finally {
      setImporting(false);
    }
  }

  const filteredProducts = products.filter((p) => {
    if (!searchQuery) return true;
    const q = removeDiacritics(searchQuery);
    return removeDiacritics(p.name).includes(q) || removeDiacritics(p.sku).includes(q);
  });

  return (
    <AppLayout title="Správa produktov">
      <div className="max-w-4xl space-y-4">
        <div className="flex justify-between items-center gap-2 flex-wrap">
          <p className="text-sm text-muted-foreground">{products.length} produktov</p>
          <div className="flex gap-2">
            <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline"><Upload className="mr-2 h-4 w-4" />Importovať z XML</Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader><DialogTitle>Import produktov z XML feedu</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>URL XML feedu</Label><Input placeholder="https://example.com/feed.xml" value={feedUrl} onChange={(e) => setFeedUrl(e.target.value)} /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Element produktu</Label><Input value={itemElement} onChange={(e) => setItemElement(e.target.value)} /></div>
                    <div><Label>Element SKU</Label><Input value={skuElement} onChange={(e) => setSkuElement(e.target.value)} /></div>
                    <div><Label>Element názvu</Label><Input value={nameElement} onChange={(e) => setNameElement(e.target.value)} /></div>
                    <div><Label>Element ceny s DPH</Label><Input value={priceElement} onChange={(e) => setPriceElement(e.target.value)} /></div>
                  </div>
                  <div><Label>Element kategórie (voliteľné)</Label><Input value={categoryElement} onChange={(e) => setCategoryElement(e.target.value)} /></div>
                  <div>
                    <Label>Predvolená kategória</Label>
                    <Select value={defaultCategory} onValueChange={(v) => setDefaultCategory(v as ProductCategory)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                          <SelectItem key={k} value={k}>{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button onClick={importFromXml} disabled={importing || !feedUrl} className="w-full">
                    {importing ? "Importuje sa..." : "Spustiť import"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>

            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button><Plus className="mr-2 h-4 w-4" />Pridať produkt</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Nový produkt</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>SKU</Label><Input value={sku} onChange={(e) => handleSkuChange(e.target.value)} /></div>
                  <div><Label>Názov</Label><Input value={name} onChange={(e) => handleNameChange(e.target.value)} /></div>
                  <div>
                    <Label>Kategória</Label>
                    <Select value={category} onValueChange={(v) => setCategory(v as ProductCategory)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                          <SelectItem key={k} value={k}>{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Zobrazená kategória</Label>
                    <Select value={displayCategory} onValueChange={setDisplayCategory}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(DISPLAY_CATEGORY_LABELS).map(([k, v]) => (
                          <SelectItem key={k} value={k}>{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div><Label>Predajná cena s DPH (€)</Label><Input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
                  <Button onClick={addProduct} className="w-full">Pridať</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Hľadať podľa SKU alebo názvu..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        {/* Edit Dialog */}
        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Editovať produkt</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>SKU</Label><Input value={editSku} onChange={(e) => setEditSku(e.target.value)} /></div>
              <div><Label>Názov</Label><Input value={editName} onChange={(e) => setEditName(e.target.value)} /></div>
              <div>
                <Label>Kategória</Label>
                <Select value={editCategory} onValueChange={(v) => setEditCategory(v as ProductCategory)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                      <SelectItem key={k} value={k}>{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Zobrazená kategória</Label>
                <Select value={editDisplayCategory} onValueChange={setEditDisplayCategory}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(DISPLAY_CATEGORY_LABELS).map(([k, v]) => (
                      <SelectItem key={k} value={k}>{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Predajná cena s DPH (€)</Label><Input type="number" step="0.01" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} /></div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="editActive" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} className="h-4 w-4" />
                <Label htmlFor="editActive">Aktívny</Label>
              </div>
              <Button onClick={saveEdit} className="w-full">Uložiť zmeny</Button>
            </div>
          </DialogContent>
        </Dialog>

        {loading ? (
          <p className="text-muted-foreground">Načítavam...</p>
        ) : filteredProducts.length === 0 ? (
          <p className="text-muted-foreground">Žiadne produkty</p>
        ) : (
          <Card>
            <CardContent className="pt-4">
              <div className="space-y-2">
                {filteredProducts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between border-b pb-2 last:border-b-0 text-sm gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="font-mono text-xs text-muted-foreground mr-2">{p.sku}</span>
                      <span className={`font-medium ${!p.active ? "line-through text-muted-foreground" : ""}`}>{p.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="outline">{(p.display_category && DISPLAY_CATEGORY_LABELS[p.display_category]) || CATEGORY_LABELS[p.category]}</Badge>
                      {!p.active && <Badge variant="secondary">Neaktívny</Badge>}
                      <span className="font-medium w-[80px] text-right">{Number(p.retail_price_with_vat).toFixed(2)} €</span>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(p)}>
                        <Pencil className="h-3 w-3" />
                      </Button>
                      {p.active && (
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteProduct(p.id)}>
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppLayout>
  );
}
