import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { CATEGORY_LABELS } from "@/lib/constants";
import type { Database } from "@/integrations/supabase/types";
import { Plus } from "lucide-react";

type Product = Database["public"]["Tables"]["products"]["Row"];
type ProductCategory = Database["public"]["Enums"]["product_category"];

export default function ProductManagement() {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);

  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<ProductCategory>("stroje");
  const [price, setPrice] = useState("");

  useEffect(() => {
    supabase
      .from("products")
      .select("*")
      .order("category")
      .order("name")
      .then(({ data }) => {
        setProducts(data || []);
        setLoading(false);
      });
  }, []);

  async function addProduct() {
    if (!sku || !name || !price) return;
    const { data, error } = await supabase
      .from("products")
      .insert({
        sku,
        name,
        category,
        retail_price_with_vat: parseFloat(price),
      })
      .select()
      .single();

    if (error) {
      toast({ title: "Chyba", description: error.message, variant: "destructive" });
    } else if (data) {
      setProducts([...products, data]);
      setSku("");
      setName("");
      setPrice("");
      setDialogOpen(false);
      toast({ title: "Produkt pridaný" });
    }
  }

  return (
    <AppLayout title="Správa produktov">
      <div className="max-w-4xl space-y-4">
        <div className="flex justify-between items-center">
          <p className="text-sm text-muted-foreground">{products.length} produktov</p>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="mr-2 h-4 w-4" />Pridať produkt</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Nový produkt</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>SKU</Label><Input value={sku} onChange={(e) => setSku(e.target.value)} /></div>
                <div><Label>Názov</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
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
                <div><Label>Predajná cena s DPH (€)</Label><Input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
                <Button onClick={addProduct} className="w-full">Pridať</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {loading ? (
          <p className="text-muted-foreground">Načítavam...</p>
        ) : (
          <Card>
            <CardContent className="pt-4">
              <div className="space-y-2">
                {products.map((p) => (
                  <div key={p.id} className="flex items-center justify-between border-b pb-2 last:border-b-0 text-sm">
                    <div>
                      <span className="font-mono text-xs text-muted-foreground mr-2">{p.sku}</span>
                      <span className="font-medium">{p.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{CATEGORY_LABELS[p.category]}</Badge>
                      <span className="font-medium">{Number(p.retail_price_with_vat).toFixed(2)} €</span>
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
