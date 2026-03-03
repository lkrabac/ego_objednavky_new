CREATE POLICY "Authenticated can read inventory"
  ON public.inventory_current FOR SELECT
  TO authenticated
  USING (true);