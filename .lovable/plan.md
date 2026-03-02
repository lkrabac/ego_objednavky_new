

# Oprava XML importu produktov

## Identifikované problémy

1. **Neexistujúca metóda `getClaims()`** -- supabase-js nemá túto metódu. Treba použiť `getUser()` na overenie prihlásenia a získanie user ID.

2. **XML parsované ako HTML** -- `DOMParser().parseFromString(xmlText, "text/html")` konvertuje všetky názvy elementov na malé písmená. Keď potom hľadáme `SHOPITEM`, `CODE`, `PRODUCTNAME` atď., nič sa nenájde. Riešenie: konvertovať názvy elementov na lowercase pred vyhľadávaním, keďže `deno_dom` nepodporuje `text/xml` MIME typ.

3. **Neúplné CORS hlavičky** -- chýbajú hlavičky `x-supabase-client-platform`, `x-supabase-client-platform-version`, `x-supabase-client-runtime`, `x-supabase-client-runtime-version`, čo môže spôsobiť zlyhanie preflight requestu.

## Zmeny

### Oprava `supabase/functions/import-products-xml/index.ts`

- Nahradiť `getClaims()` za `getUser()` -- použiť `callerClient.auth.getUser()` na získanie user ID
- Konvertovať všetky element selektory na lowercase pred `querySelectorAll` / `querySelector` (keďže HTML parser mení tagy na lowercase)
- Aktualizovať CORS hlavičky na úplnú sadu
- Pridať lepšie logovanie chýb (console.log) pre ľahšie debugovanie

### Technické detaily

```text
// Pred (nefunkčné):
const { data: claimsData } = await callerClient.auth.getClaims(token);
const callerId = claimsData.claims.sub;
doc.querySelectorAll("SHOPITEM")  // nenájde nič v HTML parse móde

// Po (opravené):
const { data: { user } } = await callerClient.auth.getUser();
const callerId = user.id;
doc.querySelectorAll("shopitem")  // lowercase funguje s HTML parserom
```

Žiadne zmeny v databáze ani na frontende nie sú potrebné -- problém je výlučne v backend funkcii.

