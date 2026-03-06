import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useParams } from "react-router-dom";

export default function DealerSbomOrderDetail() {
  const { id } = useParams();

  return (
    <AppLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">SBOM objednávka #{id?.slice(0, 8)}</h1>

        <Card>
          <CardHeader>
            <CardTitle>Detail objednávky</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              Detail SBOM objednávky. Modul je v príprave.
            </p>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
