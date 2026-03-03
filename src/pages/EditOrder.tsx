import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import {
  calculatePrices,
  PAYMENT_TERMS_LABELS,
  CATEGORY_LABELS,
  DEALER_EDITABLE_STATUSES,
  removeDiacritics,
} from "@/lib/constants";
import type { Database } from "@/integrations/supabase/types";
import { Textarea } from "@/components/ui/textarea";
import { Minus, Plus, Search, Trash2 } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

type Product = Database["public"]["Tables"]["products"]["Row"];
type PaymentTerms = Database["public"]["Enums"]["payment_terms"];
type DiscountRate = Database["public"]["Tables"]["discount_rates"]["Row"];
type Order = Database["public"]["Tables"]["orders"]["Row"];
type OrderItem = Database["public"]["Tables"]["order_items"]["Row"];

interface OrderLine {
  product: Product;
  quantity: number;
  discountPercent: number;
}

interface DeliveryAddress {
  id: string;
  label: string;
  street: string;
  city: string;
  zip: string;
  country: string;
  contact_person: string | null;
  phone: string | null;
  is_default: boolean;
}

export default function EditOrder() {
  const { id } = useParams<{ id: string }>();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [order, setOrder] = useState<Order | null>(null);
  const [paymentTerms, setPaymentTerms] = useState<PaymentTerms>("normal_21");
  const [products, setProducts] = useState<Product[]>([]);
  const [discountRates, setDiscountRates] = useState<DiscountRate[]>([]);
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");
  const [deliveryAddresses, setDeliveryAddresses] = useState<DeliveryAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [inventoryMap, setInventoryMap] = useState<Record<string, number>>({});
  const vatRate = 23;

  function getStockStatus(sku: string, orderedQty?: number) {
    const available = inventoryMap[sku] ?? 0;
    const qty = orderedQty !== undefined ? available - orderedQty : available;
    const effectiveQty = orderedQty !== undefined ? qty : available;

    if (orderedQty !== undefined && qty < 0) return { color: "bg-red-500", label: "Prekročený sklad", tooltip: "Objednávate viac kusov ako máme skladom. Znížte množstvo alebo nás kontaktujte." } as const;
    if (effectiveQty >= 3) return { color: "bg-green-500", label: "Skladom", tooltip: "Skladom, pripravené na dodanie." } as const;
    if (effectiveQty >= 1) return { color: "bg-yellow-500", label: "Obmedzená dostupnosť", tooltip: "Produkt je možné objednať, ale jeho dostupnosť je obmedzená. Dodanie potvrdíme po spracovaní objednávky. Pre viac info nás kontaktujte." } as const;
    return { color: "bg-red-500", label: "Vypredané", tooltip: "Vypredané. Kontaktujte nás pre informácie o dostupnosti." } as const;
  }

  useEffect(() => {
    if (!id) return;
    Promise.all([
      supabase.from("orders").select("*").eq("id", id).single(),
      supabase.from("order_items").select("*").eq("order_id", id),
      supabase.from("products").select("*").eq("active", true).order("name"),
      supabase.from("discount_rates").select("*"),
      supabase.from("delivery_addresses").select("*").order("created_at"),
      supabase.from("inventory_current").select("sku, quantity"),
    ]).then(([orderRes, itemsRes, prodRes, discRes, addrRes, invRes]) => {
      const fetchedOrder = orderRes.data;
      if (!fetchedOrder || !DEALER_EDITABLE_STATUSES.includes(fetchedOrder.status)) {
        navigate(`/dealer/orders/${id}`, { replace: true });
        return;
      }
      setOrder(fetchedOrder);
      setPaymentTerms(fetchedOrder.payment_terms);
      setNote(fetchedOrder.note || "");
      setProducts(prodRes.data || []);
      setDiscountRates(discRes.data || []);
      const addrs = (addrRes.data || []) as DeliveryAddress[];
      setDeliveryAddresses(addrs);
      setSelectedAddressId((fetchedOrder as any).delivery_address_id || "");

      const map: Record<string, number> = {};
      (invRes.data || []).forEach((row) => { map[row.sku] = row.quantity; });
      setInventoryMap(map);

      // Map existing items to lines
      const existingItems = itemsRes.data || [];
      const allProducts = prodRes.data || [];
      const mappedLines: OrderLine[] = existingItems.map((item) => {
        const prod = allProducts.find((p) => p.id === item.product_id);
        return {
          product: prod || {
            id: item.product_id || item.id,
            sku: item.sku_snapshot,
            name: item.name_snapshot,
            category: item.category_snapshot,
            retail_price_with_vat: Number(item.unit_price_with_vat),
            active: true,
            created_at: "",
            updated_at: "",
          },
          quantity: item.quantity,
          discountPercent: Number(item.discount_percent),
        };
      });
      setLines(mappedLines);
      setLoading(false);
    });
  }, [id, navigate]);

  function getDiscount(category: Product["category"]) {
    if (!profile) return 0;
    const rate = discountRates.find(
      (r) => r.discount_group === profile.discount_group && r.category === category
    );
    if (!rate) return 0;
    return paymentTerms === "fast_3" ? rate.fast_rate : rate.normal_rate;
  }

  function addProduct(product: Product) {
    const existing = lines.find((l) => l.product.id === product.id);
    if (existing) {
      const maxQty = inventoryMap[product.sku] ?? 0;
      if (existing.quantity >= maxQty) {
        toast({ title: "Nedostatok na sklade", description: `Maximálne množstvo pre ${product.name} je ${maxQty} ks.`, variant: "destructive" });
        return;
      }
      setLines(lines.map((l) =>
        l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l
      ));
    } else {
      setLines([...lines, {
        product,
        quantity: 1,
        discountPercent: getDiscount(product.category),
      }]);
    }
    setSearch("");
  }

  useEffect(() => {
    if (loading) return;
    setLines((prev) =>
      prev.map((l) => ({
        ...l,
        discountPercent: getDiscount(l.product.category),
      }))
    );
  }, [paymentTerms, discountRates, profile]);

  function updateQty(productId: string, delta: number) {
    setLines((prev) =>
      prev.map((l) => {
        if (l.product.id !== productId) return l;
        const newQty = l.quantity + delta;
        if (newQty < 1) return l;
        const maxQty = inventoryMap[l.product.sku] ?? 0;
        if (delta > 0 && newQty > maxQty) {
          toast({ title: "Nedostatok na sklade", description: `Maximálne množstvo pre ${l.product.name} je ${maxQty} ks.`, variant: "destructive" });
          return l;
        }
        return { ...l, quantity: newQty };
      })
    );
  }

  function removeLine(productId: string) {
    setLines((prev) => prev.filter((l) => l.product.id !== productId));
  }

  const filteredProducts = products.filter(
    (p) =>
      !lines.find((l) => l.product.id === p.id) &&
      (removeDiacritics(p.name).includes(removeDiacritics(search)) ||
        removeDiacritics(p.sku).includes(removeDiacritics(search)))
  );

  const summary = lines.reduce(
    (acc, l) => {
      const prices = calculatePrices(l.product.retail_price_with_vat, l.discountPercent, vatRate, l.quantity);
      return {
        totalWithVat: acc.totalWithVat + prices.totalWithVat,
        totalWithoutVat: acc.totalWithoutVat + prices.totalWithoutVat,
      };
    },
    { totalWithVat: 0, totalWithoutVat: 0 }
  );

  async function saveOrder(submit: boolean) {
    if (!user || !order || lines.length === 0) return;
    if (!selectedAddressId) {
      toast({ title: "Vyberte dodacie miesto", variant: "destructive" });
      return;
    }
    setSaving(true);

    try {
      const selectedAddr = deliveryAddresses.find((a) => a.id === selectedAddressId);
      const snapshot = selectedAddr
        ? {
            label: selectedAddr.label,
            street: selectedAddr.street,
            city: selectedAddr.city,
            zip: selectedAddr.zip,
            country: selectedAddr.country,
            contact_person: selectedAddr.contact_person,
            phone: selectedAddr.phone,
          }
        : null;

      // Update order
      const newStatus = submit && order.status === "draft" ? "prijate" : order.status;
      const { error: orderErr } = await supabase
        .from("orders")
        .update({
          payment_terms: paymentTerms,
          status: newStatus,
          note: note || null,
          delivery_address_id: selectedAddressId || null,
          delivery_address_snapshot: snapshot,
        } as any)
        .eq("id", order.id);
      if (orderErr) throw orderErr;

      // Delete old items
      const { error: delErr } = await supabase
        .from("order_items")
        .delete()
        .eq("order_id", order.id);
      if (delErr) throw delErr;

      // Insert new items
      const items = lines.map((l) => ({
        order_id: order.id,
        product_id: l.product.id,
        sku_snapshot: l.product.sku,
        name_snapshot: l.product.name,
        category_snapshot: l.product.category,
        quantity: l.quantity,
        discount_percent: l.discountPercent,
        unit_price_with_vat: l.product.retail_price_with_vat,
      }));
      const { error: itemsErr } = await supabase.from("order_items").insert(items);
      if (itemsErr) throw itemsErr;

      // Status history if changed
      if (submit && order.status === "draft") {
        await supabase.from("order_status_history").insert({
          order_id: order.id,
          old_status: order.status,
          new_status: "prijate",
          changed_by: user.id,
        });
      }

      toast({
        title: submit && order.status === "draft" ? "Objednávka odoslaná" : "Objednávka uložená",
        description: `Objednávka ${order.order_number}`,
      });
      navigate("/dealer");
    } catch (err: any) {
      toast({ title: "Chyba", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <AppLayout title="Editovať objednávku">
        <p className="text-muted-foreground">Načítavam...</p>
      </AppLayout>
    );
  }

  return (
    <AppLayout title={`Editovať ${order?.order_number || "objednávku"}`}>
      <div className="max-w-4xl space-y-6">
        {/* Payment terms */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">1. Typ splatnosti</CardTitle>
          </CardHeader>
          <CardContent>
            <Select value={paymentTerms} onValueChange={(v) => setPaymentTerms(v as PaymentTerms)}>
              <SelectTrigger className="w-full max-w-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="normal_21">{PAYMENT_TERMS_LABELS.normal_21}</SelectItem>
                <SelectItem value="fast_3">{PAYMENT_TERMS_LABELS.fast_3}</SelectItem>
              </SelectContent>
            </Select>
            {profile && (
              <p className="mt-2 text-xs text-muted-foreground">
                Rabatová skupina: <strong>{profile.discount_group}</strong>
              </p>
            )}
          </CardContent>
        </Card>

        {/* Delivery address */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">2. Dodacie miesto</CardTitle>
          </CardHeader>
          <CardContent>
            {deliveryAddresses.length > 0 ? (
              <Select value={selectedAddressId} onValueChange={setSelectedAddressId}>
                <SelectTrigger className="w-full max-w-md">
                  <SelectValue placeholder="Vyberte dodacie miesto..." />
                </SelectTrigger>
                <SelectContent>
                  {deliveryAddresses.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.label} — {a.street}, {a.zip} {a.city}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <div className="text-sm text-destructive">
                Nemáte žiadne dodacie miesto.{" "}
                <Link to="/dealer/addresses" className="underline font-medium">Pridajte aspoň jedno</Link> pred uložením objednávky.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Stock legend */}
        <Card>
          <CardContent className="py-4">
            <p className="text-sm font-medium mb-2">Legenda dostupnosti skladu</p>
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-green-500" /> Skladom — pripravené na dodanie</span>
              <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-yellow-500" /> Obmedzená dostupnosť — dodanie potvrdíme po spracovaní</span>
              <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500" /> Vypredané — kontaktujte nás pre dostupnosť</span>
            </div>
          </CardContent>
        </Card>

        {/* Products */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">3. Produkty</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Hľadať podľa SKU alebo názvu..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            {search && filteredProducts.length > 0 && (
              <div className="border rounded-lg max-h-48 overflow-auto">
                <TooltipProvider delayDuration={200}>
                {filteredProducts.slice(0, 10).map((p) => {
                  const stock = getStockStatus(p.sku);
                  return (
                    <button
                      key={p.id}
                      onClick={() => addProduct(p)}
                      className="w-full flex items-center justify-between p-2 hover:bg-muted/50 text-left text-sm border-b last:border-b-0"
                    >
                      <div className="flex items-center gap-2">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className={`inline-block h-2.5 w-2.5 rounded-full shrink-0 cursor-help ${stock.color}`} title={stock.label} />
                          </TooltipTrigger>
                          <TooltipContent side="top" className="max-w-[250px]">
                            <p className="text-xs">{stock.tooltip}</p>
                          </TooltipContent>
                        </Tooltip>
                        <div>
                          <span className="font-mono text-xs text-muted-foreground">{p.sku}</span>{" "}
                          <span>{p.name}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-muted-foreground">{CATEGORY_LABELS[p.category]}</div>
                        <div className="font-medium">{p.retail_price_with_vat.toFixed(2)} € s DPH</div>
                      </div>
                    </button>
                  );
                })}
                </TooltipProvider>
              </div>
            )}

            {lines.length > 0 && (
              <div className="space-y-2">
                <Separator />
                {lines.map((line) => {
                  const prices = calculatePrices(
                    line.product.retail_price_with_vat,
                    line.discountPercent,
                    vatRate,
                    line.quantity
                  );
                  const stock = getStockStatus(line.product.sku, line.quantity);
                  return (
                    <div key={line.product.id} className="flex items-center gap-3 rounded-lg border p-3">
                      <TooltipProvider delayDuration={200}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className={`inline-block h-3 w-3 rounded-full shrink-0 cursor-help ring-2 ring-transparent hover:ring-muted-foreground/30 transition-all ${stock.color}`} />
                          </TooltipTrigger>
                          <TooltipContent side="top" className="max-w-[250px]">
                            <p className="text-xs">{stock.tooltip}</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm truncate">{line.product.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {line.product.sku} · Zľava {line.discountPercent}%
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {prices.unitPriceWithoutVat.toFixed(2)} € bez DPH · {prices.unitPriceWithVat.toFixed(2)} € s DPH
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => updateQty(line.product.id, -1)}>
                          <Minus className="h-3 w-3" />
                        </Button>
                        <span className="w-8 text-center text-sm font-medium">{line.quantity}</span>
                        <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => updateQty(line.product.id, 1)}>
                          <Plus className="h-3 w-3" />
                        </Button>
                      </div>
                      <div className="text-right min-w-[100px]">
                        <p className="text-sm font-medium">{prices.totalWithVat.toFixed(2)} €</p>
                        <p className="text-xs text-muted-foreground">{prices.totalWithoutVat.toFixed(2)} € bez DPH</p>
                      </div>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => removeLine(line.product.id)}>
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Note */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">4. Poznámka k objednávke</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              placeholder="Voliteľná poznámka k objednávke..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
            />
          </CardContent>
        </Card>

        {/* Summary */}
        {lines.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">5. Sumár</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between text-sm">
                <span>Celkom bez DPH</span>
                <span className="font-medium">{summary.totalWithoutVat.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>DPH ({vatRate}%)</span>
                <span className="font-medium">{(summary.totalWithVat - summary.totalWithoutVat).toFixed(2)} €</span>
              </div>
              <Separator />
              <div className="flex justify-between text-lg font-bold">
                <span>Celkom s DPH</span>
                <span>{summary.totalWithVat.toFixed(2)} €</span>
              </div>
              <div className="flex gap-3 pt-2">
                <Button variant="outline" className="flex-1" onClick={() => saveOrder(false)} disabled={saving}>
                  Uložiť zmeny
                </Button>
                {order?.status === "draft" && (
                  <Button className="flex-1" onClick={() => saveOrder(true)} disabled={saving}>
                    Odoslať objednávku
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppLayout>
  );
}
