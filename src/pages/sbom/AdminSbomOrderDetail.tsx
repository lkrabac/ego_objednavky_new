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
import { ArrowLeft, Download, Eye } from "lucide-react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { SBOM_STATUS_LABELS, SBOM_STATUS_TRANSITIONS } from "@/lib/sbom-constants";
import { SbomOrderStatusTimeline } from "@/components/sbom/SbomOrderStatusTimeline";

export default function AdminSbomOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const { data: order } = useQuery({
    queryKey: ["sbom-order", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_orders")
        .select("*, sbom_categories(name), profiles(company_name, email)")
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

  // Find document for "Show on diagram" link
  const { data: documents = [] } = useQuery({
    queryKey: ["sbom-docs-for-category", order?.category_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_documents")
        .select("id")
        .eq("category_id", order!.category_id!)
        .eq("status", "ready")
        .limit(1);
      if (error) throw error;
      return data;
    },
    enabled: !!order?.category_id,
  });

  const changeStatus = useMutation({
    mutationFn: async (newStatus: string) => {
      const { error: updateError } = await supabase
        .from("sbom_orders")
        .update({ status: newStatus as any })
        .eq("id", id!);
      if (updateError) throw updateError;

      await supabase.from("sbom_order_status_history").insert({
        sbom_order_id: id!,
        old_status: order!.status as any,
        new_status: newStatus as any,
        changed_by: user!.id,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-order", id] });
      queryClient.invalidateQueries({ queryKey: ["sbom-order-history", id] });
      toast.success("Stav zmenený");
    },
    onError: (err: any) => toast.error(err.message),
  });

  // CSV export for items
  const exportItemsCsv = () => {
    const header = "Číslo dielu,Množstvo,Diagram,Strana\n";
    const rows = items
      .map((i) => `${i.article_number},${i.qty},${i.diagram_code || ""},${i.page_index != null ? i.page_index + 1 : ""}`)
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sbom-${order?.order_number || id}-polozky.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!order) {
    return (
      <AppLayout>
        <div className="p-6 text-muted-foreground">Načítava sa...</div>
      </AppLayout>
    );
  }

  const st = SBOM_STATUS_LABELS[order.status] || { label: order.status, variant: "outline" as const };
  const nextStatuses = SBOM_STATUS_TRANSITIONS[order.status] || [];
  const docId = documents[0]?.id;

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate("/admin/sbom")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">SBOM {order.order_number}</h1>
            <p className="text-sm text-muted-foreground">
              {(order as any).profiles?.company_name} · {(order as any).sbom_categories?.name}
              {order.model_key && ` · ${order.model_key}`}
            </p>
          </div>
          <Badge variant={st.variant} className="ml-auto text-sm">
            {st.label}
          </Badge>
        </div>

        {/* Status timeline */}
        <Card>
          <CardContent className="pt-4">
            <SbomOrderStatusTimeline currentStatus={order.status} history={history} />
          </CardContent>
        </Card>

        {/* Status change */}
        {nextStatuses.length > 0 && (
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium">Zmeniť stav:</span>
                {nextStatuses.map((ns) => {
                  const nst = SBOM_STATUS_LABELS[ns];
                  return (
                    <Button
                      key={ns}
                      size="sm"
                      onClick={() => changeStatus.mutate(ns)}
                      disabled={changeStatus.isPending}
                    >
                      {nst?.label || ns}
                    </Button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {order.note && (
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm"><strong>Poznámka:</strong> {order.note}</p>
            </CardContent>
          </Card>
        )}

        {/* Items */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle>Položky ({items.length})</CardTitle>
              <Button variant="outline" size="sm" onClick={exportItemsCsv} disabled={items.length === 0}>
                <Download className="mr-1 h-3 w-3" />
                CSV
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Číslo dielu</TableHead>
                  <TableHead>Množstvo</TableHead>
                  <TableHead>Diagram</TableHead>
                  <TableHead className="w-20"></TableHead>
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
                    <TableCell>
                      {docId && item.page_index != null && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() =>
                            navigate(`/admin/sbom/documents/${docId}?page=${item.page_index}`)
                          }
                        >
                          <Eye className="mr-1 h-3 w-3" />
                          Diagram
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Status history */}
        {history.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Audit história</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {history.map((h) => {
                  const nst = SBOM_STATUS_LABELS[h.new_status] || { label: h.new_status, variant: "outline" as const };
                  return (
                    <div key={h.id} className="flex items-center gap-3 text-sm">
                      <span className="text-muted-foreground min-w-[140px]">
                        {new Date(h.changed_at).toLocaleString("sk-SK")}
                      </span>
                      {h.old_status && (
                        <>
                          <Badge variant="outline">{SBOM_STATUS_LABELS[h.old_status]?.label || h.old_status}</Badge>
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
