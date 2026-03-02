

# Poznámka k objednávke + Registrácia dealerov s admin schválením

## 1. Poznámka k objednávke

Tabuľka `orders` už má stĺpec `note` (text, nullable). Stačí pridať UI do formulárov.

### Zmeny:
- **`src/pages/CreateOrder.tsx`** -- pridať textarea "Poznámka k objednávke" pred sumár, uložiť `note` pri insert
- **`src/pages/EditOrder.tsx`** -- rovnaký textarea, načítať existujúcu poznámku, uložiť pri update
- **`src/pages/DealerOrderDetail.tsx`** -- zobraziť poznámku ak existuje (readonly karta)
- **`src/pages/admin/AdminOrderDetail.tsx`** -- zobraziť poznámku ak existuje

---

## 2. Registrácia dealerov s admin schválením

### Princíp
- Na login stránke bude odkaz "Registrovať sa" vedúci na `/register`
- Dealer vyplní: email, heslo, názov firmy, IČO, DIČ
- Po registrácii sa vytvorí účet, ale s príznakom `approved = false` v `profiles`
- Dealer uvidí stránku "Čaká sa na schválenie" a nemôže pristúpiť k objednávkam
- Admin v Správe dealerov uvidí neschválených dealerov a môže ich schváliť (tlačidlo)
- Po schválení dealer získa plný prístup

### Databázové zmeny
- Pridať stĺpec `approved` (boolean, default false) do `profiles`
- Pridať stĺpec `approved` do existujúcich profilov (UPDATE SET approved = true pre existujúcich)

### Nové/upravené súbory

**`src/pages/Register.tsx`** -- nová stránka
- Formulár: email, heslo, názov firmy, IČO (voliteľné), DIČ (voliteľné)
- Po registrácii: zobrazí hlášku "Registrácia úspešná, čakajte na schválenie adminom"
- Použije `supabase.auth.signUp()` na vytvorenie účtu
- Profil sa automaticky vytvorí cez existujúci trigger `handle_new_user`
- Po signup aktualizuje profil s company_name, ico, dic

**Backend funkcia na priradenie role** -- nová edge funkcia `register-dealer/index.ts`
- Signup cez frontend vytvorí usera, ale nepriradí rolu
- Edge funkcia sa zavolá po signup: priradí rolu "dealer" do `user_roles` (s service role key, lebo RLS blokuje insert do user_roles)

**`src/pages/Login.tsx`** -- pridať odkaz na registráciu

**`src/contexts/AuthContext.tsx`** -- pridať `approved` do Profile interface a kontextu

**`src/components/ProtectedRoute.tsx`** -- ak user nie je approved, presmeruj na `/pending-approval`

**`src/pages/PendingApproval.tsx`** -- nová stránka "Vaša registrácia čaká na schválenie"

**`src/pages/admin/DealerManagement.tsx`** -- sekcia "Čakajúci na schválenie" s tlačidlom "Schváliť"

**`src/App.tsx`** -- pridať routes: `/register`, `/pending-approval`

---

## Technické detaily

### Databázová migrácia
```text
ALTER TABLE public.profiles ADD COLUMN approved boolean NOT NULL DEFAULT false;
UPDATE public.profiles SET approved = true;  -- existujúci dealeri sú schválení
```

### Edge funkcia register-dealer
```text
POST /register-dealer
Body: { user_id, company_name, ico?, dic? }
- Bez autorizácie (volaná hneď po signup)
- Priradí rolu "dealer" do user_roles (service role key)
- Aktualizuje profil: company_name, ico, dic, approved = false
```

### Tok registrácie
```text
1. Dealer vyplní formulár na /register
2. Frontend zavolá supabase.auth.signUp()
3. Frontend zavolá edge funkciu register-dealer (priradí rolu + profil)
4. Dealer je presmerovaný na /pending-approval
5. Admin v DealerManagement vidí neschválených, klikne "Schváliť"
6. UPDATE profiles SET approved = true WHERE id = dealer_id
7. Dealer sa prihlási a má plný prístup
```

### ProtectedRoute logika
```text
if (!user) -> /login
if (user && !profile?.approved) -> /pending-approval
if (requiredRole && role !== requiredRole) -> redirect podľa role
```

