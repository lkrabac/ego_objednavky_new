import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { calculatePrices, PAYMENT_TERMS_LABELS, CATEGORY_LABELS, removeDiacritics, DISCOUNT_GROUP_LABELS } from "@/lib/constants";
import type { Database } from "@/integrations/supabase/types";
import { Textarea } from "@/components/ui/textarea";
import { Info, Minus, Plus, Search, Trash2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

type Product = Database["public"]["Tables"]["products"]["Row"];
type PaymentTerms = Database["public"]["Enums"]["payment_terms"];
type DiscountRate = Database["public"]["Tables"]["discount_rates"]["Row"];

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

export default function CreateOrder() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [paymentTerms, setPaymentTerms] = useState<PaymentTerms>("normal_21");
  const [products, setProducts] = useState<Product[]>([]);
  const [discountRates, setDiscountRates] = useState<DiscountRate[]>([]);
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const [deliveryAddresses, setDeliveryAddresses] = useState<DeliveryAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [inventoryMap, setInventoryMap] = useState<Record<string, number>>({});
  const vatRate = 23;

  useEffect(() => {
    Promise.all([
      supabase.from("products").select("*").eq("active", true).order("name"),
      supabase.from("discount_rates").select("*"),
      supabase.from("delivery_addresses").select("*").order("created_at"),
      supabase.from("inventory_current").select("sku, quantity"),
    ]).then(([prodRes, discRes, addrRes, invRes]) => {
      setProducts(prodRes.data || []);
      setDiscountRates(discRes.data || []);
      const addrs = (addrRes.data || []) as DeliveryAddress[];
      setDeliveryAddresses(addrs);
      const def = addrs.find((a) => a.is_default);
      if (def) setSelectedAddressId(def.id);
      const map: Record<string, number> = {};
      (invRes.data || []).forEach((row) => { map[row.sku] = row.quantity; });
      setInventoryMap(map);
    });
  }, []);

  function getStockStatus(sku: string, orderedQty?: number) {
    const available = inventoryMap[sku] ?? 0;

    if (orderedQty !== undefined && orderedQty > available) return { color: "bg-red-500", label: "Prekročený sklad", tooltip: "Objednávate viac kusov ako máme skladom. Znížte množstvo alebo nás kontaktujte." } as const;

    if (available >= 3) return { color: "bg-green-500", label: "Skladom", tooltip: "Skladom, pripravené na dodanie." } as const;
    if (available >= 1) return { color: "bg-yellow-500", label: "Obmedzená dostupnosť", tooltip: "Produkt je možné objednať, ale jeho dostupnosť je obmedzená. Dodanie potvrdíme po spracovaní objednávky. Pre viac info nás kontaktujte." } as const;
    return { color: "bg-red-500", label: "Vypredané", tooltip: "Vypredané. Kontaktujte nás pre informácie o dostupnosti." } as const;
  }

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

  // Update discounts when payment terms change
  useEffect(() => {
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
      (!search ||
        removeDiacritics(p.name).includes(removeDiacritics(search)) ||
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
    if (!user || lines.length === 0) return;
    if (!selectedAddressId) {
      toast({ title: "Vyberte dodacie miesto", variant: "destructive" });
      return;
    }
    setSaving(true);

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

    try {
      const { data: order, error: orderErr } = await supabase
        .from("orders")
        .insert({
          dealer_id: user.id,
          status: submit ? "prijate" : "draft",
          payment_terms: paymentTerms,
          vat_rate: vatRate,
          note: note || null,
          order_number: "",
          delivery_address_id: selectedAddressId || null,
          delivery_address_snapshot: snapshot,
        } as any)
        .select()
        .single();

      if (orderErr || !order) throw orderErr;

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

      // Status history
      await supabase.from("order_status_history").insert({
        order_id: order.id,
        old_status: null,
        new_status: submit ? "prijate" : "draft",
        changed_by: user.id,
      });

      // Send email notification for submitted orders (fire-and-forget)
      if (submit && profile) {
        const notifyPayload = {
          orderNumber: order.order_number,
          companyName: profile.company_name,
          paymentTerms: PAYMENT_TERMS_LABELS[paymentTerms],
          vatRate,
          note: note || null,
          deliveryAddress: snapshot,
          items: lines.map((l) => {
            const p = calculatePrices(l.product.retail_price_with_vat, l.discountPercent, vatRate, l.quantity);
            return {
              sku: l.product.sku,
              name: l.product.name,
              quantity: l.quantity,
              unitPriceWithVat: p.unitPriceWithVat,
              discountPercent: l.discountPercent,
              totalWithVat: p.totalWithVat,
              totalWithoutVat: p.totalWithoutVat,
            };
          }),
          totalWithVat: summary.totalWithVat,
          totalWithoutVat: summary.totalWithoutVat,
        };
        supabase.functions.invoke("notify-new-order", { body: notifyPayload }).catch((err) =>
          console.error("Email notification failed:", err)
        );
      }

      toast({
        title: submit ? "Objednávka odoslaná" : "Draft uložený",
        description: `Objednávka ${order.order_number}`,
      });
      navigate("/dealer");
    } catch (err: any) {
      toast({ title: "Chyba", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppLayout title="Nová objednávka">
      <div className="max-w-4xl space-y-6">
        {/* New products notification */}
        <Alert className="border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950">
          <Info className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <AlertTitle className="text-blue-800 dark:text-blue-300">Pridané produkty</AlertTitle>
          <AlertDescription className="text-blue-700 dark:text-blue-400">
            <ul className="list-disc pl-4 mt-1 space-y-0.5">
              <li><strong>BA2800T-PROMO</strong> — Promo batéria</li>
              <li><strong>BA5600T-K4PROMO2</strong> — Sada batérií k rideru/traktoru</li>
            </ul>
          </AlertDescription>
        </Alert>

        {/* Step 1: Payment terms */}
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
                Rabatová skupina: <strong>{DISCOUNT_GROUP_LABELS[profile.discount_group as keyof typeof DISCOUNT_GROUP_LABELS] || profile.discount_group}</strong>
              </p>
            )}
          </CardContent>
        </Card>

        {/* Step 2: Delivery address */}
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
                <Link to="/dealer/addresses" className="underline font-medium">Pridajte aspoň jedno</Link> pred vytvorením objednávky.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Step 3: Products */}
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

            {filteredProducts.length > 0 && (
              <div className="border rounded-lg max-h-96 overflow-y-auto">
                <TooltipProvider delayDuration={200}>
                {filteredProducts.map((p) => {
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
                  return (
                    <div key={line.product.id} className="flex items-center gap-3 rounded-lg border p-3">
                      <TooltipProvider delayDuration={200}>
                        {(() => {
                          const stock = getStockStatus(line.product.sku, line.quantity);
                          return (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className={`inline-block h-3 w-3 rounded-full shrink-0 cursor-help ring-2 ring-transparent hover:ring-muted-foreground/30 transition-all ${stock.color}`} />
                              </TooltipTrigger>
                              <TooltipContent side="top" className="max-w-[250px]">
                                <p className="text-xs">{stock.tooltip}</p>
                              </TooltipContent>
                            </Tooltip>
                          );
                        })()}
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

        {/* Step 3: Note */}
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

        {/* Step 4: Summary */}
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
                  Uložiť ako Draft
                </Button>
                <Button className="flex-1" onClick={() => saveOrder(true)} disabled={saving}>
                  Odoslať objednávku
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppLayout>
  );
}
