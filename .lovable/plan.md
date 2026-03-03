

## Problém: Duplicitné číslo objednávky

### Príčina
Funkcia `generate_order_number()` používa `MAX()` na zistenie posledného čísla objednávky. Toto nie je atomická operácia — ak sa dva requesty spracujú súčasne, oba dostanú rovnaké číslo. Navyše, aj pri sekvenčnom spracovaní môže dôjsť k race condition, pretože `MAX()` sa vyhodnotí pred commitom predchádzajúcej transakcie.

### Riešenie
Nahradiť `MAX()` prístup Postgres sekvenciou, ktorá je atomická a bezpečná pre súbežné operácie.

### Technické zmeny

**1. Migrácia — nová sekvencia + aktualizovaná funkcia**

- Vytvoriť sekvenciu `order_number_seq` (inicializovaná na aktuálne maximum)
- Prepísať `generate_order_number()` aby používala `nextval('order_number_seq')` namiesto `MAX()`
- Sekvencia zaručí unikátnosť aj pri súbežných insertoch

Nová logika funkcie:
```sql
year_str := TO_CHAR(NOW(), 'YYYY');
seq_num := nextval('order_number_seq');
NEW.order_number := year_str || LPAD(seq_num::TEXT, 5, '0');
```

Toto eliminuje race condition a zaručí unikátnosť čísiel objednávok.

