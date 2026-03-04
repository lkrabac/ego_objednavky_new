

## Plán: Pridanie produktov pri potvrdení + povinná faktúra + email notifikácia

### Prehľad
Pri zmene stavu na "potvrdené" admin bude môcť:
1. Pridávať nové produkty (nie len odoberať/znižovať)
2. Nahrať faktúru (PDF) — povinné pole, bez neho sa nedá potvrdiť
3. Dealer uvidí faktúru vo svojom detaile objednávky
4. Dealer dostane email s informáciou o potvrdení + odkaz na faktúru

### Databázové zmeny

**1. Storage bucket `invoices`** (public bucket pre prístup cez URL):
```sql
INSERT INTO storage.buckets (id, name, public) VALUES ('invoices', 'invoices', true);
-- RLS: admins can upload, authenticated can read
```

**2. Nový stĺpec `invoice_url` na tabuľke `orders`:**
```sql
ALTER TABLE public.orders ADD COLUMN invoice_url text;
```

### Backend zmeny

**3. Nová edge function `notify-order-confirmed`:**
- Prijme payload s údajmi o potvrdenej objednávke + invoice URL
- Pošle email dealerovi (na jeho email z profiles) cez Resend
- Email obsahuje: zhrnutie potvrdených položiek, link na faktúru
- Odošle z `objednavky@egopower.sk`

### Frontend zmeny

**4. `AdminOrderDetail.tsx` — rozšírenie confirm mode:**
- Pridať možnosť pridať nový produkt z katalógu (select + množstvo)
- Nové produkty sa pridajú do `confirmationItems` a zobrazia sa v zozname
- Pridať file input pre nahranie faktúry (PDF)
- Validácia: tlačidlo "Potvrdiť objednávku" disabled ak nie je nahratá faktúra
- Pri potvrdení:
  - Upload faktúry do storage bucket `invoices`
  - Uložiť `invoice_url` na order
  - Nové položky vložiť do `order_items`
  - Zavolať `notify-order-confirmed` edge function

**5. `DealerOrderDetail.tsx` — zobrazenie faktúry:**
- Ak order má `invoice_url` a stav >= potvrdené, zobraziť tlačidlo/link "Stiahnuť faktúru"

**6. `DealerDashboard.tsx` — indikácia faktúry:**
- Pri potvrdených objednávkach zobraziť ikonku faktúry

### Technické detaily

- Faktúra sa ukladá do `invoices/{order_id}/{filename}`
- Admin note pri pridanom produkte bude "Pridané administrátorom"
- Pri pridávaní produktu sa použije discount rate dealera podľa jeho skupiny a kategórie produktu
- Nové order_items sa vytvárajú s `confirmed_quantity = quantity` (keďže ich pridáva admin)
- `updateConfirmedQuantity` odstráni max limit pre nové položky (nie sú v pôvodnej objednávke)

