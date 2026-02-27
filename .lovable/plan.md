

# Implementacia editovania objednavky pre dealera

## Prehlad
Pridanie moznosti pre dealera editovat existujucu objednavku (pridavat/odobertat polozky, menit mnozstvo, menit splatnost) v povolených stavoch: Draft, Prijate, Potvrdene. V stavoch Vybavovane, Pripravene na odoslanie a Odoslane bude objednavka len na citanie.

## Zmeny

### 1. Nova stranka `EditOrder.tsx`
- Vytvorit novu stranku `src/pages/EditOrder.tsx` ktora bude zdielat UI logiku s `CreateOrder.tsx`
- Nacita existujucu objednavku + polozky z databazy
- Umozni pridavat/odobertat produkty, menit mnozstvo, menit typ splatnosti
- Pri ulozeni:
  - Zmaze stare `order_items` pre danu objednavku
  - Vlozi nove `order_items` s aktualnymi hodnotami
  - Aktualizuje `orders` (payment_terms, updated_at)
- Validacia: ak stav objednavky nie je v `DEALER_EDITABLE_STATUSES`, presmerovanie na detail (read-only)

### 2. Aktualizacia `DealerOrderDetail.tsx`
- Pouzit existujucu premennu `canEdit` na zobrazenie tlacidla "Editovat objednavku"
- Tlacidlo presmeruje na `/dealer/orders/:id/edit`
- Zobrazit len ak `canEdit === true`

### 3. Nova routa v `App.tsx`
- Pridat route `/dealer/orders/:id/edit` -> `EditOrder` komponent
- Chranena cez `ProtectedRoute` s rolou `dealer`

### 4. RLS politiky
- Existujuce RLS politiky uz umoznuju dealerom mazat a vkladat order_items pre vlastne objednavky (ALL policy), takze nie su potrebne zmeny v databaze
- Existujuca UPDATE politika na `orders` tabulu tiez pokryva tuto funkcionalitu

## Technicke detaily

### EditOrder.tsx - klucova logika
- Pri nacitani: fetch objednavky, overit `DEALER_EDITABLE_STATUSES.includes(order.status)`, ak nie -> redirect
- Fetch order_items + products + discount_rates
- Naplnit `lines[]` z existujucich order_items (namapovat na produkty)
- Pri zmene splatnosti: prepocitat zlavy pre vsetky riadky
- Pri ulozeni: transakcia (delete starych items, insert novych, update objednavky)
- Moznost "Ulozit" (zachovat stav) alebo "Odoslat" (zmenit na prijate ak je draft)

### Zdielanie kodu
- Extrahovat spolocny komponent `OrderForm` pouzivany v `CreateOrder` aj `EditOrder`, alebo jednoducho duplikovat logiku v `EditOrder` s drobnymi upravami (jednoduchsie, menej rizikove)

