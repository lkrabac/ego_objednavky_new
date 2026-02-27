

# EGO Power+ B2B Objednávkový Systém

## Prehľad
Interný objednávkový systém pre EGO Power+ distribútora. Aplikácia slúži na správu objednávok medzi distribútorom (admin) a jeho dealermi. Bez registrácie – iba prihlásenie pre existujúcich používateľov.

---

## 1. Autentifikácia a roly
- **Login stránka** – email + heslo, žiadna registrácia
- **Roly**: `admin` a `dealer` uložené v samostatnej tabuľke `user_roles`
- Po prihlásení automatický redirect na dashboard podľa role
- Bezpečnostná funkcia `has_role()` (SECURITY DEFINER) na kontrolu rolí v RLS politikách

## 2. Databázový model (Supabase/Lovable Cloud)
- **profiles** – meno dealera, IČO/DIČ, rabatová skupina (K1–K4)
- **user_roles** – väzba user ↔ rola (admin/dealer)
- **products** – SKU, názov, kategória (stroje / batérie_ridery_traktory / príslušenstvo), predajná cena s DPH
- **orders** – dealer_id, stav, typ splatnosti (normal_21 / fast_3), DPH sadzba, dátumy
- **order_items** – snapshoty (SKU, názov, cena, rabat%), množstvo, vypočítané súčty
- **order_status_history** – audit log: starý stav, nový stav, kto zmenil, kedy

RLS politiky: dealer vidí len svoje objednávky, admin vidí všetko.

## 3. Dealer Dashboard
- **Hlavná stránka** po prihlásení s:
  - CTA tlačidlo "Vytvoriť novú objednávku"
  - Sekcia **Drafty** (neodoslané objednávky)
  - Sekcia **Odoslané / História** s prehľadom (číslo, dátum, stav, suma bez/s DPH)
- Dealer môže editovať objednávku len v stavoch: Draft, Prijaté, Potvrdené
- Objednávky v stavoch Vybavované, Pripravené na odoslanie, Odoslané sú len na čítanie

## 4. Vytvorenie objednávky (Dealer)
- **Wizard-like flow**:
  1. Výber splatnosti (normálna 21 dní / rýchla 3 dni)
  2. Pridávanie produktov – vyhľadávanie podľa SKU/názvu, nastavenie množstva
  3. Automatický výpočet cien podľa rabatovej skupiny dealera a zvolenej splatnosti
  4. Sumár s cenami za kus aj riadkovo (bez DPH + s DPH)
  5. Uložiť ako Draft alebo rovno Odoslať (Draft → Prijaté)

## 5. Rabatový systém
- 4 rabatové skupiny (K1–K4) × 3 produktové kategórie × 2 typy splatnosti
- Pevná tabuľka rabatov uložená v databáze podľa špecifikácie (napr. K1 Stroje: 17%/20%)
- **Výpočet**: Dealer cena s DPH = predajná cena × (1 - rabat%), bez DPH = cena s DPH / 1.20
- DPH sadzba konfigurovateľná (default 20%)
- V UI vždy zobrazené: cena/ks bez DPH, cena/ks s DPH, riadkový súčet bez/s DPH

## 6. Admin Dashboard
- **Tabuľka všetkých objednávok** s filtrami:
  - Podľa dealera, stavu, dátumu, fulltext (číslo objednávky / SKU)
- **Detail objednávky**:
  - Zoznam položiek (SKU, názov, množstvo, ceny)
  - Súhrn (subtotal, DPH, total)
  - Dropdown na zmenu stavu + uložiť
  - Timeline/audit log zmien stavov
- Admin nemôže meniť rabat v existujúcej objednávke

## 7. Správa dealerov (Admin)
- Zoznam dealerov s ich rabatovou skupinou
- Možnosť zmeniť rabatovú skupinu (platí pre budúce objednávky)
- Vytvorenie nového dealera (admin vytvorí účet)

## 8. Správa produktov (Admin)
- Jednoduchý zoznam produktov s možnosťou pridať/editovať
- Placeholder pre budúci import (napr. Shopify feed)
- Seed dataset s realistickými SKU a cenami

## 9. Stavy objednávok
- Draft → Prijaté → Potvrdené → Vybavované → Pripravené na odoslanie → Odoslané
- Každá zmena stavu sa zapíše do audit logu
- Validácia povolených prechodov

## 10. UI / Layout
- Moderný čistý dizajn so sidebar navigáciou
- Sidebar menu podľa role (dealer vs admin)
- Všetky texty v slovenčine
- Responzívny dizajn

## 11. Seed dáta
- 1 admin účet, 2 dealer účty (K1 a K3)
- Produkty v každej kategórii s realistickými EGO Power+ SKU a cenami
- Ukážkové objednávky v rôznych stavoch na otestovanie

## Technický prístup
- **Frontend**: React + TypeScript + Tailwind + shadcn/ui
- **Backend**: Lovable Cloud (Supabase) – databáza, auth, RLS, edge functions
- **Bezpečnosť**: RLS politiky, server-side autorizácia, role-based routing, input validácia

