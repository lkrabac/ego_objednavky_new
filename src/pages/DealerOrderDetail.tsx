import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_COLORS,
  PAYMENT_TERMS_LABELS,
  DEALER_EDITABLE_STATUSES,
  calculatePrices,
} from "@/lib/constants";
import type { Database } from "@/integrations/supabase/types";

type Order = Database["public"]["Tables"]["orders"]["Row"];
type OrderItem = Database["public"]["Tables"]["order_items"]["Row"];

const CONFIRMED_STATUSES = ["potvrdene", "vybavovane", "pripravene_na_odoslanie", "odoslane"];

export default function DealerOrderDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    Promise.all([
      supabase.from("orders").select("*").eq("id", id).single(),
      supabase.from("order_items").select("*").eq("order_id", id),
    ]).then(([orderRes, itemsRes]) => {
      setOrder(orderRes.data);
      setItems(itemsRes.data || []);
      setLoading(false);
    });
  }, [id]);

  async function submitOrder() {
    if (!order || !user) return;
    const newStatus = order.status === "draft" ? "prijate" : null;
    if (!newStatus) return;

    const { error } = await supabase
      .from("orders")
      .update({ status: newStatus })
      .eq("id", order.id);

    if (error) {
      toast({ title: "Chyba", description: error.message, variant: "destructive" });
      return;
    }

    await supabase.from("order_status_history").insert({
      order_id: order.id,
      old_status: order.status,
      new_status: newStatus,
      changed_by: user.id,
    });

    toast({ title: "Objednávka odoslaná" });
    setOrder({ ...order, status: newStatus });
  }

  if (loading) {
    return (
      <AppLayout title="Detail objednávky">
        <p className="text-muted-foreground">Načítavam...</p>
      </AppLayout>
    );
  }

  if (!order) {
    return (
      <AppLayout title="Detail objednávky">
        <p className="text-destructive">Objednávka nenájdená</p>
      </AppLayout>
    );
  }

  const canEdit = DEALER_EDITABLE_STATUSES.includes(order.status);
  const vatRate = Number(order.vat_rate);
  const showConfirmed = CONFIRMED_STATUSES.includes(order.status);

  // Use confirmed_quantity for totals when available
  const totals = items.reduce(
    (acc, item) => {
      const itemAny = item as any;
      const qty = showConfirmed && itemAny.confirmed_quantity != null ? itemAny.confirmed_quantity : item.quantity;
      const p = calculatePrices(Number(item.unit_price_with_vat), Number(item.discount_percent), vatRate, qty);
      return {
        withVat: acc.withVat + p.totalWithVat,
        withoutVat: acc.withoutVat + p.totalWithoutVat,
      };
    },
    { withVat: 0, withoutVat: 0 }
  );

  const invoiceUrl = (order as any).invoice_url;

  return (
    <AppLayout title={`Objednávka ${order.order_number}`}>
      <div className="max-w-4xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Badge className={ORDER_STATUS_COLORS[order.status]}>
              {ORDER_STATUS_LABELS[order.status]}
            </Badge>
            <span className="text-sm text-muted-foreground">
              {PAYMENT_TERMS_LABELS[order.payment_terms]}
            </span>
          </div>
          <div className="flex gap-2">
            {showConfirmed && invoiceUrl && (
              <Button variant="outline" asChild>
                <a href={invoiceUrl} target="_blank" rel="noopener noreferrer">
                  📄 Stiahnuť faktúru
                </a>
              </Button>
            )}
            {canEdit && (
              <Button variant="outline" onClick={() => navigate(`/dealer/orders/${order.id}/edit`)}>
                Editovať objednávku
              </Button>
            )}
            {order.status === "draft" && (
              <Button onClick={submitOrder}>Odoslať objednávku</Button>
            )}
            <Button variant="outline" onClick={() => navigate("/dealer")}>
              Späť
            </Button>
          </div>
        </div>

        {(order as any).delivery_address_snapshot && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Dodacie miesto</CardTitle>
            </CardHeader>
            <CardContent>
              {(() => {
                const snap = (order as any).delivery_address_snapshot;
                return (
                  <div className="text-sm">
                    <p className="font-medium">{snap.label}</p>
                    <p className="text-muted-foreground">{snap.street}, {snap.zip} {snap.city}, {snap.country}</p>
                    {(snap.contact_person || snap.phone) && (
                      <p className="text-xs text-muted-foreground mt-1">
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
            <CardHeader>
              <CardTitle className="text-base">Poznámka</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm whitespace-pre-wrap">{order.note}</p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Položky</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {items.map((item) => {
                const itemAny = item as any;
                const confirmedQty = itemAny.confirmed_quantity;
                const isConfirmedOrder = showConfirmed && confirmedQty != null;
                const isRemoved = isConfirmedOrder && confirmedQty === 0;
                const isReduced = isConfirmedOrder && confirmedQty > 0 && confirmedQty < item.quantity;
                const displayQty = isConfirmedOrder ? confirmedQty : item.quantity;
                const p = calculatePrices(Number(item.unit_price_with_vat), Number(item.discount_percent), vatRate, displayQty);

                return (
                  <div key={item.id} className={`flex flex-col border-b pb-2 last:border-b-0 text-sm ${isRemoved ? "opacity-50" : ""}`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className={`font-medium ${isRemoved ? "line-through" : ""}`}>{item.name_snapshot}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.sku_snapshot} · {isReduced ? (
                            <span>
                              <span className="line-through">{item.quantity}×</span>{" "}
                              <span className="font-medium text-foreground">{confirmedQty}×</span>
                            </span>
                          ) : (
                            <span>{displayQty}×</span>
                          )} · Zľava {Number(item.discount_percent)}%
                        </p>
                        {isRemoved && (
                          <Badge variant="destructive" className="mt-1 text-xs">Odobraté</Badge>
                        )}
                        {isReduced && (
                          <Badge variant="outline" className="mt-1 text-xs border-warning text-warning-foreground bg-warning/10">
                            Množstvo znížené
                          </Badge>
                        )}
                      </div>
                      <div className="text-right">
                        {isRemoved ? (
                          <p className="text-xs text-muted-foreground line-through">{calculatePrices(Number(item.unit_price_with_vat), Number(item.discount_percent), vatRate, item.quantity).totalWithVat.toFixed(2)} €</p>
                        ) : (
                          <>
                            <p className="font-medium">{p.totalWithVat.toFixed(2)} € s DPH</p>
                            <p className="text-xs text-muted-foreground">{p.totalWithoutVat.toFixed(2)} € bez DPH</p>
                          </>
                        )}
                      </div>
                    </div>
                    {isConfirmedOrder && itemAny.admin_note && (
                      <p className="text-xs text-muted-foreground mt-1 italic">Poznámka: {itemAny.admin_note}</p>
                    )}
                  </div>
                );
              })}
            </div>
            <Separator className="my-3" />
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span>Celkom bez DPH</span>
                <span>{totals.withoutVat.toFixed(2)} €</span>
              </div>
              <div className="flex justify-between">
                <span>DPH ({vatRate}%)</span>
                <span>{(totals.withVat - totals.withoutVat).toFixed(2)} €</span>
              </div>
              <Separator />
              <div className="flex justify-between font-bold text-base">
                <span>Celkom s DPH</span>
                <span>{totals.withVat.toFixed(2)} €</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
