import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ORDER_STATUS_LABELS, ORDER_STATUS_COLORS, ORDERED_STATUSES } from "@/lib/constants";
import type { Database } from "@/integrations/supabase/types";
import { Search } from "lucide-react";

type Order = Database["public"]["Tables"]["orders"]["Row"];
type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export default function AdminDashboard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    Promise.all([
      supabase.from("orders").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("*"),
    ]).then(([ordersRes, profilesRes]) => {
      setOrders(ordersRes.data || []);
      const pMap: Record<string, Profile> = {};
      (profilesRes.data || []).forEach((p) => (pMap[p.id] = p));
      setProfiles(pMap);
      setLoading(false);
    });
  }, []);

  const filtered = orders.filter((o) => {
    if (statusFilter !== "all" && o.status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      const dealerName = profiles[o.dealer_id]?.company_name?.toLowerCase() || "";
      if (!o.order_number.toLowerCase().includes(q) && !dealerName.includes(q)) return false;
    }
    return true;
  });

  return (
    <AppLayout title="Všetky objednávky">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Hľadať podľa čísla objednávky alebo dealera..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[220px]">
              <SelectValue placeholder="Všetky stavy" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Všetky stavy</SelectItem>
              {ORDERED_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {ORDER_STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <p className="text-muted-foreground">Načítavam...</p>
        ) : filtered.length === 0 ? (
          <p className="text-muted-foreground">Žiadne objednávky</p>
        ) : (
          <div className="rounded-lg border">
            <div className="grid grid-cols-[1fr_1fr_auto_auto] gap-4 p-3 text-xs font-medium text-muted-foreground border-b bg-muted/30">
              <span>Objednávka</span>
              <span>Dealer</span>
              <span>Stav</span>
              <span>Dátum</span>
            </div>
            {filtered.map((order) => (
              <Link
                key={order.id}
                to={`/admin/orders/${order.id}`}
                className="grid grid-cols-[1fr_1fr_auto_auto] gap-4 p-3 hover:bg-muted/30 transition-colors border-b last:border-b-0 items-center"
              >
                <span className="font-mono text-sm font-medium">{order.order_number}</span>
                {(order as any).is_backorder && (
                  <Badge variant="outline" className="text-xs border-orange-500 text-orange-600 bg-orange-50">Backorder</Badge>
                )}
                <span className="text-sm truncate">{profiles[order.dealer_id]?.company_name || "—"}</span>
                <Badge className={ORDER_STATUS_COLORS[order.status]}>
                  {ORDER_STATUS_LABELS[order.status]}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {new Date(order.created_at).toLocaleDateString("sk-SK")}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
