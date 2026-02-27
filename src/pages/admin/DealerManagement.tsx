import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import type { Database } from "@/integrations/supabase/types";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type DiscountGroup = Database["public"]["Enums"]["discount_group"];

const GROUPS: DiscountGroup[] = ["K1", "K2", "K3", "K4"];

export default function DealerManagement() {
  const { toast } = useToast();
  const [dealers, setDealers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Get all dealer profiles by joining with user_roles
    supabase
      .from("profiles")
      .select("*")
      .order("company_name")
      .then(({ data }) => {
        setDealers(data || []);
        setLoading(false);
      });
  }, []);

  async function updateGroup(dealerId: string, group: DiscountGroup) {
    const { error } = await supabase
      .from("profiles")
      .update({ discount_group: group })
      .eq("id", dealerId);

    if (error) {
      toast({ title: "Chyba", description: error.message, variant: "destructive" });
    } else {
      setDealers((prev) =>
        prev.map((d) => (d.id === dealerId ? { ...d, discount_group: group } : d))
      );
      toast({ title: "Rabatová skupina zmenená" });
    }
  }

  return (
    <AppLayout title="Správa dealerov">
      <div className="max-w-3xl space-y-4">
        {loading ? (
          <p className="text-muted-foreground">Načítavam...</p>
        ) : dealers.length === 0 ? (
          <p className="text-muted-foreground">Žiadni dealeri</p>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Dealeri</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {dealers.map((dealer) => (
                <div key={dealer.id} className="flex items-center justify-between border-b pb-3 last:border-b-0">
                  <div>
                    <p className="font-medium text-sm">{dealer.company_name || "Bez názvu"}</p>
                    <p className="text-xs text-muted-foreground">
                      {dealer.ico && `IČO: ${dealer.ico}`}
                      {dealer.dic && ` · DIČ: ${dealer.dic}`}
                    </p>
                  </div>
                  <Select
                    value={dealer.discount_group}
                    onValueChange={(v) => updateGroup(dealer.id, v as DiscountGroup)}
                  >
                    <SelectTrigger className="w-[80px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {GROUPS.map((g) => (
                        <SelectItem key={g} value={g}>{g}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </AppLayout>
  );
}
