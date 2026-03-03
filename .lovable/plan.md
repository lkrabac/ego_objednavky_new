

# Add Stock Status Indicators to Order Cart

## Overview
Add a traffic-light indicator (green/yellow/red) to each product in the cart showing stock availability. This requires a database change (RLS policy) and UI updates.

## 1. Database: Allow dealers to read inventory

Currently `inventory_current` only has an admin SELECT policy. Dealers need read access to see stock levels.

**Migration:**
```sql
CREATE POLICY "Authenticated can read inventory"
  ON public.inventory_current FOR SELECT
  TO authenticated
  USING (true);
```

## 2. UI Changes in `src/pages/CreateOrder.tsx`

### Fetch inventory data
- Add state: `inventoryMap` -- a `Record<string, number>` mapping SKU to quantity
- In the existing `useEffect`, also fetch `inventory_current` (all rows, just `sku` and `quantity`)
- Build the map for quick lookup

### Stock status logic
Helper function to determine status from SKU:
- **Green** (3+ quantity): In stock, ready to deliver
- **Yellow** (1-2 quantity): Low stock -- show tooltip: "Nízky stav skladu. Objednávku je možné vytvoriť, ale dodanie nemusí byť okamžité. Kontaktujte nás pre overenie."
- **Red** (0 or negative): Out of stock -- show tooltip: "Vypredané. Kontaktujte nás pre informácie o dostupnosti."

### Visual indicator
For each cart line item, add a colored dot (circle) with a tooltip next to the product name:
- Green dot: `bg-green-500`
- Yellow dot: `bg-yellow-500`  
- Red dot: `bg-red-500`

Use the existing Tooltip component from `@/components/ui/tooltip`.

### Product search dropdown
Also show the stock indicator in the search dropdown results so dealers can see availability before adding.

## 3. Files to modify

| File | Change |
|------|--------|
| Migration (new) | Add RLS policy for authenticated users to read `inventory_current` |
| `src/pages/CreateOrder.tsx` | Fetch inventory, add stock indicators with tooltips to cart lines and search results |

## 4. No blocking on out-of-stock
Per the business rule mentioned in memory, dealers cannot add out-of-stock products. However, your request shows all 3 states in the cart. The indicators will be informational -- all products can still be added, but red items will show a warning message.

