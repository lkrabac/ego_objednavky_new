import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, FileText } from "lucide-react";
import { ORDER_STATUS_LABELS, ORDER_STATUS_COLORS } from "@/lib/constants";
import { OrderStatusDots } from "@/components/OrderStatusTimeline";
import type { Database } from "@/integrations/supabase/types";

type Order = Database["public"]["Tables"]["orders"]["Row"];

export default function DealerDashboard() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("orders")
      .select("*")
      .eq("dealer_id", user.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setOrders(data || []);
        setLoading(false);
      });
  }, [user]);

  const drafts = orders.filter((o) => o.status === "draft");
  const submitted = orders.filter((o) => o.status !== "draft");

  return (
    <AppLayout title="Dealer Dashboard">
      <div className="space-y-6 max-w-5xl">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold">Moje objednávky</h2>
          <Button asChild>
            <Link to="/dealer/orders/new">
              <Plus className="mr-2 h-4 w-4" />
              Nová objednávka
            </Link>
          </Button>
        </div>

        {loading ? (
          <p className="text-muted-foreground">Načítavam...</p>
        ) : (
          <>
            <OrderSection title="Drafty (neodoslané)" orders={drafts} emptyText="Žiadne drafty" />
            <OrderSection title="Odoslané / História" orders={submitted} emptyText="Žiadne objednávky" />
          </>
        )}
      </div>
    </AppLayout>
  );
}

function OrderSection({ title, orders, emptyText }: { title: string; orders: Order[]; emptyText: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyText}</p>
        ) : (
          <div className="space-y-2">
            {orders.map((order) => (
              <Link
                key={order.id}
                to={`/dealer/orders/${order.id}`}
                className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-medium">{order.order_number}</span>
                  <Badge className={ORDER_STATUS_COLORS[order.status]}>
                    {ORDER_STATUS_LABELS[order.status]}
                  </Badge>
                  {order.status !== "draft" && (
                    <OrderStatusDots status={order.status} />
                  )}
                  {(order as any).is_backorder && (
                    <Badge variant="outline" className="text-xs border-orange-500 text-orange-600 bg-orange-50">Backorder</Badge>
                  )}
                  {(order as any).invoice_url && (
                    <FileText className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(order.created_at).toLocaleDateString("sk-SK")}
                </span>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
