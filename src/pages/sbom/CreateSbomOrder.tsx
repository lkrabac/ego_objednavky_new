import { AppLayout } from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function CreateSbomOrder() {
  return (
    <AppLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Nová objednávka náhradných dielov</h1>

        <Card>
          <CardHeader>
            <CardTitle>Výber kategórie a modelu</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">
              Wizard na vytvorenie SBOM objednávky. Modul je v príprave.
            </p>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
