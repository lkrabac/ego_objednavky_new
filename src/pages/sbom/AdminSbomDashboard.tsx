import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Download, Search } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { SBOM_STATUS_LABELS } from "@/lib/sbom-constants";

export default function AdminSbomDashboard() {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState("all");
  const [dealerFilter, setDealerFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Fetch orders with dealer profiles
  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["admin-sbom-orders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_orders")
        .select("*, sbom_categories(name), profiles(company_name)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // Fetch categories for filter
  const { data: categories = [] } = useQuery({
    queryKey: ["sbom-categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("sbom_categories").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });

  // Fetch items for search by article number
  const { data: allItems = [] } = useQuery({
    queryKey: ["admin-sbom-items-search", searchQuery],
    queryFn: async () => {
      if (!searchQuery.trim()) return [];
      const { data, error } = await supabase
        .from("sbom_order_items")
        .select("sbom_order_id, article_number")
        .ilike("article_number", `%${searchQuery.trim()}%`);
      if (error) throw error;
      return data;
    },
    enabled: searchQuery.trim().length > 0,
  });

  const matchingOrderIds = searchQuery.trim()
    ? new Set(allItems.map((i) => i.sbom_order_id))
    : null;

  // Unique dealers from orders
  const dealers = Array.from(
    new Map(
      orders.map((o) => [o.dealer_id, (o as any).profiles?.company_name || o.dealer_id])
    )
  );

  // Filter
  const filtered = orders.filter((o) => {
    if (statusFilter !== "all" && o.status !== statusFilter) return false;
    if (dealerFilter !== "all" && o.dealer_id !== dealerFilter) return false;
    if (categoryFilter !== "all" && o.category_id !== categoryFilter) return false;
    if (matchingOrderIds && !matchingOrderIds.has(o.id)) return false;
    return true;
  });

  // CSV export
  const exportCsv = () => {
    const header = "Číslo objednávky,Dealer,Kategória,Model,Stav,Dátum\n";
    const rows = filtered
      .map((o) => {
        const dealer = (o as any).profiles?.company_name || "";
        const cat = (o as any).sbom_categories?.name || "";
        return `${o.order_number},"${dealer}","${cat}",${o.model_key || ""},${SBOM_STATUS_LABELS[o.status]?.label || o.status},${new Date(o.created_at).toLocaleDateString("sk-SK")}`;
      })
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sbom-objednavky-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">SBOM objednávky</h1>
          <Button variant="outline" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="pt-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Stav" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Všetky stavy</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="prijate">Prijaté</SelectItem>
                  <SelectItem value="potvrdene">Potvrdené</SelectItem>
                  <SelectItem value="vybavovane">Vybavované</SelectItem>
                  <SelectItem value="pripravene_na_odoslanie">Pripravené</SelectItem>
                  <SelectItem value="odoslane">Odoslané</SelectItem>
                </SelectContent>
              </Select>

              <Select value={dealerFilter} onValueChange={setDealerFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Dealer" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Všetci dealeri</SelectItem>
                  {dealers.map(([id, name]) => (
                    <SelectItem key={id} value={id}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Kategória" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Všetky kategórie</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Hľadať číslo dielu..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Orders table */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{filtered.length} objednávok</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-muted-foreground">Načítava sa...</p>
            ) : filtered.length === 0 ? (
              <p className="text-muted-foreground">Žiadne objednávky.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Číslo</TableHead>
                    <TableHead>Dealer</TableHead>
                    <TableHead>Kategória</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead>Stav</TableHead>
                    <TableHead>Dátum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((order) => {
                    const st = SBOM_STATUS_LABELS[order.status] || { label: order.status, variant: "outline" as const };
                    return (
                      <TableRow
                        key={order.id}
                        className="cursor-pointer"
                        onClick={() => navigate(`/admin/sbom/orders/${order.id}`)}
                      >
                        <TableCell className="font-medium">{order.order_number}</TableCell>
                        <TableCell>{(order as any).profiles?.company_name || "—"}</TableCell>
                        <TableCell>{(order as any).sbom_categories?.name || "—"}</TableCell>
                        <TableCell>{order.model_key || "—"}</TableCell>
                        <TableCell>
                          <Badge variant={st.variant}>{st.label}</Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {new Date(order.created_at).toLocaleDateString("sk-SK")}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
