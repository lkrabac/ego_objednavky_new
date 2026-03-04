
-- Add invoice_url column to orders
ALTER TABLE public.orders ADD COLUMN invoice_url text;

-- Create invoices storage bucket
INSERT INTO storage.buckets (id, name, public) VALUES ('invoices', 'invoices', true);

-- RLS: admins can upload to invoices bucket
CREATE POLICY "Admins can upload invoices"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'invoices' AND public.has_role(auth.uid(), 'admin')
);

-- RLS: admins can update invoices
CREATE POLICY "Admins can update invoices"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'invoices' AND public.has_role(auth.uid(), 'admin')
);

-- RLS: authenticated users can read invoices
CREATE POLICY "Authenticated can read invoices"
ON storage.objects
FOR SELECT
TO authenticated
USING (bucket_id = 'invoices');
