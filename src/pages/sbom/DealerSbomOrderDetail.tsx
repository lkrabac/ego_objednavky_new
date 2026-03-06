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
import { ArrowLeft } from "lucide-react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const STATUS_LABELS: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  draft: { label: "Draft", variant: "outline" },
  prijate: { label: "Prijaté", variant: "secondary" },
  potvrdene: { label: "Potvrdené", variant: "default" },
  vybavovane: { label: "Vybavované", variant: "default" },
  pripravene_na_odoslanie: { label: "Pripravené na odoslanie", variant: "default" },
  odoslane: { label: "Odoslané", variant: "default" },
};

export default function DealerSbomOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const { data: order } = useQuery({
    queryKey: ["sbom-order", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_orders")
        .select("*, sbom_categories(name)")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  const { data: items = [] } = useQuery({
    queryKey: ["sbom-order-items", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_order_items")
        .select("*")
        .eq("sbom_order_id", id!)
        .order("article_number");
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  const { data: history = [] } = useQuery({
    queryKey: ["sbom-order-history", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_order_status_history")
        .select("*")
        .eq("sbom_order_id", id!)
        .order("changed_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  if (!order) {
    return (
      <AppLayout>
        <div className="p-6 text-muted-foreground">Načítava sa...</div>
      </AppLayout>
    );
  }

  const st = STATUS_LABELS[order.status] || { label: order.status, variant: "outline" as const };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate("/dealer/sbom")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">SBOM objednávka {order.order_number}</h1>
            <p className="text-sm text-muted-foreground">
              {(order as any).sbom_categories?.name}
              {order.model_key && ` · ${order.model_key}`}
            </p>
          </div>
          <Badge variant={st.variant} className="ml-auto">
            {st.label}
          </Badge>
        </div>

        {order.note && (
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm"><strong>Poznámka:</strong> {order.note}</p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Položky ({items.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Číslo dielu</TableHead>
                  <TableHead>Množstvo</TableHead>
                  <TableHead>Diagram</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.article_number}</TableCell>
                    <TableCell>{item.qty}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {item.diagram_code ? `D${item.diagram_code}` : "—"}
                      {item.page_index != null && ` / str. ${item.page_index + 1}`}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {history.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>História stavov</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {history.map((h) => {
                  const nst = STATUS_LABELS[h.new_status] || { label: h.new_status, variant: "outline" as const };
                  return (
                    <div key={h.id} className="flex items-center gap-3 text-sm">
                      <span className="text-muted-foreground">
                        {new Date(h.changed_at).toLocaleString("sk-SK")}
                      </span>
                      {h.old_status && (
                        <>
                          <Badge variant="outline">{STATUS_LABELS[h.old_status]?.label || h.old_status}</Badge>
                          <span>→</span>
                        </>
                      )}
                      <Badge variant={nst.variant}>{nst.label}</Badge>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppLayout>
  );
}
