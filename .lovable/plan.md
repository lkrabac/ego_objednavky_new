

## Vylepšenie Dealer Dashboard — filtre a štatistiky

### Čo sa zmení

**1. Štatistické karty na vrchu dashboardu**
- 4 malé karty v rade: Celkom objednávok | Aktívne (prijaté–pripravené) | Odoslané | Drafty
- Každá karta s počtom a ikonou, rýchly prehľad bez skrolovania

**2. Filtrovanie odoslaných objednávok**
- Panel filtrov nad sekciou "Odoslané / História":
  - **Filter podľa stavu**: Select/dropdown s možnosťami Všetky / Prijaté / Potvrdené / Vybavované / Pripravené / Odoslané
  - **Filter podľa dátumu**: Dva date pickery (od–do) pomocou existujúceho Popover + Calendar komponentu
- Filtre sa aplikujú na klientskej strane (dáta už sú načítané)
- Tlačidlo "Zrušiť filtre" keď sú aktívne

**3. Technické zmeny**

**`DealerDashboard.tsx`:**
- Nové state: `statusFilter` (string | null), `dateFrom` (Date | null), `dateTo` (Date | null)
- Štatistické karty počítajú z celého `orders` poľa (nefiltrovane)
- `submitted` pole sa ďalej filtruje podľa statusFilter a dátumového rozsahu
- Import `Select`, `Popover`, `Calendar`, `Badge` pre filter UI
- Ikony z lucide: `Package`, `Truck`, `Clock`, `Filter`

### Žiadne databázové zmeny
Všetko na klientskej strane, dáta už existujú.

