import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { sk } from "date-fns/locale";
import { supabase, sbom } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, FileText, Package, Truck, Clock, Filter, X, CalendarIcon } from "lucide-react";
import { SBOM_ORDER_STATUS_LABELS, SBOM_ORDER_STATUS_COLORS } from "@/lib/sbom-constants";
import { SbomOrderStatusDots } from "@/components/sbom/SbomOrderStatusTimeline";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import type { SbomOrder, SbomOrderStatus } from "@/types/sbom";

const SUBMITTED_STATUSES: { value: SbomOrderStatus; label: string }[] = [
  { value: "sbom_prijate", label: "Prijaté" },
  { value: "sbom_potvrdene", label: "Potvrdené" },
  { value: "sbom_vybavovane", label: "Vybavované" },
  { value: "sbom_pripravene", label: "Pripravené na odoslanie" },
  { value: "sbom_odoslane", label: "Odoslané" },
];

export default function SbomDealerDashboard() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<SbomOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState<Date | undefined>(undefined);
  const [dateTo, setDateTo] = useState<Date | undefined>(undefined);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("sbom_orders")
      .select("*")
      .eq("dealer_id", user.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setOrders((data as unknown as SbomOrder[]) || []);
        setLoading(false);
      });
  }, [user]);

  const drafts = orders.filter((o) => o.status === "sbom_draft");
  const allSubmitted = orders.filter((o) => o.status !== "sbom_draft");

  const stats = useMemo(() => {
    const active = orders.filter((o) =>
      ["sbom_prijate", "sbom_potvrdene", "sbom_vybavovane", "sbom_pripravene"].includes(o.status)
    ).length;
    const shipped = orders.filter((o) => o.status === "sbom_odoslane").length;
    return { total: orders.length, active, shipped, drafts: drafts.length };
  }, [orders, drafts]);

  const filteredSubmitted = useMemo(() => {
    let list = allSubmitted;
    if (statusFilter) list = list.filter((o) => o.status === statusFilter);
    if (dateFrom) list = list.filter((o) => new Date(o.created_at) >= dateFrom);
    if (dateTo) {
      const end = new Date(dateTo);
      end.setHours(23, 59, 59);
      list = list.filter((o) => new Date(o.created_at) <= end);
    }
    return list;
  }, [allSubmitted, statusFilter, dateFrom, dateTo]);

  const hasFilters = statusFilter || dateFrom || dateTo;

  if (loading) {
    return (
      <AppLayout title="SBOM Objednávky">
        <div className="p-6 text-muted-foreground">Načítavanie...</div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="SBOM Objednávky">
      <div className="p-4 md:p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Náhradné diely</h1>
          <Link to="/dealer/sbom/orders/new">
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Nová objednávka ND
            </Button>
          </Link>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Celkom</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span className="text-2xl font-bold">{stats.total}</span>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Drafty</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className="text-2xl font-bold">{stats.drafts}</span>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Aktívne</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-muted-foreground" />
                <span className="text-2xl font-bold">{stats.active}</span>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Odoslané</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-muted-foreground" />
                <span className="text-2xl font-bold">{stats.shipped}</span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Drafts */}
        {drafts.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Rozpracované drafty</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {drafts.map((order) => (
                <Link
                  key={order.id}
                  to={`/dealer/sbom/orders/${order.id}`}
                  className="flex items-center justify-between p-3 rounded-md border hover:bg-muted/50 transition-colors"
                >
                  <div>
                    <span className="font-medium">{order.order_number}</span>
                    <span className="ml-2 text-sm text-muted-foreground">{order.model_key || ""}</span>
                  </div>
                  <Badge className={SBOM_ORDER_STATUS_COLORS[order.status]}>
                    {SBOM_ORDER_STATUS_LABELS[order.status]}
                  </Badge>
                </Link>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Submitted orders */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Odoslané objednávky</CardTitle>
              {hasFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStatusFilter(null);
                    setDateFrom(undefined);
                    setDateTo(undefined);
                  }}
                >
                  <X className="mr-1 h-3 w-3" />
                  Zrušiť filtre
                </Button>
              )}
            </div>

            <div className="flex flex-wrap gap-2 mt-2">
              <Select
                value={statusFilter || "all"}
                onValueChange={(v) => setStatusFilter(v === "all" ? null : v)}
              >
                <SelectTrigger className="w-52">
                  <Filter className="mr-2 h-3 w-3" />
                  <SelectValue placeholder="Stav" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Všetky stavy</SelectItem>
                  {SUBMITTED_STATUSES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-40", dateFrom && "text-foreground")}>
                    <CalendarIcon className="mr-2 h-3 w-3" />
                    {dateFrom ? format(dateFrom, "dd.MM.yyyy") : "Od"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar mode="single" selected={dateFrom} onSelect={setDateFrom} locale={sk} />
                </PopoverContent>
              </Popover>

              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-40", dateTo && "text-foreground")}>
                    <CalendarIcon className="mr-2 h-3 w-3" />
                    {dateTo ? format(dateTo, "dd.MM.yyyy") : "Do"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar mode="single" selected={dateTo} onSelect={setDateTo} locale={sk} />
                </PopoverContent>
              </Popover>
            </div>
          </CardHeader>
          <CardContent>
            {filteredSubmitted.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4">Žiadne objednávky</p>
            ) : (
              <div className="space-y-2">
                {filteredSubmitted.map((order) => (
                  <Link
                    key={order.id}
                    to={`/dealer/sbom/orders/${order.id}`}
                    className="flex items-center justify-between p-3 rounded-md border hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div>
                        <span className="font-medium">{order.order_number}</span>
                        <span className="ml-2 text-sm text-muted-foreground">{order.model_key || ""}</span>
                      </div>
                      <SbomOrderStatusDots status={order.status} />
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge className={SBOM_ORDER_STATUS_COLORS[order.status]}>
                        {SBOM_ORDER_STATUS_LABELS[order.status]}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(order.created_at), "dd.MM.yyyy", { locale: sk })}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
