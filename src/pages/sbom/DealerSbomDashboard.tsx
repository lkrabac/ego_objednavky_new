import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import { Plus, FileText, ShoppingCart, Clock, CheckCircle, Truck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useState } from "react";

const STATUS_LABELS: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  draft: { label: "Draft", variant: "outline" },
  prijate: { label: "Prijaté", variant: "secondary" },
  potvrdene: { label: "Potvrdené", variant: "default" },
  vybavovane: { label: "Vybavované", variant: "default" },
  pripravene_na_odoslanie: { label: "Pripravené", variant: "default" },
  odoslane: { label: "Odoslané", variant: "default" },
};

export default function DealerSbomDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["dealer-sbom-orders", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_orders")
        .select("*, sbom_categories(name)")
        .eq("dealer_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const filtered = statusFilter === "all" ? orders : orders.filter((o) => o.status === statusFilter);

  const stats = {
    total: orders.length,
    drafts: orders.filter((o) => o.status === "draft").length,
    active: orders.filter((o) => ["prijate", "potvrdene", "vybavovane"].includes(o.status)).length,
    shipped: orders.filter((o) => o.status === "odoslane").length,
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Náhradné diely (SBOM)</h1>
          <Button onClick={() => navigate("/dealer/sbom/orders/new")}>
            <Plus className="mr-2 h-4 w-4" />
            Nová objednávka dielov
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-3">
                <FileText className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{stats.total}</p>
                  <p className="text-xs text-muted-foreground">Celkom</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-3">
                <ShoppingCart className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{stats.drafts}</p>
                  <p className="text-xs text-muted-foreground">Drafty</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-3">
                <Clock className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{stats.active}</p>
                  <p className="text-xs text-muted-foreground">Aktívne</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-3">
                <Truck className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-bold">{stats.shipped}</p>
                  <p className="text-xs text-muted-foreground">Odoslané</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Orders list */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle>SBOM objednávky</CardTitle>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Všetky</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="prijate">Prijaté</SelectItem>
                  <SelectItem value="potvrdene">Potvrdené</SelectItem>
                  <SelectItem value="vybavovane">Vybavované</SelectItem>
                  <SelectItem value="odoslane">Odoslané</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-muted-foreground">Načítava sa...</p>
            ) : filtered.length === 0 ? (
              <p className="text-muted-foreground">
                {orders.length === 0
                  ? "Zatiaľ nemáte žiadne SBOM objednávky."
                  : "Žiadne objednávky pre zvolený filter."}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Číslo</TableHead>
                    <TableHead>Kategória</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead>Stav</TableHead>
                    <TableHead>Dátum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((order) => {
                    const st = STATUS_LABELS[order.status] || { label: order.status, variant: "outline" as const };
                    return (
                      <TableRow
                        key={order.id}
                        className="cursor-pointer"
                        onClick={() => navigate(`/dealer/sbom/orders/${order.id}`)}
                      >
                        <TableCell className="font-medium">{order.order_number}</TableCell>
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
