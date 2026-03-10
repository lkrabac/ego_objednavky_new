import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase, sbom } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plus, Pencil, Trash2, Upload, FileText, ExternalLink } from "lucide-react";
import { SBOM_DOCUMENT_STATUS_LABELS, SBOM_DOCUMENT_STATUS_COLORS } from "@/lib/sbom-constants";
import { toast } from "sonner";
import type { SbomCategory, SbomDocument } from "@/types/sbom";

export default function SbomCategoryManagement() {
  const [categories, setCategories] = useState<SbomCategory[]>([]);
  const [documents, setDocuments] = useState<SbomDocument[]>([]);
  const [loading, setLoading] = useState(true);

  // Category dialog
  const [catDialog, setCatDialog] = useState(false);
  const [editingCat, setEditingCat] = useState<SbomCategory | null>(null);
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");

  // Delete dialog
  const [deleteCat, setDeleteCat] = useState<SbomCategory | null>(null);

  // Upload
  const [uploading, setUploading] = useState(false);
  const [uploadCategoryId, setUploadCategoryId] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    const [catsRes, docsRes] = await Promise.all([
      sbom.from("sbom_categories").select("*").order("name"),
      sbom.from("sbom_documents").select("*").order("created_at", { ascending: false }),
    ]);
    setCategories((catsRes.data as unknown as SbomCategory[]) || []);
    setDocuments((docsRes.data as unknown as SbomDocument[]) || []);
    setLoading(false);
  }

  // Category CRUD
  function openAddCategory() {
    setEditingCat(null);
    setCatName("");
    setCatDesc("");
    setCatDialog(true);
  }

  function openEditCategory(cat: SbomCategory) {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatDesc(cat.description || "");
    setCatDialog(true);
  }

  async function saveCategory() {
    if (!catName.trim()) return;

    let error;
    if (editingCat) {
      ({ error } = await sbom
        .from("sbom_categories")
        .update({ name: catName.trim(), description: catDesc.trim() || null })
        .eq("id", editingCat.id));
    } else {
      ({ error } = await sbom
        .from("sbom_categories")
        .insert({ name: catName.trim(), description: catDesc.trim() || null }));
    }

    if (error) {
      toast.error("Chyba: " + error.message);
      return;
    }

    setCatDialog(false);
    toast.success(editingCat ? "Kategória upravená" : "Kategória vytvorená");
    loadData();
  }

  async function handleDeleteCategory() {
    if (!deleteCat) return;
    await sbom.from("sbom_categories").delete().eq("id", deleteCat.id);
    setDeleteCat(null);
    toast.success("Kategória zmazaná");
    loadData();
  }

  // PDF Upload
  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>, categoryId: string) {
    const file = e.target.files?.[0];
    if (!file || !file.name.endsWith(".pdf")) {
      toast.error("Vyberte PDF súbor");
      return;
    }

    setUploading(true);
    setUploadCategoryId(categoryId);

    try {
      // Sanitize filename: remove special chars, replace spaces with underscores
      const safeName = file.name
        .replace(/[[\](){}]/g, "")
        .replace(/\s+/g, "_")
        .replace(/[^a-zA-Z0-9._-]/g, "_");
      const storagePath = `${categoryId}/${Date.now()}_${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from("sbom-documents")
        .upload(storagePath, file, { contentType: "application/pdf" });

      if (uploadError) throw uploadError;

      const { data: doc, error: insertError } = await sbom
        .from("sbom_documents")
        .insert({
          category_id: categoryId,
          title: file.name.replace(".pdf", ""),
          storage_path: storagePath,
          file_name: file.name,
          status: "uploaded",
        })
        .select()
        .single();

      if (insertError) throw insertError;

      // Trigger processing
      supabase.functions
        .invoke("process-sbom-pdf", {
          body: { documentId: (doc as any).id },
        })
        .catch(console.error);

      toast.success("PDF nahraté, spúšťa sa spracovanie...");
      loadData();
    } catch (err: any) {
      console.error(err);
      toast.error("Chyba pri nahrávaní: " + (err.message || ""));
    }

    setUploading(false);
    setUploadCategoryId(null);
    // Reset file input
    e.target.value = "";
  }

  async function handleDeleteDocument(doc: SbomDocument) {
    await supabase.storage.from("sbom-documents").remove([doc.storage_path]);
    await sbom.from("sbom_documents").delete().eq("id", doc.id);
    toast.success("Dokument zmazaný");
    loadData();
  }

  if (loading) {
    return (
      <AppLayout title="SBOM Kategórie">
        <div className="p-6 text-muted-foreground">Načítavanie...</div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="SBOM Kategórie & Dokumenty">
      <div className="p-4 md:p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">SBOM Kategórie & Dokumenty</h1>
          <Button onClick={openAddCategory}>
            <Plus className="mr-2 h-4 w-4" /> Nová kategória
          </Button>
        </div>

        {categories.length === 0 ? (
          <p className="text-muted-foreground">Žiadne kategórie. Vytvorte prvú.</p>
        ) : (
          categories.map((cat) => {
            const catDocs = documents.filter((d) => d.category_id === cat.id);
            return (
              <Card key={cat.id}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-lg">{cat.name}</CardTitle>
                      {cat.description && (
                        <p className="text-sm text-muted-foreground mt-1">{cat.description}</p>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEditCategory(cat)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteCat(cat)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Upload */}
                  <div>
                    <label className="cursor-pointer">
                      <input
                        type="file"
                        accept=".pdf"
                        className="hidden"
                        onChange={(e) => handleUpload(e, cat.id)}
                        disabled={uploading}
                      />
                      <Button variant="outline" size="sm" asChild disabled={uploading && uploadCategoryId === cat.id}>
                        <span>
                          <Upload className="mr-2 h-4 w-4" />
                          {uploading && uploadCategoryId === cat.id ? "Nahráva sa..." : "Nahrať PDF"}
                        </span>
                      </Button>
                    </label>
                  </div>

                  {/* Documents table */}
                  {catDocs.length > 0 && (
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-2">Názov</th>
                          <th className="text-left p-2">Súbor</th>
                          <th className="text-center p-2">Strany</th>
                          <th className="text-center p-2">Status</th>
                          <th className="p-2" />
                        </tr>
                      </thead>
                      <tbody>
                        {catDocs.map((doc) => (
                          <tr key={doc.id} className="border-b hover:bg-muted/50">
                            <td className="p-2 font-medium">{doc.title}</td>
                            <td className="p-2 text-muted-foreground">{doc.file_name}</td>
                            <td className="p-2 text-center">{doc.page_count || "—"}</td>
                            <td className="p-2 text-center">
                              <Badge className={SBOM_DOCUMENT_STATUS_COLORS[doc.status]}>
                                {SBOM_DOCUMENT_STATUS_LABELS[doc.status]}
                              </Badge>
                            </td>
                            <td className="p-2">
                              <div className="flex gap-1">
                                <Link to={`/admin/sbom/documents/${doc.id}`}>
                                  <Button variant="ghost" size="icon">
                                    <ExternalLink className="h-4 w-4" />
                                  </Button>
                                </Link>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleDeleteDocument(doc)}
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </CardContent>
              </Card>
            );
          })
        )}

        {/* Category dialog */}
        <Dialog open={catDialog} onOpenChange={setCatDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingCat ? "Upraviť kategóriu" : "Nová kategória"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium">Názov</label>
                <Input
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="napr. Lawn Mower SBOM"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Popis (voliteľný)</label>
                <Textarea
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Popis kategórie..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCatDialog(false)}>Zrušiť</Button>
              <Button onClick={saveCategory} disabled={!catName.trim()}>Uložiť</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete confirmation */}
        <AlertDialog open={!!deleteCat} onOpenChange={() => setDeleteCat(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Zmazať kategóriu?</AlertDialogTitle>
              <AlertDialogDescription>
                Zmažete kategóriu "{deleteCat?.name}" a všetky jej dokumenty. Táto akcia je nevratná.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Zrušiť</AlertDialogCancel>
              <AlertDialogAction onClick={handleDeleteCategory}>Zmazať</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AppLayout>
  );
}
