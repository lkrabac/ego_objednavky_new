

## Funkcia: Admin potvrdenie položiek objednávky

### Popis
Keď admin mení stav objednávky na "Potvrdené", zobrazí sa mu rozhranie kde pri každej položke môže:
- Potvrdiť položku (pošleme ju)
- Odobrat položku alebo znížiť množstvo (napr. ak nie je skladom)

Dealer potom v detaile svojej objednávky uvidí finálny stav -- čo bolo potvrdené a čo bolo odobraté.

### Databázové zmeny

1. **Pridať stĺpec `confirmed_quantity` do tabuľky `order_items`**:
   - Typ: `integer`, nullable, default `null`
   - `null` = ešte nepotvrdené, číslo = admin potvrdil toto množstvo (0 = odobraté)

2. **Pridať stĺpec `admin_note` do tabuľky `order_items`** (voliteľné):
   - Typ: `text`, nullable -- admin môže napísať dôvod odobratia

### Frontend zmeny

#### `AdminOrderDetail.tsx`
- Keď admin vyberie prechod na stav **"potvrdene"**, zobrazí sa špeciálny potvrzovací režim:
  - Pri každej položke sa zobrazí input na `confirmed_quantity` (predvyplnený pôvodným množstvom)
  - Tlačidlo na odobratie položky (nastaví confirmed_quantity na 0)
  - Voliteľne pole na poznámku k položke
- Tlačidlo "Potvrdiť objednávku" uloží `confirmed_quantity` pre všetky položky a zmení stav na "potvrdene"
- Pre ostatné prechody stavov zostáva pôvodné správanie

#### `DealerOrderDetail.tsx`
- Ak objednávka má stav "potvrdene" alebo ďalší a položky majú `confirmed_quantity`:
  - Položky s `confirmed_quantity = 0` sa zobrazia prečiarknuté s textom "Odobraté"
  - Položky so zníženým množstvom ukážu pôvodné aj potvrdené množstvo
  - Sumy sa prepočítajú podľa potvrdených množstiev
  - Vizuálne rozlíšenie (badge/farba) pre upravené položky

### Technické detaily

- Migration: `ALTER TABLE order_items ADD COLUMN confirmed_quantity integer DEFAULT null; ALTER TABLE order_items ADD COLUMN admin_note text DEFAULT null;`
- Potvrdenie sa robí cez batch update `order_items` + update `orders.status` v jednom flow
- Totals v dealer view sa počítajú z `confirmed_quantity ?? quantity` (ak nie je potvrdené, použije sa pôvodné)

