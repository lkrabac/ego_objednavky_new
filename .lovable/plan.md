

## Email notifikácia pri novej objednávke (cez Resend)

### Prečo nie Lovable auth emaily?
Lovable email systém podporuje iba autentifikačné emaily (reset hesla, verifikácia). Transakčné/notifikačné emaily vyžadujú externú službu.

### Prístup
Použijeme **Resend** — jednoduchý email API s free tierom (100 emailov/deň).

### Čo bude treba od používateľa
1. Registrácia na [resend.com](https://resend.com)
2. Vytvorenie API kľúča
3. Zadanie ho ako secret `RESEND_API_KEY`

### Technické zmeny

1. **Secret `RESEND_API_KEY`** — požiadame používateľa o zadanie

2. **Edge funkcia `notify-new-order/index.ts`**
   - Prijme údaje objednávky (číslo, dealer info, položky, suma)
   - Pošle email cez Resend API na 3 adresy: `lkrabac@vved.sk`, `info@egopower.sk`, `objednavky@egopower.sk`
   - HTML email s prehľadom: číslo objednávky, firma dealera, zoznam položiek, celková suma, splatnosť, dodacia adresa

3. **`supabase/config.toml`** — pridať `[functions.notify-new-order]` s `verify_jwt = false`

4. **`CreateOrder.tsx`** — po úspešnom odoslaní objednávky (status "prijate") zavolať `supabase.functions.invoke("notify-new-order")` s údajmi objednávky (fire-and-forget, neblokuje UX)

### Obsah emailu
- **Predmet:** `Nová objednávka #YYYYXXXXX od [Firma]`
- **Telo:** číslo objednávky, firma dealera, zoznam položiek (SKU, názov, množstvo, cena), celková suma s/bez DPH, typ splatnosti, dodacia adresa

