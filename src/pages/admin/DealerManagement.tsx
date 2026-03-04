import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Check, Plus } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type DiscountGroup = Database["public"]["Enums"]["discount_group"];

const GROUPS: DiscountGroup[] = ["K1", "K2", "K3", "K4", "DOVEZIEM_TO", "ANGLICKY_TRAVNIK"];

const GROUP_LABELS: Record<DiscountGroup, string> = {
  K1: "K1",
  K2: "K2",
  K3: "K3",
  K4: "K4",
  DOVEZIEM_TO: "DOVEZIEM.TO",
  ANGLICKY_TRAVNIK: "Anglický Trávnik",
};

export default function DealerManagement() {
  const { toast } = useToast();
  const [dealers, setDealers] = useState<Profile[]>([]);
  const [pendingDealers, setPendingDealers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  // Form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [ico, setIco] = useState("");
  const [dic, setDic] = useState("");
  const [group, setGroup] = useState<DiscountGroup>("K1");

  useEffect(() => {
    loadDealers();
  }, []);

  async function loadDealers() {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .order("company_name");
    const all = data || [];
    setDealers(all.filter((d) => d.approved));
    setPendingDealers(all.filter((d) => !d.approved));
    setLoading(false);
  }

  async function approveDealer(dealerId: string) {
    const { error } = await supabase
      .from("profiles")
      .update({ approved: true })
      .eq("id", dealerId);

    if (error) {
      toast({ title: "Chyba", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Dealer schválený" });
      loadDealers();
    }
  }

  async function updateGroup(dealerId: string, newGroup: DiscountGroup) {
    const { error } = await supabase
      .from("profiles")
      .update({ discount_group: newGroup })
      .eq("id", dealerId);

    if (error) {
      toast({ title: "Chyba", description: error.message, variant: "destructive" });
    } else {
      setDealers((prev) =>
        prev.map((d) => (d.id === dealerId ? { ...d, discount_group: newGroup } : d))
      );
      toast({ title: "Rabatová skupina zmenená" });
    }
  }

  async function createDealer() {
    if (!email || !password || !companyName) return;
    setCreating(true);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      const res = await supabase.functions.invoke("create-dealer", {
        body: {
          email,
          password,
          company_name: companyName,
          ico: ico || null,
          dic: dic || null,
          discount_group: group,
        },
      });

      if (res.error || res.data?.error) {
        toast({
          title: "Chyba",
          description: res.data?.error || res.error?.message || "Nepodarilo sa vytvoriť dealera",
          variant: "destructive",
        });
      } else {
        toast({ title: "Dealer vytvorený" });
        setEmail("");
        setPassword("");
        setCompanyName("");
        setIco("");
        setDic("");
        setGroup("K1");
        setDialogOpen(false);
        loadDealers();
      }
    } catch (e: any) {
      toast({ title: "Chyba", description: e.message, variant: "destructive" });
    } finally {
      setCreating(false);
    }
  }

  return (
    <AppLayout title="Správa dealerov">
      <div className="max-w-3xl space-y-4">
        <div className="flex justify-between items-center">
          <p className="text-sm text-muted-foreground">{dealers.length} dealerov</p>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="mr-2 h-4 w-4" />Pridať dealera</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Nový dealer</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
                <div><Label>Heslo</Label><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
                <div><Label>Názov firmy</Label><Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} /></div>
                <div><Label>IČO (voliteľné)</Label><Input value={ico} onChange={(e) => setIco(e.target.value)} /></div>
                <div><Label>DIČ (voliteľné)</Label><Input value={dic} onChange={(e) => setDic(e.target.value)} /></div>
                <div>
                  <Label>Rabatová skupina</Label>
                  <Select value={group} onValueChange={(v) => setGroup(v as DiscountGroup)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {GROUPS.map((g) => (
                        <SelectItem key={g} value={g}>{GROUP_LABELS[g]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button onClick={createDealer} disabled={creating || !email || !password || !companyName} className="w-full">
                  {creating ? "Vytvára sa..." : "Vytvoriť"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {pendingDealers.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Čakajúci na schválenie ({pendingDealers.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {pendingDealers.map((dealer) => (
                <div key={dealer.id} className="flex items-center justify-between border-b pb-3 last:border-b-0">
                  <div>
                    <p className="font-medium text-sm">{dealer.company_name || "Bez názvu"}</p>
                    {dealer.email && <p className="text-xs text-muted-foreground">{dealer.email}</p>}
                    <p className="text-xs text-muted-foreground">
                      {dealer.ico && `IČO: ${dealer.ico}`}
                      {dealer.dic && ` · DIČ: ${dealer.dic}`}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => approveDealer(dealer.id)}>
                    <Check className="mr-1 h-4 w-4" />
                    Schváliť
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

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
                    {dealer.email && <p className="text-xs text-muted-foreground">{dealer.email}</p>}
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
                        <SelectItem key={g} value={g}>{GROUP_LABELS[g]}</SelectItem>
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
