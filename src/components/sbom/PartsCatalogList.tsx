import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus } from "lucide-react";
import { removeDiacritics } from "@/lib/constants";
import type { SbomCartItem, SbomPartsCatalogItem } from "@/types/sbom";

interface PartsCatalogListProps {
  documentId: string;
  modelKey: string;
  currentPageIndex: number | null;
  onAddItem: (item: SbomCartItem) => void;
  filterMode: "current_page" | "all";
  onFilterModeChange: (mode: "current_page" | "all") => void;
}

export function PartsCatalogList({
  documentId,
  modelKey,
  currentPageIndex,
  onAddItem,
  filterMode,
  onFilterModeChange,
}: PartsCatalogListProps) {
  const [items, setItems] = useState<SbomPartsCatalogItem[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const { data } = await supabase
        .from("sbom_parts_catalog_items")
        .select("*")
        .eq("document_id", documentId)
        .eq("model_key", modelKey)
        .order("article_number");

      setItems((data as unknown as SbomPartsCatalogItem[]) || []);
      setLoading(false);
    }
    load();
  }, [documentId, modelKey]);

  const filtered = useMemo(() => {
    let list = items;

    if (filterMode === "current_page" && currentPageIndex !== null) {
      list = list.filter((i) => i.source_page_index === currentPageIndex);
    }

    if (search.trim()) {
      const q = removeDiacritics(search.trim());
      list = list.filter(
        (i) =>
          removeDiacritics(i.article_number).includes(q) ||
          (i.part_number && removeDiacritics(i.part_number).includes(q)) ||
          (i.description && removeDiacritics(i.description).includes(q))
      );
    }

    return list;
  }, [items, filterMode, currentPageIndex, search]);

  function handleAdd(item: SbomPartsCatalogItem) {
    onAddItem({
      article_number: item.article_number,
      part_number: item.part_number,
      description: item.description,
      quantity: item.default_qty || 1,
      source_page_index: currentPageIndex,
      model_key: modelKey,
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Input
          placeholder="Hľadať diely..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1"
        />
        <div className="flex gap-1">
          <Button
            variant={filterMode === "current_page" ? "default" : "outline"}
            size="sm"
            onClick={() => onFilterModeChange("current_page")}
          >
            Aktuálna strana
          </Button>
          <Button
            variant={filterMode === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => onFilterModeChange("all")}
          >
            Všetky
          </Button>
        </div>
      </div>

      <ScrollArea className="h-48 border rounded-md">
        {loading ? (
          <div className="p-4 text-sm text-muted-foreground">Načítavanie...</div>
        ) : filtered.length === 0 ? (
          <div className="p-4 text-sm text-muted-foreground">Žiadne diely</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-background border-b">
              <tr>
                <th className="text-left p-2">Článok</th>
                <th className="text-left p-2">Part No.</th>
                <th className="text-left p-2">Popis</th>
                <th className="text-center p-2">Ks</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id} className="border-b hover:bg-muted/50">
                  <td className="p-2 font-mono">{item.article_number}</td>
                  <td className="p-2 text-muted-foreground">{item.part_number || "—"}</td>
                  <td className="p-2 text-muted-foreground truncate max-w-48">
                    {item.description || "—"}
                  </td>
                  <td className="p-2 text-center">{item.default_qty}</td>
                  <td className="p-2">
                    <Button size="sm" variant="ghost" onClick={() => handleAdd(item)}>
                      <Plus className="h-3 w-3" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ScrollArea>
    </div>
  );
}
