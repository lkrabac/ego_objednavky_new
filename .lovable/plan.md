
# Dodacie miesta pre dealerov

## Prehľad
Dealeri budú mať možnosť spravovať až 10 dodacích miest (adresy kam chcú doručiť tovar). Pri vytváraní objednávky si vyberú jedno z uložených dodacích miest.

## Databáza

### Nová tabuľka `delivery_addresses`
```text
id          uuid  PK  default gen_random_uuid()
dealer_id   uuid  NOT NULL  (references auth.users on delete cascade)
label       text  NOT NULL  (napr. "Centrálny sklad", "Pobočka BA")
street      text  NOT NULL
city        text  NOT NULL
zip         text  NOT NULL
country     text  NOT NULL  default 'Slovensko'
contact_person  text  (nullable)
phone       text  (nullable)
is_default  boolean  NOT NULL  default false
created_at  timestamptz  NOT NULL  default now()
```

### RLS politiky
- Dealer moze SELECT, INSERT, UPDATE, DELETE len vlastne adresy (`dealer_id = auth.uid()`)
- Admin moze SELECT vsetky (pre zobrazenie na objednavkach)

### Validacny trigger
- Pri INSERT skontroluje, ci dealer nema uz 10 adries. Ak ano, RAISE EXCEPTION.

### Zmena tabuľky `orders`
- Pridanie stlpca `delivery_address_id uuid` (nullable, FK na `delivery_addresses`)
- Pridanie stlpca `delivery_address_snapshot jsonb` (nullable) - ulozi snapshot adresy v momente objednania, aby sa nestrailo pri zmazani adresy

## Frontend

### 1. Nova stranka: Sprava dodacich miest (`/dealer/addresses`)
- Zobrazenie zoznamu adries (max 10)
- Formular na pridanie novej adresy (label, ulica, mesto, PSC, krajina, kontaktna osoba, telefon)
- Moznost editovat a zmazat adresu
- Moznost nastavit predvolenu adresu
- Tlacidlo "Pridat adresu" sa zobrazi len ak ma menej ako 10

### 2. Uprava CreateOrder a EditOrder
- Novy krok medzi platobne podmienky a produkty: "Dodacie miesto"
- Select s ulozenymi adresami dealera
- Predvolena adresa bude automaticky vybrana
- Pri ulozeni objednavky sa ulozi `delivery_address_id` aj `delivery_address_snapshot` (JSON so vsetkymi udajmi adresy)

### 3. Uprava sidebar navigacie
- Pridanie polozky "Dodacie miesta" do dealer menu

### 4. Zobrazenie na detailoch objednavky
- DealerOrderDetail a AdminOrderDetail zobrazia dodaciu adresu zo snapshotu

## Technicke detaily

### Subory na vytvorenie
- `src/pages/DealerAddresses.tsx` - sprava dodacich miest

### Subory na upravu
- Migration SQL (nova tabulka, stlpce na orders, trigger, RLS)
- `src/App.tsx` - nova route `/dealer/addresses`
- `src/components/AppSidebar.tsx` - nova polozka v menu
- `src/pages/CreateOrder.tsx` - pridanie kroku na vyber dodacej adresy
- `src/pages/EditOrder.tsx` - pridanie kroku na vyber dodacej adresy
- `src/pages/DealerOrderDetail.tsx` - zobrazenie dodacej adresy
- `src/pages/admin/AdminOrderDetail.tsx` - zobrazenie dodacej adresy
