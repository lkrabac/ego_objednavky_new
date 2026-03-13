

## Oprava backorder logiky — odstránenie položiek z pôvodnej objednávky

### Problém
Keď admin presunie položku do backorderu, táto položka zostáva v pôvodnej objednávke s `confirmed_quantity = 0` a zobrazuje sa ako "Odobraté". Správne správanie: položky presunuté do backorderu by mali byť z pôvodnej objednávky úplne odstránené.

### Aktuálny stav objednávky 202600012
- Batéria 8.0Ah: `confirmed_quantity = 0`, ale riadok stále existuje → treba odstrániť
- Backorder 202600013 bol vytvorený správne s batériou

### Zmeny

**1. Oprava dát — objednávka 202600012**
Odstránenie položky "Batéria EGO Power+ 8.0 Ah" (item_id: `34c9a07f-...`) z order_items, keďže je v backorderi 202600013.

**2. Oprava kódu — `src/pages/admin/AdminOrderDetail.tsx`**
Po vytvorení backorderu (krok 6, riadok ~371) pridať mazanie pôvodných položiek, ktoré boli plne presunuté do backorderu (confirmed_quantity = 0 a backorder enabled):

```typescript
// After inserting backorder items, delete fully-backordered items from original order
const fullyBackorderedItemIds = backorderEntries
  .filter(([itemId]) => {
    const ci = confirmationItems[itemId];
    return ci && ci.confirmedQuantity === 0;
  })
  .map(([itemId]) => itemId);

if (fullyBackorderedItemIds.length > 0) {
  await supabase
    .from("order_items")
    .delete()
    .in("id", fullyBackorderedItemIds);
}
```

Položky, kde bolo množstvo iba znížené (nie na 0), zostanú v pôvodnej objednávke so zníženým `confirmed_quantity`.

