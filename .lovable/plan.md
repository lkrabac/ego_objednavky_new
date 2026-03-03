

# Inventory Sync Endpoint

## Overview
Create a secure backend endpoint that accepts inventory data from your Python script and stores it in the database. The endpoint will be protected by a secret token header.

## What will be created

### 1. Database Tables
Two new tables:
- **inventory_current** -- stores the latest quantity per SKU (primary key on SKU, upserted on each sync)
- **inventory_history** -- append-only log of every sync event for auditing

RLS will be enabled on both tables. Policies will allow admins to read data (for potential dashboard use) but no public access. The edge function uses the service role key which bypasses RLS.

### 2. Backend Function: `inventory-sync`
A server-side function that:
- Accepts POST requests with JSON body `{ "inventory": { "SKU": quantity, ... } }`
- Validates the `x-sync-secret` header against a stored secret (`INVENTORY_SYNC_SECRET`)
- Uses the service role key to upsert each SKU into `inventory_current` and insert into `inventory_history`
- Returns `{ "success": true, "updated": N }`
- Rejects unauthorized or malformed requests

### 3. Secret Configuration
You will be asked to set one secret:
- **INVENTORY_SYNC_SECRET** -- a token your Python script sends in the `x-sync-secret` header

### 4. Config Update
Add `verify_jwt = false` for the function in `supabase/config.toml` since this is a machine-to-machine endpoint authenticated via custom header, not a user JWT.

## How your Python script will call it

```python
import requests

url = "https://cbcyzuzjnmbdpuvalvry.supabase.co/functions/v1/inventory-sync"
headers = {
    "Content-Type": "application/json",
    "x-sync-secret": "YOUR_SECRET_VALUE"
}
data = {
    "inventory": {
        "LM1910E": 5,
        "LM1912E": 3,
        "ST1610E-T": 7
    }
}
response = requests.post(url, json=data, headers=headers)
print(response.json())
```

## Technical Details

### Database migration SQL
```sql
CREATE TABLE IF NOT EXISTS public.inventory_current (
  sku text PRIMARY KEY,
  quantity integer NOT NULL,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.inventory_current ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read inventory"
  ON public.inventory_current FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.inventory_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sku text NOT NULL,
  quantity integer NOT NULL,
  synced_at timestamptz DEFAULT now()
);

ALTER TABLE public.inventory_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read inventory history"
  ON public.inventory_history FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
```

### Edge function: `supabase/functions/inventory-sync/index.ts`
- Validates `x-sync-secret` header against `INVENTORY_SYNC_SECRET` env var
- Parses JSON body, validates structure
- Uses service role client to upsert `inventory_current` and insert `inventory_history` in bulk
- Returns success response with count of updated SKUs

### Config: `supabase/config.toml`
Add:
```toml
[functions.inventory-sync]
verify_jwt = false
```

## Steps
1. Create database migration (2 tables + RLS policies)
2. Ask you to set the `INVENTORY_SYNC_SECRET` secret
3. Create the edge function
4. Update config.toml

