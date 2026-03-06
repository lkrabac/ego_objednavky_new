import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, Upload, Trash2, FileText, Loader2 } from "lucide-react";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

export default function AdminSbomCategories() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [newCategoryName, setNewCategoryName] = useState("");
  const [addCategoryOpen, setAddCategoryOpen] = useState(false);
  const [uploadDocOpen, setUploadDocOpen] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Fetch categories
  const { data: categories = [], isLoading: loadingCategories } = useQuery({
    queryKey: ["sbom-categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_categories")
        .select("*")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  // Fetch documents
  const { data: documents = [], isLoading: loadingDocuments } = useQuery({
    queryKey: ["sbom-documents"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sbom_documents")
        .select("*, sbom_categories(name)")
        .order("uploaded_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // Create category
  const createCategory = useMutation({
    mutationFn: async (name: string) => {
      const { error } = await supabase.from("sbom_categories").insert({ name });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-categories"] });
      setNewCategoryName("");
      setAddCategoryOpen(false);
      toast.success("Kategória vytvorená");
    },
    onError: (err: any) => toast.error(err.message),
  });

  // Delete category
  const deleteCategory = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("sbom_categories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-categories"] });
      queryClient.invalidateQueries({ queryKey: ["sbom-documents"] });
      toast.success("Kategória zmazaná");
    },
    onError: (err: any) => toast.error(err.message),
  });

  // Upload PDF + trigger processing
  const handleUpload = async () => {
    if (!uploadFile || !selectedCategoryId) return;
    setUploading(true);

    try {
      const fileExt = uploadFile.name.split(".").pop();
      const storagePath = `${selectedCategoryId}/${Date.now()}.${fileExt}`;

      // 1. Upload file to storage
      const { error: uploadError } = await supabase.storage
        .from("sbom-documents")
        .upload(storagePath, uploadFile, { contentType: "application/pdf" });

      if (uploadError) throw uploadError;

      // 2. Create document record
      const { data: doc, error: docError } = await supabase
        .from("sbom_documents")
        .insert({
          category_id: selectedCategoryId,
          filename: uploadFile.name,
          storage_path: storagePath,
          status: "uploading" as any,
        })
        .select()
        .single();

      if (docError) throw docError;

      // 3. Trigger processing edge function
      const { error: fnError } = await supabase.functions.invoke("process-sbom-pdf", {
        body: { document_id: doc.id },
      });

      if (fnError) {
        console.error("Processing error:", fnError);
        toast.warning("PDF nahraný, ale spracovanie zlyhalo. Skúste znova neskôr.");
      } else {
        toast.success("PDF nahraný a spracovaný");
      }

      queryClient.invalidateQueries({ queryKey: ["sbom-documents"] });
      setUploadDocOpen(false);
      setUploadFile(null);
      setSelectedCategoryId(null);
    } catch (err: any) {
      toast.error(err.message || "Chyba pri nahrávaní");
    } finally {
      setUploading(false);
    }
  };

  // Delete document
  const deleteDocument = useMutation({
    mutationFn: async (doc: { id: string; storage_path: string }) => {
      // Delete from storage
      await supabase.storage.from("sbom-documents").remove([doc.storage_path]);
      // Delete record (cascades to pages/hotspots)
      const { error } = await supabase.from("sbom_documents").delete().eq("id", doc.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sbom-documents"] });
      toast.success("Dokument zmazaný");
    },
    onError: (err: any) => toast.error(err.message),
  });

  const statusLabel: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
    uploading: { label: "Nahráva sa", variant: "outline" },
    processing: { label: "Spracováva sa", variant: "secondary" },
    ready: { label: "Pripravený", variant: "default" },
    error: { label: "Chyba", variant: "destructive" },
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">SBOM kategórie a dokumenty</h1>
          <div className="flex gap-2">
            <Dialog open={addCategoryOpen} onOpenChange={setAddCategoryOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Plus className="mr-2 h-4 w-4" />
                  Nová kategória
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Nová SBOM kategória</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div>
                    <Label>Názov kategórie</Label>
                    <Input
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="napr. Lawn Mower"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline">Zrušiť</Button>
                  </DialogClose>
                  <Button
                    onClick={() => createCategory.mutate(newCategoryName)}
                    disabled={!newCategoryName.trim() || createCategory.isPending}
                  >
                    Vytvoriť
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Dialog open={uploadDocOpen} onOpenChange={setUploadDocOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Upload className="mr-2 h-4 w-4" />
                  Nahrať PDF
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Nahrať SBOM PDF</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div>
                    <Label>Kategória</Label>
                    <select
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={selectedCategoryId || ""}
                      onChange={(e) => setSelectedCategoryId(e.target.value || null)}
                    >
                      <option value="">Vyberte kategóriu</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label>PDF súbor</Label>
                    <Input
                      type="file"
                      accept=".pdf"
                      onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline">Zrušiť</Button>
                  </DialogClose>
                  <Button
                    onClick={handleUpload}
                    disabled={!uploadFile || !selectedCategoryId || uploading}
                  >
                    {uploading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {uploading ? "Nahráva sa..." : "Nahrať"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Categories */}
        <Card>
          <CardHeader>
            <CardTitle>Kategórie</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingCategories ? (
              <p className="text-muted-foreground">Načítava sa...</p>
            ) : categories.length === 0 ? (
              <p className="text-muted-foreground">Žiadne kategórie. Vytvorte prvú.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Názov</TableHead>
                    <TableHead>Vytvorená</TableHead>
                    <TableHead className="w-20"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categories.map((cat) => (
                    <TableRow key={cat.id}>
                      <TableCell className="font-medium">{cat.name}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {new Date(cat.created_at).toLocaleDateString("sk-SK")}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            if (confirm("Zmazať kategóriu a všetky jej dokumenty?")) {
                              deleteCategory.mutate(cat.id);
                            }
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Documents */}
        <Card>
          <CardHeader>
            <CardTitle>Nahrané dokumenty</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingDocuments ? (
              <p className="text-muted-foreground">Načítava sa...</p>
            ) : documents.length === 0 ? (
              <p className="text-muted-foreground">Žiadne dokumenty. Nahrajte SBOM PDF.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Súbor</TableHead>
                    <TableHead>Kategória</TableHead>
                    <TableHead>Stav</TableHead>
                    <TableHead>Nahrané</TableHead>
                    <TableHead className="w-20"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {documents.map((doc) => {
                    const st = statusLabel[doc.status] || { label: doc.status, variant: "outline" as const };
                    return (
                      <TableRow key={doc.id}>
                        <TableCell className="font-medium">
                          <button
                            className="flex items-center gap-2 hover:underline text-left"
                            onClick={() => navigate(`/admin/sbom/documents/${doc.id}`)}
                          >
                            <FileText className="h-4 w-4 text-muted-foreground" />
                            {doc.filename}
                          </button>
                        </TableCell>
                        <TableCell>{(doc as any).sbom_categories?.name || "—"}</TableCell>
                        <TableCell>
                          <Badge variant={st.variant}>{st.label}</Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {new Date(doc.uploaded_at).toLocaleDateString("sk-SK")}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              if (confirm("Zmazať dokument a všetky jeho strany?")) {
                                deleteDocument.mutate({ id: doc.id, storage_path: doc.storage_path });
                              }
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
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
