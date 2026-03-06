import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function DealerSbomDashboard() {
  const navigate = useNavigate();

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Náhradné diely (SBOM)</h1>
          <Button onClick={() => navigate("/dealer/sbom/orders/new")}>
            <Plus className="mr-2 h-4 w-4" />
            Nová objednávka dielov
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>SBOM objednávky</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              Tu sa zobrazia vaše objednávky náhradných dielov. Modul je v príprave.
            </p>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
