

# Vytvorenie dealera z admin UI + XML feed import produktov

## 1. Vytvorenie noveho dealera (Admin)

### Princip
Admin vyplni formular (email, heslo, nazov firmy, ICO, DIC, rabatova skupina) a system vytvori noveho dealera. Kedze vytvarat uzivatelov v Supabase Auth vyzaduje service role key (nie je dostupny na fronte), pouzijeme backend funkciu.

### Zmeny

**Nova backend funkcia `supabase/functions/create-dealer/index.ts`**
- Prijme: email, password, company_name, ico, dic, discount_group
- Pouzije service role key na vytvorenie uzivatela cez `supabase.auth.admin.createUser()`
- Vlozi zaznam do `user_roles` (role: dealer)
- Aktualizuje `profiles` (company_name, ico, dic, discount_group)
- Vrati uspech/chybu

**Aktualizacia `supabase/config.toml`**
- Pridat `[functions.create-dealer]` s `verify_jwt = false` (autorizacia sa overi v kode cez admin token)

**Aktualizacia `src/pages/admin/DealerManagement.tsx`**
- Pridat tlacidlo "Pridat dealera" otvarajuce dialog
- Formular: email, heslo, nazov firmy, ICO (volitelne), DIC (volitelne), rabatova skupina (K1-K4)
- Po odoslani zavola edge funkciu a refreshne zoznam dealerov

---

## 2. XML Feed Import produktov

### Princip
Admin moze importovat produkty z XML feedu (typicky z eshopu). Zada URL XML feedu, backend funkcia ho stiahne, parsne a upsertne produkty do databazy. Admin nakonfiguruje mapovanie XML elementov na stlpce (SKU, nazov, cena, kategoria).

### Zmeny

**Nova backend funkcia `supabase/functions/import-products-xml/index.ts`**
- Prijme: URL XML feedu + mapovanie poloziek (xpath/element names pre SKU, nazov, cenu, kategoriu)
- Stiahne XML z URL
- Parsne XML (pouzije DOMParser dostupny v Deno)
- Pre kazdy produkt: upsert do `products` tabulky (on conflict SKU -> update name, price, category)
- Vrati statistiku: kolko pridanych, kolko aktualizovanych, kolko chyb

**Aktualizacia `supabase/config.toml`**
- Pridat `[functions.import-products-xml]` s `verify_jwt = false`

**Nova stranka alebo sekcia v `src/pages/admin/ProductManagement.tsx`**
- Pridat tlacidlo "Importovat z XML"
- Dialog s polami:
  - URL XML feedu
  - Nazov XML elementu pre produkt (napr. `SHOPITEM`)
  - Mapovanie: element pre SKU, nazov, cenu s DPH
  - Dropdown pre defaultnu kategoriu (alebo element pre kategoriu)
- Po odoslani zobrazi vysledok importu (pocty) a refreshne zoznam

**Migrace: pridanie UNIQUE constraint na `products.sku`**
- Potrebne pre upsert (ON CONFLICT). Overime ci uz existuje, ak nie, pridame.

---

## Technicke detaily

### Edge funkcia create-dealer
```
POST /create-dealer
Headers: Authorization (admin bearer token)
Body: { email, password, company_name, ico?, dic?, discount_group }
```
- Overenie: skontroluje ze volajuci ma rolu admin
- Vytvori usera, priradi rolu, nastavi profil

### Edge funkcia import-products-xml
```
POST /import-products-xml
Headers: Authorization (admin bearer token)
Body: { feed_url, item_element, sku_element, name_element, price_element, category_element?, default_category }
```
- Overenie: admin rola
- Fetch XML -> parse -> upsert products
- Kategoria: ak je v XML, namapuje na enum; ak nie, pouzije default

### Priklad XML feedu (Heureka/Google Shopping format)
```xml
<SHOP>
  <SHOPITEM>
    <CODE>LM2135E-SP</CODE>
    <PRODUCTNAME>EGO LM2135E-SP kosacka</PRODUCTNAME>
    <PRICE_VAT>899.00</PRICE_VAT>
    <CATEGORYTEXT>Stroje</CATEGORYTEXT>
  </SHOPITEM>
</SHOP>
```

