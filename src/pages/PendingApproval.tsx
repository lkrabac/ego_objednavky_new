import { useAuth } from "@/contexts/AuthContext";
import { Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Clock } from "lucide-react";
import logo from "@/assets/logo.svg";

export default function PendingApproval() {
  const { user, profile, role, loading, signOut } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (profile?.approved) {
    return <Navigate to={role === "admin" ? "/admin" : "/dealer"} replace />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm shadow-lg">
        <CardHeader className="text-center space-y-2">
          <div className="flex justify-center">
            <img src={logo} alt="EGO Power+" className="h-8" />
          </div>
          <CardTitle className="text-xl flex items-center justify-center gap-2">
            <Clock className="h-5 w-5" />
            Čaká sa na schválenie
          </CardTitle>
        </CardHeader>
        <CardContent className="text-center space-y-4">
          <p className="text-sm text-muted-foreground">
            Vaša registrácia bola prijatá. Administrátor ju musí schváliť predtým, ako budete môcť pristúpiť k systému.
          </p>
          <Button variant="outline" className="w-full" onClick={() => signOut()}>
            Odhlásiť sa
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
