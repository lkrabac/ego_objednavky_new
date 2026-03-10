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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Download, Eye } from "lucide-react";
import {
  SBOM_ORDER_STATUS_LABELS,
  SBOM_ORDER_STATUS_COLORS,
  SBOM_STATUS_TRANSITIONS,
} from "@/lib/sbom-constants";
import { SbomOrderStatusTimeline } from "@/components/sbom/SbomOrderStatusTimeline";
import { toast } from "sonner";
import type { SbomOrder, SbomOrderItem, SbomOrderStatusHistory, SbomOrderStatus } from "@/types/sbom";

export default function SbomAdminOrderDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [order, setOrder] = useState<SbomOrder | null>(null);
  const [items, setItems] = useState<SbomOrderItem[]>([]);
  const [history, setHistory] = useState<SbomOrderStatusHistory[]>([]);
  const [dealerName, setDealerName] = useState("—");
  const [loading, setLoading] = useState(true);
  const [newStatus, setNewStatus] = useState<SbomOrderStatus | null>(null);

  useEffect(() => {
    if (!id) return;
    Promise.all([
      supabase.from("sbom_orders").select("*").eq("id", id).single(),
      supabase.from("sbom_order_items").select("*").eq("order_id", id).order("created_at"),
      supabase.from("sbom_order_status_history").select("*").eq("order_id", id).order("changed_at"),
    ]).then(async ([orderRes, itemsRes, historyRes]) => {
      const orderData = orderRes.data as unknown as SbomOrder;
      setOrder(orderData || null);
      setItems((itemsRes.data as unknown as SbomOrderItem[]) || []);
      setHistory((historyRes.data as unknown as SbomOrderStatusHistory[]) || []);

      if (orderData?.dealer_id) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("company_name")
          .eq("id", orderData.dealer_id)
          .single();
        setDealerName(profile?.company_name || "—");
      }
      setLoading(false);
    });
  }, [id]);

  async function handleStatusChange() {
    if (!order || !newStatus || !user) return;

    const { error } = await supabase
      .from("sbom_orders")
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq("id", order.id);

    if (error) {
      toast.error("Chyba pri zmene stavu");
      return;
    }

    const historyEntry = {
      order_id: order.id,
      old_status: order.status,
      new_status: newStatus,
      changed_by: user.id,
    };

    await supabase.from("sbom_order_status_history").insert(historyEntry);

    setOrder({ ...order, status: newStatus });
    setHistory([
      ...history,
      { ...historyEntry, id: "", changed_at: new Date().toISOString() },
    ]);
    setNewStatus(null);
    toast.success("Stav zmenený");
  }

  function handleExportCsv() {
    if (!order || items.length === 0) return;

    const header = "Článok;Part No.;Popis;Ks;Strana\n";
    const rows = items
      .map(
        (i) =>
          `${i.article_number};${i.part_number || ""};${i.description || ""};${i.quantity};${
            i.source_page_index !== null ? i.source_page_index + 1 : ""
          }`
      )
      .join("\n");

    const blob = new Blob(["\uFEFF" + header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${order.order_number}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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

  const transitions = SBOM_STATUS_TRANSITIONS[order.status] || [];

  return (
    <AppLayout title={`SBOM ${order.order_number}`}>
      <div className="p-4 md:p-6 space-y-6">
        <div className="flex items-center gap-4">
          <Link to="/admin/sbom">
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
          <div className="ml-auto flex items-center gap-2">
            <Button variant="outline" onClick={handleExportCsv}>
              <Download className="mr-2 h-4 w-4" /> CSV
            </Button>
          </div>
        </div>

        {/* Timeline */}
        <Card>
          <CardContent className="pt-6">
            <SbomOrderStatusTimeline currentStatus={order.status} history={history} />
          </CardContent>
        </Card>

        {/* Status change */}
        {transitions.length > 0 && (
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">Zmeniť stav:</span>
                <Select
                  value={newStatus || ""}
                  onValueChange={(v) => setNewStatus(v as SbomOrderStatus)}
                >
                  <SelectTrigger className="w-56">
                    <SelectValue placeholder="Vyberte nový stav" />
                  </SelectTrigger>
                  <SelectContent>
                    {transitions.map((s) => (
                      <SelectItem key={s} value={s}>
                        {SBOM_ORDER_STATUS_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button onClick={handleStatusChange} disabled={!newStatus}>
                  Uložiť
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Info */}
        <Card>
          <CardContent className="pt-6">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <span className="text-muted-foreground">Dealer:</span>
              <span className="font-medium">{dealerName}</span>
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
              Položky ({items.length} dielov, {items.reduce((sum, i) => sum + i.quantity, 0)} ks)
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
                  <th className="p-2">Diagram</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b">
                    <td className="p-2 font-mono">{item.article_number}</td>
                    <td className="p-2 text-muted-foreground">{item.part_number || "—"}</td>
                    <td className="p-2 text-muted-foreground">{item.description || "—"}</td>
                    <td className="p-2 text-center">{item.quantity}</td>
                    <td className="p-2">
                      {item.source_page_index !== null && order.document_id && (
                        <Link
                          to={`/admin/sbom/documents/${order.document_id}?page=${item.source_page_index}`}
                          className="text-primary hover:underline inline-flex items-center gap-1"
                        >
                          <Eye className="h-3 w-3" />
                          Str. {item.source_page_index + 1}
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* History */}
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
