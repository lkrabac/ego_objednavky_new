import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function AdminSbomDashboard() {
  return (
    <AppLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">SBOM objednávky — Admin</h1>

        <Card>
          <CardHeader>
            <CardTitle>Všetky SBOM objednávky</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              Tabuľka všetkých SBOM objednávok s filtrami. Modul je v príprave.
            </p>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
