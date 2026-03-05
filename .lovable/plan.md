

## Backorder systém pri potvrdení objednávky

### Prehľad
Pri potvrdení objednávky (zmena na "potvrdené") admin bude môcť označiť odobrané/znížené položky ako "Backorder". Systém automaticky vytvorí novú prepojenú objednávku s týmito položkami v stave "draft" s príznakom backorder.

### Databázové zmeny

**Nové stĺpce na tabuľke `orders`:**
```sql
ALTER TABLE public.orders ADD COLUMN is_backorder boolean NOT NULL DEFAULT false;
ALTER TABLE public.orders ADD COLUMN parent_order_id uuid REFERENCES public.orders(id);
```

### Frontend zmeny

**1. `AdminOrderDetail.tsx` — backorder checkbox v confirm mode:**
- Pri každej položke, ktorá je odobraná (qty=0) alebo znížená, pridať checkbox "Backorder"
- Ak je checkbox zaškrtnutý, odobraný/znížený počet kusov sa presunie do backorderu
- Nový stav: `backorderItems: Record<string, { enabled: boolean; quantity: number }>`
- Pre znížené položky: backorder qty = `originalQty - confirmedQty`
- Pre odobrané položky: backorder qty = `originalQty`

**2. `AdminOrderDetail.tsx` — vytvorenie backorder objednávky v `confirmOrder()`:**
- Po potvrdení hlavnej objednávky, ak existujú backorder položky:
  - Vytvoriť novú objednávku s `is_backorder = true`, `parent_order_id = order.id`, `status = "draft"`
  - Skopírovať `dealer_id`, `payment_terms`, `vat_rate`, `delivery_address_id`, `delivery_address_snapshot`
  - Vložiť backorder items ako `order_items` s príslušnými množstvami
  - Poznámka na objednávke: `"Backorder k objednávke {order_number}"`

**3. `AdminOrderDetail.tsx` — zobrazenie prepojení:**
- Ak order `is_backorder`, zobraziť odkaz na pôvodnú objednávku
- Ak order má child backordery, zobraziť ich zoznam s odkazmi

**4. `AdminDashboard.tsx` — backorder indikácia:**
- Badge "Backorder" vedľa čísla objednávky ak `is_backorder = true`

**5. `DealerDashboard.tsx` — backorder indikácia:**
- Badge "Backorder" vedľa objednávky

**6. `DealerOrderDetail.tsx` — prepojenie:**
- Ak je backorder, zobraziť odkaz na pôvodnú objednávku
- Ak má objednávka backordery, zobraziť ich

**7. `lib/constants.ts`:**
- Žiadne zmeny v stavoch — backorder používa existujúce stavy (draft → prijate → potvrdene...) s vlastnou faktúrou

### Technické detaily
- Backorder objednávka dostane vlastné `order_number` cez existujúcu sekvenciu
- Backorder sa spracuje rovnakým workflow (admin ho potvrdí s vlastnou faktúrou keď bude tovar na sklade)
- RLS nepotrebuje zmeny — `orders` tabuľka už má správne politiky
- `parent_order_id` umožní query pre prepojené objednávky

