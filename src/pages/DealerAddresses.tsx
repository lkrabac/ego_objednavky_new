import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { MapPin, Plus, Pencil, Trash2, Star } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

interface DeliveryAddress {
  id: string;
  dealer_id: string;
  label: string;
  street: string;
  city: string;
  zip: string;
  country: string;
  contact_person: string | null;
  phone: string | null;
  is_default: boolean;
  created_at: string;
}

const emptyForm = {
  label: "",
  street: "",
  city: "",
  zip: "",
  country: "Slovensko",
  contact_person: "",
  phone: "",
};

export default function DealerAddresses() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [addresses, setAddresses] = useState<DeliveryAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  async function fetchAddresses() {
    const { data } = await supabase
      .from("delivery_addresses")
      .select("*")
      .order("created_at");
    setAddresses((data as DeliveryAddress[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    fetchAddresses();
  }, []);

  function openAdd() {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  }

  function openEdit(addr: DeliveryAddress) {
    setEditingId(addr.id);
    setForm({
      label: addr.label,
      street: addr.street,
      city: addr.city,
      zip: addr.zip,
      country: addr.country,
      contact_person: addr.contact_person || "",
      phone: addr.phone || "",
    });
    setDialogOpen(true);
  }

  async function handleSave() {
    if (!user || !form.label || !form.street || !form.city || !form.zip) {
      toast({ title: "Vyplňte povinné polia", variant: "destructive" });
      return;
    }
    setSaving(true);
    const payload = {
      label: form.label,
      street: form.street,
      city: form.city,
      zip: form.zip,
      country: form.country || "Slovensko",
      contact_person: form.contact_person || null,
      phone: form.phone || null,
    };

    let error;
    if (editingId) {
      ({ error } = await supabase
        .from("delivery_addresses")
        .update(payload)
        .eq("id", editingId));
    } else {
      ({ error } = await supabase
        .from("delivery_addresses")
        .insert({ ...payload, dealer_id: user.id }));
    }

    if (error) {
      toast({ title: "Chyba", description: error.message, variant: "destructive" });
    } else {
      toast({ title: editingId ? "Adresa upravená" : "Adresa pridaná" });
      setDialogOpen(false);
      fetchAddresses();
    }
    setSaving(false);
  }

  async function handleDelete(id: string) {
    const { error } = await supabase.from("delivery_addresses").delete().eq("id", id);
    if (error) {
      toast({ title: "Chyba", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Adresa zmazaná" });
      fetchAddresses();
    }
  }

  async function setDefault(id: string) {
    if (!user) return;
    // Unset all defaults first
    await supabase
      .from("delivery_addresses")
      .update({ is_default: false })
      .eq("dealer_id", user.id);
    // Set new default
    await supabase
      .from("delivery_addresses")
      .update({ is_default: true })
      .eq("id", id);
    fetchAddresses();
    toast({ title: "Predvolená adresa nastavená" });
  }

  return (
    <AppLayout title="Dodacie miesta">
      <div className="max-w-3xl space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {addresses.length}/10 dodacích miest
          </p>
          {addresses.length < 10 && (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={openAdd}>
                  <Plus className="mr-2 h-4 w-4" /> Pridať adresu
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{editingId ? "Upraviť adresu" : "Nová adresa"}</DialogTitle>
                </DialogHeader>
                <AddressForm form={form} setForm={setForm} saving={saving} onSave={handleSave} />
              </DialogContent>
            </Dialog>
          )}
          {addresses.length >= 10 && (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{editingId ? "Upraviť adresu" : "Nová adresa"}</DialogTitle>
                </DialogHeader>
                <AddressForm form={form} setForm={setForm} saving={saving} onSave={handleSave} />
              </DialogContent>
            </Dialog>
          )}
        </div>

        {loading ? (
          <p className="text-muted-foreground">Načítavam...</p>
        ) : addresses.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-muted-foreground">
              <MapPin className="mx-auto h-8 w-8 mb-2" />
              <p>Zatiaľ nemáte žiadne dodacie miesta.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {addresses.map((addr) => (
              <Card key={addr.id}>
                <CardContent className="flex items-start justify-between p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{addr.label}</p>
                      {addr.is_default && (
                        <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                          Predvolená
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      {addr.street}, {addr.zip} {addr.city}, {addr.country}
                    </p>
                    {(addr.contact_person || addr.phone) && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {addr.contact_person}{addr.contact_person && addr.phone && " · "}{addr.phone}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-1 shrink-0">
                    {!addr.is_default && (
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDefault(addr.id)} title="Nastaviť ako predvolenú">
                        <Star className="h-4 w-4" />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(addr)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(addr.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}

function AddressForm({
  form,
  setForm,
  saving,
  onSave,
}: {
  form: typeof emptyForm;
  setForm: (f: typeof emptyForm) => void;
  saving: boolean;
  onSave: () => void;
}) {
  const update = (field: string, value: string) =>
    setForm({ ...form, [field]: value });

  return (
    <div className="space-y-4">
      <div>
        <Label>Názov / označenie *</Label>
        <Input value={form.label} onChange={(e) => update("label", e.target.value)} placeholder="napr. Centrálny sklad" />
      </div>
      <div>
        <Label>Ulica *</Label>
        <Input value={form.street} onChange={(e) => update("street", e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Mesto *</Label>
          <Input value={form.city} onChange={(e) => update("city", e.target.value)} />
        </div>
        <div>
          <Label>PSČ *</Label>
          <Input value={form.zip} onChange={(e) => update("zip", e.target.value)} />
        </div>
      </div>
      <div>
        <Label>Krajina</Label>
        <Input value={form.country} onChange={(e) => update("country", e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Kontaktná osoba</Label>
          <Input value={form.contact_person} onChange={(e) => update("contact_person", e.target.value)} />
        </div>
        <div>
          <Label>Telefón</Label>
          <Input value={form.phone} onChange={(e) => update("phone", e.target.value)} />
        </div>
      </div>
      <Button className="w-full" onClick={onSave} disabled={saving}>
        {saving ? "Ukladám..." : "Uložiť"}
      </Button>
    </div>
  );
}
