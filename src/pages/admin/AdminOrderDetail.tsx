import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { X } from "lucide-react";

type Order = Database["public"]["Tables"]["orders"]["Row"];
type OrderItem = Database["public"]["Tables"]["order_items"]["Row"];
type OrderStatusHistory = Database["public"]["Tables"]["order_status_history"]["Row"];
type OrderStatus = Database["public"]["Enums"]["order_status"];
type Profile = Database["public"]["Tables"]["profiles"]["Row"];

interface ConfirmationItem {
  id: string;
  confirmedQuantity: number;
  adminNote: string;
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

  useEffect(() => {
    if (!id) return;
    Promise.all([
      supabase.from("orders").select("*").eq("id", id).single(),
      supabase.from("order_items").select("*").eq("order_id", id),
      supabase.from("order_status_history").select("*").eq("order_id", id).order("changed_at", { ascending: true }),
    ]).then(([orderRes, itemsRes, historyRes]) => {
      const o = orderRes.data;
      setOrder(o);
      setItems(itemsRes.data || []);
      setHistory(historyRes.data || []);
      if (o) {
        supabase.from("profiles").select("*").eq("id", o.dealer_id).single().then(({ data }) => setDealerProfile(data));
      }
      setLoading(false);
    });
  }, [id]);

  // When newStatus changes to "potvrdene", enter confirm mode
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
    } else {
      setConfirmMode(false);
    }
  }, [newStatus, items]);

  function updateConfirmedQuantity(itemId: string, qty: number) {
    setConfirmationItems((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], confirmedQuantity: Math.max(0, Math.min(qty, items.find(i => i.id === itemId)?.quantity || qty)) },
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

  async function confirmOrder() {
    if (!order || !user) return;
    setSaving(true);

    // Batch update all order items with confirmed_quantity and admin_note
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
    const hasError = results.some((r) => r.error);
    if (hasError) {
      toast({ title: "Chyba", description: "Nepodarilo sa uložiť potvrdené množstvá", variant: "destructive" });
      setSaving(false);
      return;
    }

    // Update order status
    const { error } = await supabase.from("orders").update({ status: "potvrdene" as OrderStatus }).eq("id", order.id);
    if (error) {
      toast({ title: "Chyba", description: error.message, variant: "destructive" });
      setSaving(false);
      return;
    }

    await supabase.from("order_status_history").insert({
      order_id: order.id,
      old_status: order.status,
      new_status: "potvrdene" as OrderStatus,
      changed_by: user.id,
    });

    setHistory([...history, {
      id: crypto.randomUUID(),
      order_id: order.id,
      old_status: order.status,
      new_status: "potvrdene" as OrderStatus,
      changed_by: user.id,
      changed_at: new Date().toISOString(),
    }]);
    setOrder({ ...order, status: "potvrdene" as OrderStatus });
    setNewStatus("");
    setConfirmMode(false);
    toast({ title: "Objednávka potvrdená" });
    setSaving(false);
  }

  async function changeStatus() {
    if (!order || !user || !newStatus) return;
    if (newStatus === "potvrdene") {
      // Handled by confirmOrder
      return;
    }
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

    setHistory([...history, {
      id: crypto.randomUUID(),
      order_id: order.id,
      old_status: order.status,
      new_status: newStatus,
      changed_by: user.id,
      changed_at: new Date().toISOString(),
    }]);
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

  // Confirmed totals (for confirm mode preview)
  const confirmedTotals = confirmMode
    ? items.reduce(
        (acc, item) => {
          const ci = confirmationItems[item.id];
          const qty = ci ? ci.confirmedQuantity : item.quantity;
          const p = calculatePrices(Number(item.unit_price_with_vat), Number(item.discount_percent), vatRate, qty);
          return { withVat: acc.withVat + p.totalWithVat, withoutVat: acc.withoutVat + p.totalWithoutVat };
        },
        { withVat: 0, withoutVat: 0 }
      )
    : null;

  return (
    <AppLayout title={`Objednávka ${order.order_number}`}>
      <div className="max-w-4xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <Badge className={ORDER_STATUS_COLORS[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge>
            <span className="text-sm text-muted-foreground">{PAYMENT_TERMS_LABELS[order.payment_terms]}</span>
          </div>
          <Button variant="outline" onClick={() => navigate("/admin")}>Späť</Button>
        </div>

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

                return (
                  <div key={item.id} className={`border-b pb-3 last:border-b-0 text-sm ${isRemoved ? "opacity-50" : ""}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1">
                        <p className={`font-medium ${isRemoved ? "line-through" : ""}`}>{item.name_snapshot}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.sku_snapshot} · Pôvodné množstvo: {item.quantity}× · Zľava {Number(item.discount_percent)}%
                        </p>
                        {isRemoved && (
                          <Badge variant="destructive" className="mt-1 text-xs">Odobraté</Badge>
                        )}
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
                      <div className="mt-2 flex items-center gap-2 flex-wrap">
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
                        <Button
                          variant="destructive"
                          size="sm"
                          className="h-8"
                          onClick={() => removeItem(item.id)}
                          disabled={isRemoved}
                        >
                          <X className="h-3 w-3 mr-1" />
                          Odobrať
                        </Button>
                        <Textarea
                          placeholder="Poznámka (napr. dôvod odobratia)"
                          value={ci.adminNote}
                          onChange={(e) => updateAdminNote(item.id, e.target.value)}
                          className="min-h-[36px] h-9 text-xs flex-1 min-w-[200px]"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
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
                <div className="flex gap-2">
                  <Button onClick={confirmOrder} disabled={saving}>
                    Potvrdiť objednávku
                  </Button>
                  <Button variant="outline" onClick={() => { setNewStatus(""); setConfirmMode(false); }}>
                    Zrušiť
                  </Button>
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
