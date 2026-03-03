
-- Create delivery_addresses table
CREATE TABLE public.delivery_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label text NOT NULL,
  street text NOT NULL,
  city text NOT NULL,
  zip text NOT NULL,
  country text NOT NULL DEFAULT 'Slovensko',
  contact_person text,
  phone text,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.delivery_addresses ENABLE ROW LEVEL SECURITY;

-- Dealer can CRUD own addresses
CREATE POLICY "Dealers can select own addresses"
  ON public.delivery_addresses FOR SELECT
  USING (dealer_id = auth.uid());

CREATE POLICY "Dealers can insert own addresses"
  ON public.delivery_addresses FOR INSERT
  WITH CHECK (dealer_id = auth.uid());

CREATE POLICY "Dealers can update own addresses"
  ON public.delivery_addresses FOR UPDATE
  USING (dealer_id = auth.uid());

CREATE POLICY "Dealers can delete own addresses"
  ON public.delivery_addresses FOR DELETE
  USING (dealer_id = auth.uid());

-- Admin can read all
CREATE POLICY "Admins can select all addresses"
  ON public.delivery_addresses FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

-- Validation trigger: max 10 addresses per dealer
CREATE OR REPLACE FUNCTION public.check_max_delivery_addresses()
  RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = public
AS $$
BEGIN
  IF (SELECT count(*) FROM public.delivery_addresses WHERE dealer_id = NEW.dealer_id) >= 10 THEN
    RAISE EXCEPTION 'Maximum 10 delivery addresses per dealer';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_max_delivery_addresses
  BEFORE INSERT ON public.delivery_addresses
  FOR EACH ROW
  EXECUTE FUNCTION public.check_max_delivery_addresses();

-- Add delivery address columns to orders
ALTER TABLE public.orders
  ADD COLUMN delivery_address_id uuid REFERENCES public.delivery_addresses(id) ON DELETE SET NULL,
  ADD COLUMN delivery_address_snapshot jsonb;
