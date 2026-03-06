import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { sk } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, FileText, Package, Truck, Clock, Filter, X, CalendarIcon } from "lucide-react";
import { ORDER_STATUS_LABELS, ORDER_STATUS_COLORS } from "@/lib/constants";
import { OrderStatusDots } from "@/components/OrderStatusTimeline";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import type { Database } from "@/integrations/supabase/types";

type Order = Database["public"]["Tables"]["orders"]["Row"];
type OrderStatus = Database["public"]["Enums"]["order_status"];

const SUBMITTED_STATUSES: { value: OrderStatus; label: string }[] = [
  { value: "prijate", label: "Prijaté" },
  { value: "potvrdene", label: "Potvrdené" },
  { value: "vybavovane", label: "Vybavované" },
  { value: "pripravene_na_odoslanie", label: "Pripravené na odoslanie" },
  { value: "odoslane", label: "Odoslané" },
];

export default function DealerDashboard() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState<Date | undefined>(undefined);
  const [dateTo, setDateTo] = useState<Date | undefined>(undefined);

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
  const allSubmitted = orders.filter((o) => o.status !== "draft");

  const stats = useMemo(() => {
    const active = orders.filter((o) =>
      ["prijate", "potvrdene", "vybavovane", "pripravene_na_odoslanie"].includes(o.status)
    ).length;
    const shipped = orders.filter((o) => o.status === "odoslane").length;
    return { total: orders.length, active, shipped, drafts: drafts.length };
  }, [orders, drafts.length]);

  const filteredSubmitted = useMemo(() => {
    let result = allSubmitted;
    if (statusFilter) {
      result = result.filter((o) => o.status === statusFilter);
    }
    if (dateFrom) {
      result = result.filter((o) => new Date(o.created_at) >= dateFrom);
    }
    if (dateTo) {
      const end = new Date(dateTo);
      end.setHours(23, 59, 59, 999);
      result = result.filter((o) => new Date(o.created_at) <= end);
    }
    return result;
  }, [allSubmitted, statusFilter, dateFrom, dateTo]);

  const hasFilters = statusFilter || dateFrom || dateTo;

  const clearFilters = () => {
    setStatusFilter(null);
    setDateFrom(undefined);
    setDateTo(undefined);
  };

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

        {/* Stats cards */}
        {!loading && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard icon={<Package className="h-5 w-5 text-primary" />} label="Celkom" value={stats.total} />
            <StatCard icon={<Clock className="h-5 w-5 text-warning" />} label="Aktívne" value={stats.active} />
            <StatCard icon={<Truck className="h-5 w-5 text-success" />} label="Odoslané" value={stats.shipped} />
            <StatCard icon={<FileText className="h-5 w-5 text-muted-foreground" />} label="Drafty" value={stats.drafts} />
          </div>
        )}

        {loading ? (
          <p className="text-muted-foreground">Načítavam...</p>
        ) : (
          <>
            <OrderSection title="Drafty (neodoslané)" orders={drafts} emptyText="Žiadne drafty" />

            {/* Filters */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg">Odoslané / História</CardTitle>
                  {hasFilters && (
                    <Button variant="ghost" size="sm" onClick={clearFilters}>
                      <X className="mr-1 h-3 w-3" />
                      Zrušiť filtre
                    </Button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <div className="flex items-center gap-2">
                    <Filter className="h-4 w-4 text-muted-foreground" />
                    <Select value={statusFilter || "all"} onValueChange={(v) => setStatusFilter(v === "all" ? null : v)}>
                      <SelectTrigger className="w-[200px] h-9">
                        <SelectValue placeholder="Všetky stavy" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Všetky stavy</SelectItem>
                        {SUBMITTED_STATUSES.map((s) => (
                          <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <DatePickerField label="Od" date={dateFrom} onSelect={setDateFrom} />
                  <DatePickerField label="Do" date={dateTo} onSelect={setDateTo} />
                </div>
              </CardHeader>
              <CardContent>
                {filteredSubmitted.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {hasFilters ? "Žiadne objednávky zodpovedajúce filtrom" : "Žiadne objednávky"}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {filteredSubmitted.map((order) => (
                      <OrderRow key={order.id} order={order} />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppLayout>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        {icon}
        <div>
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function DatePickerField({ label, date, onSelect }: { label: string; date: Date | undefined; onSelect: (d: Date | undefined) => void }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={cn("h-9 w-[150px] justify-start text-left font-normal", !date && "text-muted-foreground")}>
          <CalendarIcon className="mr-2 h-3 w-3" />
          {date ? format(date, "d.M.yyyy") : label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar mode="single" selected={date} onSelect={onSelect} initialFocus className={cn("p-3 pointer-events-auto")} />
      </PopoverContent>
    </Popover>
  );
}

function OrderRow({ order }: { order: Order }) {
  return (
    <Link
      to={`/dealer/orders/${order.id}`}
      className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted/50 transition-colors"
    >
      <div className="flex items-center gap-3">
        <span className="font-mono text-sm font-medium">{order.order_number}</span>
        <Badge className={ORDER_STATUS_COLORS[order.status]}>
          {ORDER_STATUS_LABELS[order.status]}
        </Badge>
        {order.status !== "draft" && <OrderStatusDots status={order.status} />}
        {order.is_backorder && (
          <Badge variant="outline" className="text-xs border-orange-500 text-orange-600 bg-orange-50">Backorder</Badge>
        )}
        {order.invoice_url && <FileText className="h-4 w-4 text-muted-foreground" />}
      </div>
      <span className="text-xs text-muted-foreground">
        {new Date(order.created_at).toLocaleDateString("sk-SK")}
      </span>
    </Link>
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
              <OrderRow key={order.id} order={order} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
