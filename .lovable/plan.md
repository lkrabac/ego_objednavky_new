

## Oprava logiky semaforu dostupnosti

### Problém
Aktuálne funkcia `getStockStatus` počíta `effectiveQty = available - orderedQty`. Ak je skladom 1 ks a dealer objedná 1 ks, `effectiveQty = 0` → červená. Dealer chce vidieť žltú, pretože produkt je ešte dostupný.

### Riešenie
Zmeniť logiku tak, aby semafor ukazoval stav skladu **pred odpočítaním objednávky** (teda podľa `available`), nie podľa zvyšku po objednávke:

- **Zelená**: `available >= 3`
- **Žltá**: `available >= 1` (1-2 ks)
- **Červená**: `available <= 0`
- **Červená (prekročenie)**: ostáva ak `orderedQty > available`

Zmena bude v súbore `src/pages/CreateOrder.tsx`, funkcia `getStockStatus` — použiť `available` namiesto `effectiveQty` pre určenie farby.

