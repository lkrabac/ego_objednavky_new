import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { format } from "date-fns";
import { sk } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft } from "lucide-react";
import { SBOM_ORDER_STATUS_LABELS, SBOM_ORDER_STATUS_COLORS } from "@/lib/sbom-constants";
import { SbomOrderStatusTimeline } from "@/components/sbom/SbomOrderStatusTimeline";
import { toast } from "sonner";
import type { SbomOrder, SbomOrderItem, SbomOrderStatusHistory } from "@/types/sbom";

export default function SbomDealerOrderDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [order, setOrder] = useState<SbomOrder | null>(null);
  const [items, setItems] = useState<SbomOrderItem[]>([]);
  const [history, setHistory] = useState<SbomOrderStatusHistory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    Promise.all([
      supabase.from("sbom_orders").select("*").eq("id", id).single(),
      supabase.from("sbom_order_items").select("*").eq("order_id", id).order("created_at"),
      supabase.from("sbom_order_status_history").select("*").eq("order_id", id).order("changed_at"),
    ]).then(([orderRes, itemsRes, historyRes]) => {
      setOrder((orderRes.data as unknown as SbomOrder) || null);
      setItems((itemsRes.data as unknown as SbomOrderItem[]) || []);
      setHistory((historyRes.data as unknown as SbomOrderStatusHistory[]) || []);
      setLoading(false);
    });
  }, [id]);

  async function handleSubmit() {
    if (!order || !user) return;
    const { error } = await supabase
      .from("sbom_orders")
      .update({ status: "sbom_prijate", updated_at: new Date().toISOString() })
      .eq("id", order.id);

    if (error) {
      toast.error("Chyba pri odosielaní");
      return;
    }

    await supabase.from("sbom_order_status_history").insert({
      order_id: order.id,
      old_status: order.status,
      new_status: "sbom_prijate",
      changed_by: user.id,
    });

    supabase.functions.invoke("notify-sbom-order", {
      body: {
        orderNumber: order.order_number,
        companyName: "",
        categoryName: "",
        documentTitle: "",
        modelKey: order.model_key || "",
        note: order.note,
        items: items.map((i) => ({
          article_number: i.article_number,
          part_number: i.part_number,
          description: i.description,
          quantity: i.quantity,
        })),
      },
    }).catch(console.error);

    toast.success("Objednávka odoslaná");
    setOrder({ ...order, status: "sbom_prijate" });
  }

  if (loading) {
    return (
      <AppLayout title="SBOM Detail">
        <div className="p-6 text-muted-foreground">Načítavanie...</div>
      </AppLayout>
    );
  }

  if (!order) {
    return (
      <AppLayout title="SBOM Detail">
        <div className="p-6">Objednávka nenájdená</div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title={`SBOM ${order.order_number}`}>
      <div className="p-4 md:p-6 space-y-6">
        <div className="flex items-center gap-4">
          <Link to="/dealer/sbom">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold">{order.order_number}</h1>
            <Badge className={SBOM_ORDER_STATUS_COLORS[order.status]}>
              {SBOM_ORDER_STATUS_LABELS[order.status]}
            </Badge>
          </div>
          {order.status === "sbom_draft" && (
            <Button className="ml-auto" onClick={handleSubmit}>
              Odoslať objednávku
            </Button>
          )}
        </div>

        {/* Timeline */}
        <Card>
          <CardContent className="pt-6">
            <SbomOrderStatusTimeline currentStatus={order.status} history={history} />
          </CardContent>
        </Card>

        {/* Info */}
        <Card>
          <CardContent className="pt-6">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <span className="text-muted-foreground">Model:</span>
              <span className="font-mono font-medium">{order.model_key || "—"}</span>
              <span className="text-muted-foreground">Vytvorené:</span>
              <span>{format(new Date(order.created_at), "dd.MM.yyyy HH:mm", { locale: sk })}</span>
              {order.note && (
                <>
                  <span className="text-muted-foreground">Poznámka:</span>
                  <span>{order.note}</span>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Items */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Položky ({items.length} dielov,{" "}
              {items.reduce((sum, i) => sum + i.quantity, 0)} ks)
            </CardTitle>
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
                {items.map((item) => (
                  <tr key={item.id} className="border-b">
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

        {/* Status history */}
        {history.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">História zmien</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {history.map((h) => (
                  <div key={h.id} className="text-sm flex items-center gap-2">
                    <span className="text-muted-foreground">
                      {format(new Date(h.changed_at), "dd.MM.yyyy HH:mm", { locale: sk })}
                    </span>
                    {h.old_status && (
                      <>
                        <Badge variant="outline" className="text-xs">
                          {SBOM_ORDER_STATUS_LABELS[h.old_status]}
                        </Badge>
                        <span>→</span>
                      </>
                    )}
                    <Badge variant="outline" className="text-xs">
                      {SBOM_ORDER_STATUS_LABELS[h.new_status]}
                    </Badge>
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
