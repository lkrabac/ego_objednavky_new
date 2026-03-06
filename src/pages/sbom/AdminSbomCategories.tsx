import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function AdminSbomCategories() {
  return (
    <AppLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">SBOM kategórie a dokumenty</h1>

        <Card>
          <CardHeader>
            <CardTitle>Správa SBOM PDF</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              Upload a správa SBOM PDF dokumentov podľa kategórií. Modul je v príprave.
            </p>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
