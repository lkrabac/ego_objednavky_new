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