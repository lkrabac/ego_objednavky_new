import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_COLORS,
  PAYMENT_TERMS_LABELS,
  STATUS_TRANSITIONS,
  calculatePrices,
} from "@/lib/constants";
import type { Database } from "@/integrations/supabase/types";
import { X, Plus, FileText, Upload, PackageOpen } from "lucide-react";

type Order = Database["public"]["Tables"]["orders"]["Row"];
type OrderItem = Database["public"]["Tables"]["order_items"]["Row"];
type OrderStatusHistory = Database["public"]["Tables"]["order_status_history"]["Row"];
type OrderStatus = Database["public"]["Enums"]["order_status"];
type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type Product = Database["public"]["Tables"]["products"]["Row"];
type DiscountRate = Database["public"]["Tables"]["discount_rates"]["Row"];

interface ConfirmationItem {
  id: string;
  confirmedQuantity: number;
  adminNote: string;
}

interface NewProduct {
  tempId: string;
  product: Product;
  quantity: number;
  discountPercent: number;
}

interface BackorderItem {
  enabled: boolean;
  quantity: number;
}

export default function AdminOrderDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [history, setHistory] = useState<OrderStatusHistory[]>([]);
  const [dealerProfile, setDealerProfile] = useState<Profile | null>(null);
  const [newStatus, setNewStatus] = useState<OrderStatus | "">("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmMode, setConfirmMode] = useState(false);
  const [confirmationItems, setConfirmationItems] = useState<Record<string, ConfirmationItem>>({});

  // New product adding
  const [products, setProducts] = useState<Product[]>([]);
  const [discountRates, setDiscountRates] = useState<DiscountRate[]>([]);
  const [newProducts, setNewProducts] = useState<NewProduct[]>([]);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [newProductQty, setNewProductQty] = useState(1);

  // Invoice
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);

  // Backorder
  const [backorderItems, setBackorderItems] = useState<Record<string, BackorderItem>>({});

  // Linked orders
  const [parentOrder, setParentOrder] = useState<Order | null>(null);
  const [childBackorders, setChildBackorders] = useState<Order[]>([]);

  useEffect(() => {
    if (!id) return;

    async function load() {
      const [orderRes, itemsRes, historyRes] = await Promise.all([
        supabase.from("orders").select("*").eq("id", id).single(),
        supabase.from("order_items").select("*").eq("order_id", id),
        supabase.from("order_status_history").select("*").eq("order_id", id).order("changed_at", { ascending: true }),
      ]);
      const o = orderRes.data;
      setOrder(o);
      setItems(itemsRes.data || []);
      setHistory(historyRes.data || []);
      if (o) {
        supabase.from("profiles").select("*").eq("id", o.dealer_id).single().then(({ data }) => setDealerProfile(data));
        const parentId = (o as any).parent_order_id;
        if (parentId) {
          const { data } = await supabase.from("orders").select("*").eq("id", parentId).single();
          setParentOrder(data);
        }
        // Fetch child backorders
        const session = await supabase.auth.getSession();
        const token = session.data.session?.access_token;
        if (token) {
          const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/orders?parent_order_id=eq.${o.id}&order=created_at.asc&select=*`, {
            headers: {
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
              Authorization: `Bearer ${token}`,
            },
          });
          const data = await res.json();
          setChildBackorders(data || []);
        }
      }
      setLoading(false);
    }

    load();
  }, [id]);

  // When newStatus changes to "potvrdene", enter confirm mode and load products
  useEffect(() => {
    if (newStatus === "potvrdene") {
      setConfirmMode(true);
      const map: Record<string, ConfirmationItem> = {};
      items.forEach((item) => {
        map[item.id] = {
          id: item.id,
          confirmedQuantity: item.quantity,
          adminNote: "",
        };
      });
      setConfirmationItems(map);
      setNewProducts([]);
      setInvoiceFile(null);
      setBackorderItems({});

      // Load products and discount rates for adding new items
      Promise.all([
        supabase.from("products").select("*").eq("active", true).order("name"),
        supabase.from("discount_rates").select("*"),
      ]).then(([prodRes, drRes]) => {
        setProducts(prodRes.data || []);
        setDiscountRates(drRes.data || []);
      });
    } else {
      setConfirmMode(false);
    }
  }, [newStatus, items]);

  // Update backorder items when confirmation quantities change
  useEffect(() => {
    if (!confirmMode) return;
    setBackorderItems((prev) => {
      const next: Record<string, BackorderItem> = {};
      items.forEach((item) => {
        const ci = confirmationItems[item.id];
        if (!ci) return;
        const diff = item.quantity - ci.confirmedQuantity;
        if (diff > 0) {
          next[item.id] = {
            enabled: prev[item.id]?.enabled || false,
            quantity: diff,
          };
        }
      });
      return next;
    });
  }, [confirmationItems, confirmMode, items]);

  function updateConfirmedQuantity(itemId: string, qty: number) {
    const originalItem = items.find((i) => i.id === itemId);
    const maxQty = originalItem ? originalItem.quantity : qty;
    setConfirmationItems((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], confirmedQuantity: Math.max(0, Math.min(qty, maxQty)) },
    }));
  }

  function removeItem(itemId: string) {
    setConfirmationItems((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], confirmedQuantity: 0, adminNote: prev[itemId].adminNote || "Nie je skladom" },
    }));
  }

  function updateAdminNote(itemId: string, note: string) {
    setConfirmationItems((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], adminNote: note },
    }));
  }

  function toggleBackorder(itemId: string, enabled: boolean) {
    setBackorderItems((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], enabled },
    }));
  }

  function addNewProduct() {
    if (!selectedProductId || !dealerProfile) return;
    const product = products.find((p) => p.id === selectedProductId);
    if (!product) return;

    if (newProducts.some((np) => np.product.id === product.id)) {
      toast({ title: "Produkt už bol pridaný", variant: "destructive" });
      return;
    }
    if (items.some((i) => i.product_id === product.id)) {
      toast({ title: "Produkt je už v objednávke", variant: "destructive" });
      return;
    }

    const paymentTerms = order?.payment_terms || "normal_21";
    const dr = discountRates.find(
      (r) => r.discount_group === dealerProfile.discount_group && r.category === product.category
    );
    const discountPercent = dr
      ? paymentTerms === "fast_3"
        ? Number(dr.fast_rate)
        : Number(dr.normal_rate)
      : 0;

    setNewProducts((prev) => [
      ...prev,
      {
        tempId: crypto.randomUUID(),
        product,
        quantity: newProductQty,
        discountPercent,
      },
    ]);
    setSelectedProductId("");
    setNewProductQty(1);
  }

  function removeNewProduct(tempId: string) {
    setNewProducts((prev) => prev.filter((np) => np.tempId !== tempId));
  }

  function updateNewProductQty(tempId: string, qty: number) {
    setNewProducts((prev) =>
      prev.map((np) => (np.tempId === tempId ? { ...np, quantity: Math.max(1, qty) } : np))
    );
  }

  async function confirmOrder() {
    if (!order || !user || !invoiceFile) return;
    setSaving(true);

    try {
      // 1. Upload invoice
      const filePath = `${order.id}/${invoiceFile.name}`;
      const { error: uploadError } = await supabase.storage
        .from("invoices")
        .upload(filePath, invoiceFile, { upsert: true });

      if (uploadError) {
        toast({ title: "Chyba pri nahrávaní faktúry", description: uploadError.message, variant: "destructive" });
        setSaving(false);
        return;
      }

      const { data: urlData } = supabase.storage.from("invoices").getPublicUrl(filePath);
      const invoiceUrl = urlData.publicUrl;

      // 2. Update existing order items
      const updates = Object.values(confirmationItems).map((ci) =>
        supabase
          .from("order_items")
          .update({
            confirmed_quantity: ci.confirmedQuantity,
            admin_note: ci.adminNote || null,
          } as any)
          .eq("id", ci.id)
      );

      const results = await Promise.all(updates);
      if (results.some((r) => r.error)) {
        toast({ title: "Chyba", description: "Nepodarilo sa uložiť potvrdené množstvá", variant: "destructive" });
        setSaving(false);
        return;
      }

      // 3. Insert new products as order_items
      if (newProducts.length > 0) {
        const newItems = newProducts.map((np) => ({
          order_id: order.id,
          product_id: np.product.id,
          name_snapshot: np.product.name,
          sku_snapshot: np.product.sku,
          category_snapshot: np.product.category,
          unit_price_with_vat: np.product.retail_price_with_vat,
          discount_percent: np.discountPercent,
          quantity: np.quantity,
          confirmed_quantity: np.quantity,
          admin_note: "Pridané administrátorom",
        }));

        const { error: insertError } = await supabase.from("order_items").insert(newItems);
        if (insertError) {
          toast({ title: "Chyba pri pridávaní produktov", description: insertError.message, variant: "destructive" });
          setSaving(false);
          return;
        }
      }

      // 4. Update order status + invoice_url
      const { error } = await supabase
        .from("orders")
        .update({ status: "potvrdene" as OrderStatus, invoice_url: invoiceUrl } as any)
        .eq("id", order.id);

      if (error) {
        toast({ title: "Chyba", description: error.message, variant: "destructive" });
        setSaving(false);
        return;
      }

      // 5. Insert status history
      await supabase.from("order_status_history").insert({
        order_id: order.id,
        old_status: order.status,
        new_status: "potvrdene" as OrderStatus,
        changed_by: user.id,
      });

      // 6. Create backorder if needed
      const backorderEntries = Object.entries(backorderItems).filter(([_, bi]) => bi.enabled && bi.quantity > 0);
      if (backorderEntries.length > 0) {
        // Create backorder order
        const { data: backorderOrder, error: boError } = await supabase
          .from("orders")
          .insert({
            dealer_id: order.dealer_id,
            payment_terms: order.payment_terms,
            vat_rate: order.vat_rate,
            delivery_address_id: order.delivery_address_id,
            delivery_address_snapshot: order.delivery_address_snapshot,
            status: "prijate" as OrderStatus,
            note: `Backorder k objednávke ${order.order_number}`,
            is_backorder: true,
            parent_order_id: order.id,
          } as any)
          .select()
          .single();

        if (boError) {
          console.error("Backorder creation error:", boError);
          toast({ title: "Upozornenie", description: "Objednávka potvrdená, ale backorder sa nepodarilo vytvoriť.", variant: "destructive" });
        } else if (backorderOrder) {
          // Insert backorder items
          const boItems = backorderEntries.map(([itemId, bi]) => {
            const originalItem = items.find((i) => i.id === itemId)!;
            return {
              order_id: (backorderOrder as any).id,
              product_id: originalItem.product_id,
              name_snapshot: originalItem.name_snapshot,
              sku_snapshot: originalItem.sku_snapshot,
              category_snapshot: originalItem.category_snapshot,
              unit_price_with_vat: originalItem.unit_price_with_vat,
              discount_percent: originalItem.discount_percent,
              quantity: bi.quantity,
            };
          });

          await supabase.from("order_items").insert(boItems);

          // Delete fully-backordered items from original order (confirmed_quantity = 0)
          const fullyBackorderedItemIds = backorderEntries
            .filter(([itemId]) => {
              const ci = confirmationItems[itemId];
              return ci && ci.confirmedQuantity === 0;
            })
            .map(([itemId]) => itemId);

          if (fullyBackorderedItemIds.length > 0) {
            await supabase
              .from("order_items")
              .delete()
              .in("id", fullyBackorderedItemIds);
          }

          toast({ title: "Backorder vytvorený", description: `Objednávka ${(backorderOrder as any).order_number} bola vytvorená s ${boItems.length} položkami.` });
        }
      }

      // 7. Send email notification
      const vatRate = Number(order.vat_rate);
      const allConfirmedItems = [
        ...items.map((item) => {
          const ci = confirmationItems[item.id];
          const qty = ci ? ci.confirmedQuantity : item.quantity;
          const p = calculatePrices(Number(item.unit_price_with_vat), Number(item.discount_percent), vatRate, qty);
          return {
            sku: item.sku_snapshot,
            name: item.name_snapshot,
            originalQuantity: item.quantity,
            confirmedQuantity: qty,
            unitPriceWithVat: Number(item.unit_price_with_vat),
            discountPercent: Number(item.discount_percent),
            totalWithVat: p.totalWithVat,
            totalWithoutVat: p.totalWithoutVat,
            adminNote: ci?.adminNote || null,
            isNew: false,
          };
        }),
        ...newProducts.map((np) => {
          const p = calculatePrices(np.product.retail_price_with_vat, np.discountPercent, vatRate, np.quantity);
          return {
            sku: np.product.sku,
            name: np.product.name,
            originalQuantity: 0,
            confirmedQuantity: np.quantity,
            unitPriceWithVat: np.product.retail_price_with_vat,
            discountPercent: np.discountPercent,
            totalWithVat: p.totalWithVat,
            totalWithoutVat: p.totalWithoutVat,
            adminNote: "Pridané administrátorom",
            isNew: true,
          };
        }),
      ];

      const confirmedOnly = allConfirmedItems.filter((i) => i.confirmedQuantity > 0);
      const emailTotals = confirmedOnly.reduce(
        (acc, i) => ({ withVat: acc.withVat + i.totalWithVat, withoutVat: acc.withoutVat + i.totalWithoutVat }),
        { withVat: 0, withoutVat: 0 }
      );

      if (dealerProfile?.email) {
        supabase.functions.invoke("notify-order-confirmed", {
          body: {
            orderNumber: order.order_number,
            companyName: dealerProfile.company_name,
            dealerEmail: dealerProfile.email,
            paymentTerms: PAYMENT_TERMS_LABELS[order.payment_terms],
            vatRate,
            invoiceUrl,
            items: allConfirmedItems,
            totalWithVat: emailTotals.withVat,
            totalWithoutVat: emailTotals.withoutVat,
          },
        });
      }

      setHistory([
        ...history,
        {
          id: crypto.randomUUID(),
          order_id: order.id,
          old_status: order.status,
          new_status: "potvrdene" as OrderStatus,
          changed_by: user.id,
          changed_at: new Date().toISOString(),
        },
      ]);
      setOrder({ ...order, status: "potvrdene" as OrderStatus });
      setNewStatus("");
      setConfirmMode(false);
      toast({ title: "Objednávka potvrdená", description: "Faktúra nahratá a email odoslaný dealerovi." });
    } catch (err: any) {
      toast({ title: "Chyba", description: err.message, variant: "destructive" });
    }
    setSaving(false);
  }

  async function changeStatus() {
    if (!order || !user || !newStatus) return;
    if (newStatus === "potvrdene") return;
    setSaving(true);
    const { error } = await supabase.from("orders").update({ status: newStatus }).eq("id", order.id);

    if (error) {
      toast({ title: "Chyba", description: error.message, variant: "destructive" });
      setSaving(false);
      return;
    }

    await supabase.from("order_status_history").insert({
      order_id: order.id,
      old_status: order.status,
      new_status: newStatus,
      changed_by: user.id,
    });

    setHistory([
      ...history,
      {
        id: crypto.randomUUID(),
        order_id: order.id,
        old_status: order.status,
        new_status: newStatus,
        changed_by: user.id,
        changed_at: new Date().toISOString(),
      },
    ]);
    setOrder({ ...order, status: newStatus });
    setNewStatus("");
    toast({ title: "Stav zmenený" });
    setSaving(false);
  }

  if (loading) return <AppLayout title="Detail objednávky"><p className="text-muted-foreground">Načítavam...</p></AppLayout>;
  if (!order) return <AppLayout title="Detail objednávky"><p className="text-destructive">Nenájdené</p></AppLayout>;

  const vatRate = Number(order.vat_rate);
  const transitions = STATUS_TRANSITIONS[order.status] || [];
  const totals = items.reduce(
    (acc, item) => {
      const p = calculatePrices(Number(item.unit_price_with_vat), Number(item.discount_percent), vatRate, item.quantity);
      return { withVat: acc.withVat + p.totalWithVat, withoutVat: acc.withoutVat + p.totalWithoutVat };
    },
    { withVat: 0, withoutVat: 0 }
  );

  const confirmedTotals = confirmMode
    ? (() => {
        const existingTotals = items.reduce(
          (acc, item) => {
            const ci = confirmationItems[item.id];
            const qty = ci ? ci.confirmedQuantity : item.quantity;
            const p = calculatePrices(Number(item.unit_price_with_vat), Number(item.discount_percent), vatRate, qty);
            return { withVat: acc.withVat + p.totalWithVat, withoutVat: acc.withoutVat + p.totalWithoutVat };
          },
          { withVat: 0, withoutVat: 0 }
        );
        const newTotals = newProducts.reduce(
          (acc, np) => {
            const p = calculatePrices(np.product.retail_price_with_vat, np.discountPercent, vatRate, np.quantity);
            return { withVat: acc.withVat + p.totalWithVat, withoutVat: acc.withoutVat + p.totalWithoutVat };
          },
          { withVat: 0, withoutVat: 0 }
        );
        return {
          withVat: existingTotals.withVat + newTotals.withVat,
          withoutVat: existingTotals.withoutVat + newTotals.withoutVat,
        };
      })()
    : null;

  const existingProductIds = new Set([
    ...items.map((i) => i.product_id).filter(Boolean),
    ...newProducts.map((np) => np.product.id),
  ]);
  const availableProducts = products.filter((p) => !existingProductIds.has(p.id));

  const hasBackorderItems = Object.values(backorderItems).some((bi) => bi.enabled && bi.quantity > 0);
  const isBackorder = (order as any).is_backorder;
  const parentOrderId = (order as any).parent_order_id;

  return (
    <AppLayout title={`Objednávka ${order.order_number}`}>
      <div className="max-w-4xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <Badge className={ORDER_STATUS_COLORS[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge>
            {isBackorder && (
              <Badge variant="outline" className="text-xs border-orange-500 text-orange-600 bg-orange-50">
                <PackageOpen className="h-3 w-3 mr-1" />
                Backorder
              </Badge>
            )}
            <span className="text-sm text-muted-foreground">{PAYMENT_TERMS_LABELS[order.payment_terms]}</span>
          </div>
          <Button variant="outline" onClick={() => navigate("/admin")}>Späť</Button>
        </div>

        {/* Backorder links */}
        {isBackorder && parentOrder && (
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm">
                <PackageOpen className="h-4 w-4 inline mr-1" />
                Backorder k objednávke{" "}
                <Link to={`/admin/orders/${parentOrder.id}`} className="text-primary underline font-medium">
                  {parentOrder.order_number}
                </Link>
              </p>
            </CardContent>
          </Card>
        )}

        {childBackorders.length > 0 && (
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm font-medium mb-1">
                <PackageOpen className="h-4 w-4 inline mr-1" />
                Prepojené backordery:
              </p>
              <div className="space-y-1">
                {childBackorders.map((bo) => (
                  <Link
                    key={bo.id}
                    to={`/admin/orders/${bo.id}`}
                    className="flex items-center gap-2 text-sm text-primary underline"
                  >
                    {bo.order_number}
                    <Badge className={`text-xs ${ORDER_STATUS_COLORS[bo.status]}`}>{ORDER_STATUS_LABELS[bo.status]}</Badge>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {dealerProfile && (
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm"><strong>Dealer:</strong> {dealerProfile.company_name}</p>
              <p className="text-xs text-muted-foreground">
                Skupina: {dealerProfile.discount_group}
                {dealerProfile.ico && ` · IČO: ${dealerProfile.ico}`}
              </p>
            </CardContent>
          </Card>
        )}

        {(order as any).delivery_address_snapshot && (
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm font-medium mb-1">Dodacie miesto</p>
              {(() => {
                const snap = (order as any).delivery_address_snapshot;
                return (
                  <div className="text-sm">
                    <p>{snap.label}</p>
                    <p className="text-muted-foreground">{snap.street}, {snap.zip} {snap.city}, {snap.country}</p>
                    {(snap.contact_person || snap.phone) && (
                      <p className="text-xs text-muted-foreground">
                        {snap.contact_person}{snap.contact_person && snap.phone && " · "}{snap.phone}
                      </p>
                    )}
                  </div>
                );
              })()}
            </CardContent>
          </Card>
        )}

        {order.note && (
          <Card>
            <CardHeader><CardTitle className="text-base">Poznámka</CardTitle></CardHeader>
            <CardContent>
              <p className="text-sm whitespace-pre-wrap">{order.note}</p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {confirmMode ? "Potvrdiť položky objednávky" : "Položky"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {items.map((item) => {
                const ci = confirmationItems[item.id];
                const qty = confirmMode && ci ? ci.confirmedQuantity : item.quantity;
                const p = calculatePrices(Number(item.unit_price_with_vat), Number(item.discount_percent), vatRate, qty);
                const isRemoved = confirmMode && ci && ci.confirmedQuantity === 0;
                const isReduced = confirmMode && ci && ci.confirmedQuantity < item.quantity && ci.confirmedQuantity > 0;
                const bo = backorderItems[item.id];
                const showBackorder = confirmMode && (isRemoved || isReduced) && bo;

                return (
                  <div key={item.id} className={`border-b pb-3 last:border-b-0 text-sm ${isRemoved ? "opacity-50" : ""}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1">
                        <p className={`font-medium ${isRemoved ? "line-through" : ""}`}>{item.name_snapshot}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.sku_snapshot} · Pôvodné množstvo: {item.quantity}× · Zľava {Number(item.discount_percent)}%
                        </p>
                        {isRemoved && <Badge variant="destructive" className="mt-1 text-xs">Odobraté</Badge>}
                        {isReduced && (
                          <Badge variant="outline" className="mt-1 text-xs border-warning text-warning-foreground bg-warning/10">
                            Znížené z {item.quantity} na {ci.confirmedQuantity}
                          </Badge>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="font-medium">{p.totalWithVat.toFixed(2)} € s DPH</p>
                        <p className="text-xs text-muted-foreground">{p.totalWithoutVat.toFixed(2)} € bez DPH</p>
                      </div>
                    </div>

                    {confirmMode && ci && (
                      <div className="mt-2 space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <div className="flex items-center gap-1">
                            <label className="text-xs text-muted-foreground">Potvrdiť ks:</label>
                            <Input
                              type="number"
                              min={0}
                              max={item.quantity}
                              value={ci.confirmedQuantity}
                              onChange={(e) => updateConfirmedQuantity(item.id, parseInt(e.target.value) || 0)}
                              className="w-20 h-8 text-sm"
                            />
                          </div>
                          <Button variant="destructive" size="sm" className="h-8" onClick={() => removeItem(item.id)} disabled={isRemoved}>
                            <X className="h-3 w-3 mr-1" /> Odobrať
                          </Button>
                          <Textarea
                            placeholder="Poznámka (napr. dôvod odobratia)"
                            value={ci.adminNote}
                            onChange={(e) => updateAdminNote(item.id, e.target.value)}
                            className="min-h-[36px] h-9 text-xs flex-1 min-w-[200px]"
                          />
                        </div>

                        {/* Backorder checkbox */}
                        {showBackorder && (
                          <div className="flex items-center gap-2 p-2 rounded bg-orange-50 border border-orange-200">
                            <Checkbox
                              id={`backorder-${item.id}`}
                              checked={bo.enabled}
                              onCheckedChange={(checked) => toggleBackorder(item.id, !!checked)}
                            />
                            <label htmlFor={`backorder-${item.id}`} className="text-xs cursor-pointer">
                              <PackageOpen className="h-3 w-3 inline mr-1" />
                              Presunúť do backorderu ({bo.quantity} ks)
                            </label>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* New products added by admin */}
              {confirmMode && newProducts.map((np) => {
                const p = calculatePrices(np.product.retail_price_with_vat, np.discountPercent, vatRate, np.quantity);
                return (
                  <div key={np.tempId} className="border-b pb-3 last:border-b-0 text-sm bg-success/5 rounded p-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1">
                        <p className="font-medium">{np.product.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {np.product.sku} · Zľava {np.discountPercent}%
                        </p>
                        <Badge className="mt-1 text-xs bg-success text-success-foreground">Pridané administrátorom</Badge>
                      </div>
                      <div className="text-right">
                        <p className="font-medium">{p.totalWithVat.toFixed(2)} € s DPH</p>
                        <p className="text-xs text-muted-foreground">{p.totalWithoutVat.toFixed(2)} € bez DPH</p>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex items-center gap-1">
                        <label className="text-xs text-muted-foreground">Množstvo:</label>
                        <Input
                          type="number"
                          min={1}
                          value={np.quantity}
                          onChange={(e) => updateNewProductQty(np.tempId, parseInt(e.target.value) || 1)}
                          className="w-20 h-8 text-sm"
                        />
                      </div>
                      <Button variant="destructive" size="sm" className="h-8" onClick={() => removeNewProduct(np.tempId)}>
                        <X className="h-3 w-3 mr-1" /> Odstrániť
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add new product */}
            {confirmMode && (
              <div className="mt-4 p-3 border rounded-lg bg-muted/30">
                <p className="text-sm font-medium mb-2 flex items-center gap-1">
                  <Plus className="h-4 w-4" /> Pridať produkt
                </p>
                <div className="flex gap-2 items-end flex-wrap">
                  <div className="flex-1 min-w-[200px]">
                    <Select value={selectedProductId} onValueChange={setSelectedProductId}>
                      <SelectTrigger className="h-9 text-sm">
                        <SelectValue placeholder="Vybrať produkt..." />
                      </SelectTrigger>
                      <SelectContent>
                        {availableProducts.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.sku} — {p.name} ({p.retail_price_with_vat.toFixed(2)} €)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center gap-1">
                    <label className="text-xs text-muted-foreground">Ks:</label>
                    <Input
                      type="number"
                      min={1}
                      value={newProductQty}
                      onChange={(e) => setNewProductQty(parseInt(e.target.value) || 1)}
                      className="w-20 h-9 text-sm"
                    />
                  </div>
                  <Button size="sm" className="h-9" onClick={addNewProduct} disabled={!selectedProductId}>
                    <Plus className="h-3 w-3 mr-1" /> Pridať
                  </Button>
                </div>
              </div>
            )}

            {/* Backorder summary */}
            {confirmMode && hasBackorderItems && (
              <div className="mt-4 p-3 border border-orange-300 rounded-lg bg-orange-50">
                <p className="text-sm font-medium flex items-center gap-1 text-orange-700">
                  <PackageOpen className="h-4 w-4" />
                  Backorder — bude vytvorená nová objednávka s:
                </p>
                <ul className="mt-1 text-xs text-orange-600 space-y-0.5">
                  {Object.entries(backorderItems)
                    .filter(([_, bi]) => bi.enabled && bi.quantity > 0)
                    .map(([itemId, bi]) => {
                      const item = items.find((i) => i.id === itemId);
                      return item ? (
                        <li key={itemId}>• {item.name_snapshot} — {bi.quantity} ks</li>
                      ) : null;
                    })}
                </ul>
              </div>
            )}

            <Separator className="my-3" />
            <div className="space-y-1 text-sm">
              {confirmMode && confirmedTotals ? (
                <>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Pôvodne bez DPH</span>
                    <span className="line-through">{totals.withoutVat.toFixed(2)} €</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Potvrdené bez DPH</span>
                    <span>{confirmedTotals.withoutVat.toFixed(2)} €</span>
                  </div>
                  <div className="flex justify-between">
                    <span>DPH ({vatRate}%)</span>
                    <span>{(confirmedTotals.withVat - confirmedTotals.withoutVat).toFixed(2)} €</span>
                  </div>
                  <Separator />
                  <div className="flex justify-between font-bold text-base">
                    <span>Celkom s DPH</span>
                    <span>{confirmedTotals.withVat.toFixed(2)} €</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between"><span>Celkom bez DPH</span><span>{totals.withoutVat.toFixed(2)} €</span></div>
                  <div className="flex justify-between"><span>DPH ({vatRate}%)</span><span>{(totals.withVat - totals.withoutVat).toFixed(2)} €</span></div>
                  <Separator />
                  <div className="flex justify-between font-bold text-base"><span>Celkom s DPH</span><span>{totals.withVat.toFixed(2)} €</span></div>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {transitions.length > 0 && (
          <Card>
            <CardHeader><CardTitle className="text-base">Zmeniť stav</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-3">
                <Select value={newStatus} onValueChange={(v) => setNewStatus(v as OrderStatus)}>
                  <SelectTrigger className="w-[260px]"><SelectValue placeholder="Vybrať nový stav..." /></SelectTrigger>
                  <SelectContent>
                    {transitions.map((s) => (
                      <SelectItem key={s} value={s}>{ORDER_STATUS_LABELS[s]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!confirmMode && (
                  <Button onClick={changeStatus} disabled={!newStatus || saving}>Uložiť</Button>
                )}
              </div>

              {confirmMode && (
                <div className="space-y-3">
                  {/* Invoice upload */}
                  <div className="p-3 border rounded-lg bg-muted/30 space-y-2">
                    <Label className="flex items-center gap-1 text-sm font-medium">
                      <FileText className="h-4 w-4" />
                      Faktúra (PDF) — povinné
                    </Label>
                    <div className="flex items-center gap-2">
                      <Input
                        type="file"
                        accept=".pdf"
                        onChange={(e) => setInvoiceFile(e.target.files?.[0] || null)}
                        className="text-sm"
                      />
                      {invoiceFile && (
                        <Badge variant="outline" className="text-xs whitespace-nowrap">
                          <Upload className="h-3 w-3 mr-1" />
                          {invoiceFile.name}
                        </Badge>
                      )}
                    </div>
                    {!invoiceFile && (
                      <p className="text-xs text-destructive">Pre potvrdenie objednávky je potrebné nahrať faktúru</p>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <Button onClick={confirmOrder} disabled={saving || !invoiceFile}>
                      Potvrdiť objednávku
                    </Button>
                    <Button variant="outline" onClick={() => { setNewStatus(""); setConfirmMode(false); }}>
                      Zrušiť
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader><CardTitle className="text-base">História zmien</CardTitle></CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground">Žiadna história</p>
            ) : (
              <div className="space-y-2">
                {history.map((h) => (
                  <div key={h.id} className="flex items-center gap-2 text-sm">
                    <span className="text-xs text-muted-foreground">{new Date(h.changed_at).toLocaleString("sk-SK")}</span>
                    {h.old_status && <Badge variant="outline" className="text-xs">{ORDER_STATUS_LABELS[h.old_status]}</Badge>}
                    <span>→</span>
                    <Badge className={`text-xs ${ORDER_STATUS_COLORS[h.new_status]}`}>{ORDER_STATUS_LABELS[h.new_status]}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
