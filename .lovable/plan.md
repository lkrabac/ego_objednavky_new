

## Vylepšenie výberu produktov — predvolený zoznam + väčšia sekcia

### Čo sa zmení

1. **Produkty sa zobrazia ihneď** — bez nutnosti písať do vyhľadávania. Pod search polom sa zobrazí scrollovateľný zoznam všetkých aktívnych produktov (max ~20 viditeľných, zvyšok cez scroll). Vyhľadávanie filtruje tento zoznam v reálnom čase.

2. **Väčšia sekcia produktov** — zoznam dostupných produktov bude mať výšku cca `max-h-96` (384px) namiesto aktuálnych `max-h-48`, s použitím `ScrollArea` pre plynulý scroll.

3. **Zoznam sa zobrazuje vždy** — odstráni sa podmienka `search &&` pri renderovaní zoznamu produktov. Produkty budú viditeľné okamžite po načítaní stránky.

### Technické zmeny v `CreateOrder.tsx`

- Odstrániť podmienku `search && filteredProducts.length > 0` → nahradiť len `filteredProducts.length > 0`
- Zmeniť `max-h-48` na `max-h-96` na kontajneri zoznamu
- Zvýšiť limit `.slice(0, 10)` na `.slice(0, 30)` aby sa zobrazilo viac produktov
- Importovať `ScrollArea` pre lepší scroll UX

