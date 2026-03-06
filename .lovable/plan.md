

## Order Status Timeline pre dealerov

Vizuálny tracker priebehu objednávky, ktorý dealerovi jasne ukazuje kde sa jeho objednávka nachádza v procese a čo ho čaká ďalej. Namiesto jedného badge-u uvidí celý workflow na jednom mieste.

### Čo to prinesie
- Dealer na prvý pohľad vidí, v akej fáze je objednávka
- Zníženie dopytov typu "kde je moja objednávka?" 
- Profesionálnejší dojem z platformy

### Implementácia

**1. Nový komponent `OrderStatusTimeline.tsx`**
- Horizontálny stepper zobrazujúci všetky fázy: Prijaté → Potvrdené → Vybavované → Pripravené → Odoslané
- Aktuálny stav zvýraznený (primary farba), dokončené stavy zelené s fajkou, budúce šedé
- Pod každým krokom dátum kedy sa stav zmenil (z `order_status_history`)
- Responsívny: na mobile vertikálny layout

**2. `DealerOrderDetail.tsx` — pridať timeline**
- Nahradiť jednoduchý Badge na vrchu stránky za `OrderStatusTimeline`
- Načítať `order_status_history` pre daný order a zobraziť dátumy zmien
- Draft objednávky timeline nezobrazujú (nemá zmysel)

**3. `DealerDashboard.tsx` — mini progress indikátor**
- Na každý riadok objednávky pridať malý progress bar alebo bodky zobrazujúce aktuálnu fázu
- Farebné bodky: zelené = dokončené, modrá = aktuálna, šedé = budúce

### Žiadne databázové zmeny
Tabuľka `order_status_history` už existuje a obsahuje všetky potrebné dáta.

