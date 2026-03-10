import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Plus } from "lucide-react";
import type { SbomCartItem, SbomPartsCatalogItem } from "@/types/sbom";

interface QuickAddProps {
  documentId: string;
  modelKey: string;
  currentPageIndex: number;
  onAddItem: (item: SbomCartItem) => void;
}

export function QuickAdd({ documentId, modelKey, currentPageIndex, onAddItem }: QuickAddProps) {
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackType, setFeedbackType] = useState<"success" | "error" | "info">("info");
  const [loading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState<SbomPartsCatalogItem[]>([]);
  const [showDialog, setShowDialog] = useState(false);

  function toCartItem(item: SbomPartsCatalogItem): SbomCartItem {
    return {
      article_number: item.article_number,
      part_number: item.part_number,
      description: item.description,
      quantity: item.default_qty || 1,
      source_page_index: currentPageIndex,
      model_key: modelKey,
    };
  }

  function showFeedback(msg: string, type: "success" | "error" | "info") {
    setFeedback(msg);
    setFeedbackType(type);
  }

  async function handleAdd() {
    const val = input.trim();
    if (!val) return;

    setLoading(true);
    setFeedback(null);

    try {
      // Step 1: Exact match on current page
      const { data: exactPage } = await supabase
        .from("sbom_parts_catalog_items")
        .select("*")
        .eq("document_id", documentId)
        .eq("model_key", modelKey)
        .eq("source_page_index", currentPageIndex)
        .eq("article_number", val);

      if (exactPage && exactPage.length === 1) {
        onAddItem(toCartItem(exactPage[0] as unknown as SbomPartsCatalogItem));
        showFeedback(`Pridané: ${exactPage[0].article_number} — ${exactPage[0].description || ""}`, "success");
        setInput("");
        setLoading(false);
        return;
      }

      if (exactPage && exactPage.length > 1) {
        setCandidates(exactPage as unknown as SbomPartsCatalogItem[]);
        setShowDialog(true);
        setLoading(false);
        return;
      }

      // Step 2: Suffix match on current page (e.g. "9" matches "202-9")
      const { data: suffixPage } = await supabase
        .from("sbom_parts_catalog_items")
        .select("*")
        .eq("document_id", documentId)
        .eq("model_key", modelKey)
        .eq("source_page_index", currentPageIndex)
        .like("article_number", `%-${val}`);

      if (suffixPage && suffixPage.length === 1) {
        onAddItem(toCartItem(suffixPage[0] as unknown as SbomPartsCatalogItem));
        showFeedback(`Pridané: ${suffixPage[0].article_number} — ${suffixPage[0].description || ""}`, "success");
        setInput("");
        setLoading(false);
        return;
      }

      if (suffixPage && suffixPage.length > 1) {
        setCandidates(suffixPage as unknown as SbomPartsCatalogItem[]);
        setShowDialog(true);
        setLoading(false);
        return;
      }

      // Step 3: Global exact match across entire model
      const { data: globalMatch } = await supabase
        .from("sbom_parts_catalog_items")
        .select("*")
        .eq("document_id", documentId)
        .eq("model_key", modelKey)
        .eq("article_number", val);

      if (globalMatch && globalMatch.length === 1) {
        onAddItem(toCartItem(globalMatch[0] as unknown as SbomPartsCatalogItem));
        showFeedback(`Pridané (z inej strany): ${globalMatch[0].article_number} — ${globalMatch[0].description || ""}`, "success");
        setInput("");
        setLoading(false);
        return;
      }

      if (globalMatch && globalMatch.length > 1) {
        setCandidates(globalMatch as unknown as SbomPartsCatalogItem[]);
        setShowDialog(true);
        setLoading(false);
        return;
      }

      showFeedback(`Článok "${val}" nebol nájdený`, "error");
    } catch (err) {
      console.error("QuickAdd error:", err);
      showFeedback("Chyba pri vyhľadávaní", "error");
    }

    setLoading(false);
  }

  function handleSelectCandidate(item: SbomPartsCatalogItem) {
    onAddItem(toCartItem(item));
    showFeedback(`Pridané: ${item.article_number} — ${item.description || ""}`, "success");
    setInput("");
    setShowDialog(false);
    setCandidates([]);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Input
          placeholder="Číslo článku (napr. 35 alebo 9)"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAdd()}
          className="flex-1"
        />
        <Button onClick={handleAdd} disabled={loading || !input.trim()} size="sm">
          <Plus className="h-4 w-4 mr-1" />
          Pridať
        </Button>
      </div>

      {feedback && (
        <p
          className={`text-xs ${
            feedbackType === "success"
              ? "text-success"
              : feedbackType === "error"
              ? "text-destructive"
              : "text-muted-foreground"
          }`}
        >
          {feedback}
        </p>
      )}

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Vyberte diel</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 max-h-60 overflow-auto">
            {candidates.map((item) => (
              <button
                key={item.id}
                className="w-full text-left p-2 rounded hover:bg-muted border text-sm"
                onClick={() => handleSelectCandidate(item)}
              >
                <span className="font-mono font-medium">{item.article_number}</span>
                {item.part_number && (
                  <span className="ml-2 text-muted-foreground">{item.part_number}</span>
                )}
                {item.description && (
                  <span className="ml-2 text-muted-foreground">— {item.description}</span>
                )}
                <span className="ml-2 text-xs text-muted-foreground">
                  (str. {(item.source_page_index ?? 0) + 1})
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
