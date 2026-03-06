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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { ArrowLeft, Pencil, Trash2, Plus, Minus } from "lucide-react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { useState } from "react";
import { SBOM_STATUS_LABELS, SBOM_DEALER_EDITABLE_STATUSES } from "@/lib/sbom-constants";
import { SbomOrderStatusTimeline } from "@/components/sbom/SbomOrderStatusTimeline";

export default function DealerSbomOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [editItemDialog, setEditItemDialog] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [editQty, setEditQty] = useState(1);
  const [addItemDialog, setAddItemDialog] = useState(false);
  const [newArticle, setNewArticle] = useState("");
  const [newQty, setNewQty] = useState(1);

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

  const canEdit = order && SBOM_DEALER_EDITABLE_STATUSES.includes(order.status as any);

  // Update item qty
  const updateItem = useMutation({
    mutationFn: async ({ itemId, qty }: { itemId: string; qty: number }) => {
      const { error } = await supabase.from("sbom_order_items").update({ qty }).eq("id", itemId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-order-items", id] });
      setEditItemDialog(false);
      toast.success("Množstvo upravené");
    },
    onError: (err: any) => toast.error(err.message),
  });

  // Delete item
  const deleteItem = useMutation({
    mutationFn: async (itemId: string) => {
      const { error } = await supabase.from("sbom_order_items").delete().eq("id", itemId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-order-items", id] });
      toast.success("Položka odobratá");
    },
    onError: (err: any) => toast.error(err.message),
  });

  // Add new item
  const addItem = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("sbom_order_items").insert({
        sbom_order_id: id!,
        article_number: newArticle.trim(),
        qty: newQty,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-order-items", id] });
      setAddItemDialog(false);
      setNewArticle("");
      setNewQty(1);
      toast.success("Položka pridaná");
    },
    onError: (err: any) => toast.error(err.message),
  });

  if (!order) {
    return (
      <AppLayout>
        <div className="p-6 text-muted-foreground">Načítava sa...</div>
      </AppLayout>
    );
  }

  const st = SBOM_STATUS_LABELS[order.status] || { label: order.status, variant: "outline" as const };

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

        {/* Status timeline */}
        <Card>
          <CardContent className="pt-4">
            <SbomOrderStatusTimeline currentStatus={order.status} history={history} />
          </CardContent>
        </Card>

        {!canEdit && order.status !== "draft" && (
          <Card>
            <CardContent className="pt-4">
              <p className="text-sm text-muted-foreground">
                Objednávka je vo fáze "{st.label}" — editácia nie je povolená.
              </p>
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

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle>Položky ({items.length})</CardTitle>
              {canEdit && (
                <Button variant="outline" size="sm" onClick={() => setAddItemDialog(true)}>
                  <Plus className="mr-1 h-3 w-3" />
                  Pridať diel
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Číslo dielu</TableHead>
                  <TableHead>Množstvo</TableHead>
                  <TableHead>Diagram</TableHead>
                  {canEdit && <TableHead className="w-20"></TableHead>}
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
                    {canEdit && (
                      <TableCell>
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => {
                              setEditingItem(item);
                              setEditQty(item.qty);
                              setEditItemDialog(true);
                            }}
                          >
                            <Pencil className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => {
                              if (confirm("Odobrať túto položku?")) deleteItem.mutate(item.id);
                            }}
                          >
                            <Trash2 className="h-3 w-3 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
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
              <CardTitle>História stavov</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {history.map((h) => {
                  const nst = SBOM_STATUS_LABELS[h.new_status] || { label: h.new_status, variant: "outline" as const };
                  return (
                    <div key={h.id} className="flex items-center gap-3 text-sm">
                      <span className="text-muted-foreground">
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

      {/* Edit qty dialog */}
      <Dialog open={editItemDialog} onOpenChange={setEditItemDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upraviť množstvo — {editingItem?.article_number}</DialogTitle>
          </DialogHeader>
          <div className="flex items-center gap-2 py-4">
            <Button variant="outline" size="icon" onClick={() => setEditQty((q) => Math.max(1, q - 1))}>
              <Minus className="h-4 w-4" />
            </Button>
            <Input
              type="number"
              min={1}
              value={editQty}
              onChange={(e) => setEditQty(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-20 text-center"
            />
            <Button variant="outline" size="icon" onClick={() => setEditQty((q) => q + 1)}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Zrušiť</Button>
            </DialogClose>
            <Button onClick={() => editingItem && updateItem.mutate({ itemId: editingItem.id, qty: editQty })}>
              Uložiť
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add item dialog */}
      <Dialog open={addItemDialog} onOpenChange={setAddItemDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pridať diel</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <label className="text-sm font-medium">Číslo dielu</label>
              <Input
                value={newArticle}
                onChange={(e) => setNewArticle(e.target.value)}
                placeholder="napr. 202-1"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Množstvo</label>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" onClick={() => setNewQty((q) => Math.max(1, q - 1))}>
                  <Minus className="h-4 w-4" />
                </Button>
                <Input
                  type="number"
                  min={1}
                  value={newQty}
                  onChange={(e) => setNewQty(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-20 text-center"
                />
                <Button variant="outline" size="icon" onClick={() => setNewQty((q) => q + 1)}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Zrušiť</Button>
            </DialogClose>
            <Button onClick={() => addItem.mutate()} disabled={!newArticle.trim()}>
              Pridať
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
