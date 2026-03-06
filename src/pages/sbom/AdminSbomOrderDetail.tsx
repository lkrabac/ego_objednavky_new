import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useParams } from "react-router-dom";

export default function AdminSbomOrderDetail() {
  const { id } = useParams();

  return (
    <AppLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">SBOM objednávka #{id?.slice(0, 8)} — Admin</h1>

        <Card>
          <CardHeader>
            <CardTitle>Detail SBOM objednávky</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              Admin detail SBOM objednávky s možnosťou zmeny stavu. Modul je v príprave.
            </p>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
