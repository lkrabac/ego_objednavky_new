import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { sk } from "date-fns/locale";
import { supabase, sbom } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CalendarIcon, Filter, Search, X } from "lucide-react";
import { SBOM_ORDER_STATUS_LABELS, SBOM_ORDER_STATUS_COLORS } from "@/lib/sbom-constants";
import { SbomOrderStatusDots } from "@/components/sbom/SbomOrderStatusTimeline";
import { cn } from "@/lib/utils";
import { removeDiacritics } from "@/lib/constants";
import type { SbomOrder, SbomOrderStatus } from "@/types/sbom";

interface OrderWithDealer extends SbomOrder {
  dealer_company?: string;
}

const ALL_STATUSES: { value: SbomOrderStatus; label: string }[] = [
  { value: "sbom_draft", label: "Draft" },
  { value: "sbom_prijate", label: "Prijaté" },
  { value: "sbom_potvrdene", label: "Potvrdené" },
  { value: "sbom_vybavovane", label: "Vybavované" },
  { value: "sbom_pripravene", label: "Pripravené" },
  { value: "sbom_odoslane", label: "Odoslané" },
];

export default function SbomAdminDashboard() {
  const [orders, setOrders] = useState<OrderWithDealer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState<Date | undefined>(undefined);
  const [dateTo, setDateTo] = useState<Date | undefined>(undefined);
  const [articleSearch, setArticleSearch] = useState("");
  const [articleOrderIds, setArticleOrderIds] = useState<string[] | null>(null);

  useEffect(() => {
    async function load() {
      const { data: ordersData } = await sbom
        .from("sbom_orders")
        .select("*")
        .order("created_at", { ascending: false });

      const sbomOrders = (ordersData as unknown as SbomOrder[]) || [];

      // Fetch dealer names
      const dealerIds = [...new Set(sbomOrders.map((o) => o.dealer_id))];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, company_name")
        .in("id", dealerIds);

      const profileMap = new Map((profiles || []).map((p) => [p.id, p.company_name]));

      setOrders(
        sbomOrders.map((o) => ({
          ...o,
          dealer_company: profileMap.get(o.dealer_id) || "—",
        }))
      );
      setLoading(false);
    }
    load();
  }, []);

  // Article search
  async function handleArticleSearch() {
    if (!articleSearch.trim()) {
      setArticleOrderIds(null);
      return;
    }
    const { data } = await sbom
      .from("sbom_order_items")
      .select("order_id")
      .ilike("article_number", `%${articleSearch.trim()}%`);

    const ids = [...new Set((data || []).map((d: any) => d.order_id))] as string[];
    setArticleOrderIds(ids);
  }

  const filtered = useMemo(() => {
    let list = orders;

    if (statusFilter) list = list.filter((o) => o.status === statusFilter);
    if (dateFrom) list = list.filter((o) => new Date(o.created_at) >= dateFrom);
    if (dateTo) {
      const end = new Date(dateTo);
      end.setHours(23, 59, 59);
      list = list.filter((o) => new Date(o.created_at) <= end);
    }
    if (searchText.trim()) {
      const q = removeDiacritics(searchText);
      list = list.filter(
        (o) =>
          removeDiacritics(o.order_number).includes(q) ||
          removeDiacritics(o.dealer_company || "").includes(q) ||
          removeDiacritics(o.model_key || "").includes(q)
      );
    }
    if (articleOrderIds !== null) {
      list = list.filter((o) => articleOrderIds.includes(o.id));
    }

    return list;
  }, [orders, statusFilter, dateFrom, dateTo, searchText, articleOrderIds]);

  const hasFilters = statusFilter || dateFrom || dateTo || searchText || articleOrderIds !== null;

  return (
    <AppLayout title="SBOM Objednávky">
      <div className="p-4 md:p-6 space-y-4">
        <h1 className="text-2xl font-bold">SBOM Objednávky</h1>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Filtre</CardTitle>
              {hasFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStatusFilter(null);
                    setDateFrom(undefined);
                    setDateTo(undefined);
                    setSearchText("");
                    setArticleSearch("");
                    setArticleOrderIds(null);
                  }}
                >
                  <X className="mr-1 h-3 w-3" /> Zrušiť
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              <Input
                placeholder="Hľadať (číslo, dealer, model)..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                className="w-64"
              />

              <Select
                value={statusFilter || "all"}
                onValueChange={(v) => setStatusFilter(v === "all" ? null : v)}
              >
                <SelectTrigger className="w-48">
                  <Filter className="mr-2 h-3 w-3" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Všetky stavy</SelectItem>
                  {ALL_STATUSES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-36", dateFrom && "text-foreground")}>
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
                  <Button variant="outline" className={cn("w-36", dateTo && "text-foreground")}>
                    <CalendarIcon className="mr-2 h-3 w-3" />
                    {dateTo ? format(dateTo, "dd.MM.yyyy") : "Do"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar mode="single" selected={dateTo} onSelect={setDateTo} locale={sk} />
                </PopoverContent>
              </Popover>

              <div className="flex gap-1">
                <Input
                  placeholder="Hľadať článok..."
                  value={articleSearch}
                  onChange={(e) => setArticleSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleArticleSearch()}
                  className="w-44"
                />
                <Button variant="outline" size="icon" onClick={handleArticleSearch}>
                  <Search className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            {loading ? (
              <p className="text-muted-foreground">Načítavanie...</p>
            ) : filtered.length === 0 ? (
              <p className="text-muted-foreground">Žiadne objednávky</p>
            ) : (
              <div className="space-y-2">
                {filtered.map((order) => (
                  <Link
                    key={order.id}
                    to={`/admin/sbom/orders/${order.id}`}
                    className="flex items-center justify-between p-3 rounded-md border hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div>
                        <span className="font-medium">{order.order_number}</span>
                        <span className="ml-2 text-sm text-muted-foreground">
                          {order.dealer_company}
                        </span>
                      </div>
                      {order.model_key && (
                        <Badge variant="outline" className="font-mono text-xs">
                          {order.model_key}
                        </Badge>
                      )}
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
