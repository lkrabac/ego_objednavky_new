import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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

type Order = Database["public"]["Tables"]["orders"]["Row"];
type OrderItem = Database["public"]["Tables"]["order_items"]["Row"];
type OrderStatusHistory = Database["public"]["Tables"]["order_status_history"]["Row"];
type OrderStatus = Database["public"]["Enums"]["order_status"];
type Profile = Database["public"]["Tables"]["profiles"]["Row"];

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

  async function changeStatus() {
    if (!order || !user || !newStatus) return;
    setSaving(true);
    const { error } = await supabase
      .from("orders")
      .update({ status: newStatus })
      .eq("id", order.id);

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
          <CardHeader><CardTitle className="text-base">Položky</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {items.map((item) => {
                const p = calculatePrices(Number(item.unit_price_with_vat), Number(item.discount_percent), vatRate, item.quantity);
                return (
                  <div key={item.id} className="flex items-center justify-between border-b pb-2 last:border-b-0 text-sm">
                    <div>
                      <p className="font-medium">{item.name_snapshot}</p>
                      <p className="text-xs text-muted-foreground">{item.sku_snapshot} · {item.quantity}× · Zľava {Number(item.discount_percent)}%</p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium">{p.totalWithVat.toFixed(2)} € s DPH</p>
                      <p className="text-xs text-muted-foreground">{p.totalWithoutVat.toFixed(2)} € bez DPH</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <Separator className="my-3" />
            <div className="space-y-1 text-sm">
              <div className="flex justify-between"><span>Celkom bez DPH</span><span>{totals.withoutVat.toFixed(2)} €</span></div>
              <div className="flex justify-between"><span>DPH ({vatRate}%)</span><span>{(totals.withVat - totals.withoutVat).toFixed(2)} €</span></div>
              <Separator />
              <div className="flex justify-between font-bold text-base"><span>Celkom s DPH</span><span>{totals.withVat.toFixed(2)} €</span></div>
            </div>
          </CardContent>
        </Card>

        {transitions.length > 0 && (
          <Card>
            <CardHeader><CardTitle className="text-base">Zmeniť stav</CardTitle></CardHeader>
            <CardContent className="flex gap-3">
              <Select value={newStatus} onValueChange={(v) => setNewStatus(v as OrderStatus)}>
                <SelectTrigger className="w-[260px]"><SelectValue placeholder="Vybrať nový stav..." /></SelectTrigger>
                <SelectContent>
                  {transitions.map((s) => (
                    <SelectItem key={s} value={s}>{ORDER_STATUS_LABELS[s]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button onClick={changeStatus} disabled={!newStatus || saving}>Uložiť</Button>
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
