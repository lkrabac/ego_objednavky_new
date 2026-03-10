import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Minus, Plus, Trash2, ShoppingCart } from "lucide-react";
import type { SbomCartItem } from "@/types/sbom";

interface SbomCartProps {
  items: SbomCartItem[];
  onUpdateQuantity: (articleNumber: string, delta: number) => void;
  onRemoveItem: (articleNumber: string) => void;
}

export function SbomCart({ items, onUpdateQuantity, onRemoveItem }: SbomCartProps) {
  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 pb-2 border-b mb-2">
        <ShoppingCart className="h-4 w-4" />
        <h3 className="font-medium text-sm">
          Košík ({items.length} dielov, {totalItems} ks)
        </h3>
      </div>

      {items.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
          Košík je prázdny
        </div>
      ) : (
        <ScrollArea className="flex-1">
          <div className="space-y-2 pr-2">
            {items.map((item) => (
              <div
                key={item.article_number}
                className="border rounded-md p-2 text-sm space-y-1"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-mono font-medium">{item.article_number}</span>
                    {item.part_number && (
                      <span className="ml-1 text-xs text-muted-foreground">
                        ({item.part_number})
                      </span>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => onRemoveItem(item.article_number)}
                  >
                    <Trash2 className="h-3 w-3 text-destructive" />
                  </Button>
                </div>

                {item.description && (
                  <p className="text-xs text-muted-foreground truncate">{item.description}</p>
                )}

                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => onUpdateQuantity(item.article_number, -1)}
                    disabled={item.quantity <= 1}
                  >
                    <Minus className="h-3 w-3" />
                  </Button>
                  <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => onUpdateQuantity(item.article_number, 1)}
                  >
                    <Plus className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}
