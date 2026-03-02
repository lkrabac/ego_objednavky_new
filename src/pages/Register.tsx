import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Navigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Leaf } from "lucide-react";

export default function Register() {
  const { user, role } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [ico, setIco] = useState("");
  const [dic, setDic] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  if (user && role) {
    return <Navigate to={role === "admin" ? "/admin" : "/dealer"} replace />;
  }

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-sm shadow-lg">
          <CardHeader className="text-center space-y-2">
            <div className="flex justify-center">
              <div className="rounded-full bg-primary/10 p-3">
                <Leaf className="h-8 w-8 text-primary" />
              </div>
            </div>
            <CardTitle className="text-xl">Registrácia úspešná</CardTitle>
          </CardHeader>
          <CardContent className="text-center space-y-4">
            <p className="text-sm text-muted-foreground">
              Váš účet bol vytvorený. Čakajte prosím na schválenie administrátorom.
            </p>
            <Link to="/login">
              <Button variant="outline" className="w-full">Späť na prihlásenie</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email,
        password,
      });

      if (signUpErr) {
        setError(signUpErr.message);
        setSubmitting(false);
        return;
      }

      if (!data.user) {
        setError("Nepodarilo sa vytvoriť účet");
        setSubmitting(false);
        return;
      }

      // Call edge function to assign role and update profile
      const { error: fnErr, data: fnData } = await supabase.functions.invoke("register-dealer", {
        body: {
          user_id: data.user.id,
          company_name: companyName,
          ico: ico || null,
          dic: dic || null,
        },
      });

      if (fnErr || fnData?.error) {
        setError(fnData?.error || fnErr?.message || "Chyba pri registrácii");
        setSubmitting(false);
        return;
      }

      // Sign out so dealer has to log in after approval
      await supabase.auth.signOut();
      setSuccess(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm shadow-lg">
        <CardHeader className="text-center space-y-2">
          <div className="flex justify-center">
            <div className="rounded-full bg-primary/10 p-3">
              <Leaf className="h-8 w-8 text-primary" />
            </div>
          </div>
          <CardTitle className="text-2xl">Registrácia dealera</CardTitle>
          <p className="text-sm text-muted-foreground">Vytvorte si účet pre objednávkový systém</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="vas@email.sk" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Heslo</Label>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="companyName">Názov firmy</Label>
              <Input id="companyName" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ico">IČO (voliteľné)</Label>
              <Input id="ico" value={ico} onChange={(e) => setIco(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dic">DIČ (voliteľné)</Label>
              <Input id="dic" value={dic} onChange={(e) => setDic(e.target.value)} />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={submitting || !email || !password || !companyName}>
              {submitting ? "Registrujem..." : "Zaregistrovať sa"}
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              Už máte účet?{" "}
              <Link to="/login" className="text-primary hover:underline">Prihlásiť sa</Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
