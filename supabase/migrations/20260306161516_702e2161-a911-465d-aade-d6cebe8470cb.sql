
-- 1. Create enums
CREATE TYPE public.sbom_document_status AS ENUM ('uploading', 'processing', 'ready', 'error');
CREATE TYPE public.sbom_order_status AS ENUM ('draft', 'prijate', 'potvrdene', 'vybavovane', 'pripravene_na_odoslanie', 'odoslane');
CREATE TYPE public.sbom_hotspot_source AS ENUM ('auto', 'manual');

-- 2. sbom_categories
CREATE TABLE public.sbom_categories (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.sbom_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read sbom_categories" ON public.sbom_categories FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage sbom_categories" ON public.sbom_categories FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- 3. sbom_documents
CREATE TABLE public.sbom_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  category_id UUID NOT NULL REFERENCES public.sbom_categories(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  status sbom_document_status NOT NULL DEFAULT 'uploading',
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.sbom_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read sbom_documents" ON public.sbom_documents FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage sbom_documents" ON public.sbom_documents FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- 4. sbom_model_sections
CREATE TABLE public.sbom_model_sections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id UUID NOT NULL REFERENCES public.sbom_documents(id) ON DELETE CASCADE,
  model_key TEXT NOT NULL,
  start_page INT NOT NULL,
  end_page INT NOT NULL
);
ALTER TABLE public.sbom_model_sections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read sbom_model_sections" ON public.sbom_model_sections FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage sbom_model_sections" ON public.sbom_model_sections FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- 5. sbom_diagram_pages
CREATE TABLE public.sbom_diagram_pages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id UUID NOT NULL REFERENCES public.sbom_documents(id) ON DELETE CASCADE,
  model_section_id UUID REFERENCES public.sbom_model_sections(id) ON DELETE SET NULL,
  diagram_code TEXT,
  page_index INT NOT NULL,
  rendered_image_url TEXT
);
ALTER TABLE public.sbom_diagram_pages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read sbom_diagram_pages" ON public.sbom_diagram_pages FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage sbom_diagram_pages" ON public.sbom_diagram_pages FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- 6. sbom_diagram_hotspots
CREATE TABLE public.sbom_diagram_hotspots (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  diagram_page_id UUID NOT NULL REFERENCES public.sbom_diagram_pages(id) ON DELETE CASCADE,
  article_number TEXT NOT NULL,
  x_norm DOUBLE PRECISION NOT NULL,
  y_norm DOUBLE PRECISION NOT NULL,
  w_norm DOUBLE PRECISION NOT NULL,
  h_norm DOUBLE PRECISION NOT NULL,
  source sbom_hotspot_source NOT NULL DEFAULT 'manual',
  updated_by UUID
);
ALTER TABLE public.sbom_diagram_hotspots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read sbom_diagram_hotspots" ON public.sbom_diagram_hotspots FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage sbom_diagram_hotspots" ON public.sbom_diagram_hotspots FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- 7. sbom_orders
CREATE TABLE public.sbom_orders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  dealer_id UUID NOT NULL,
  category_id UUID REFERENCES public.sbom_categories(id) ON DELETE SET NULL,
  model_key TEXT,
  status sbom_order_status NOT NULL DEFAULT 'draft',
  note TEXT,
  order_number TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.sbom_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Dealers can read own sbom_orders" ON public.sbom_orders FOR SELECT TO authenticated USING (dealer_id = auth.uid());
CREATE POLICY "Dealers can insert own sbom_orders" ON public.sbom_orders FOR INSERT TO authenticated WITH CHECK (dealer_id = auth.uid());
CREATE POLICY "Dealers can update own sbom_orders" ON public.sbom_orders FOR UPDATE TO authenticated USING (dealer_id = auth.uid());
CREATE POLICY "Admins can read all sbom_orders" ON public.sbom_orders FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can manage sbom_orders" ON public.sbom_orders FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Order number generation for SBOM orders
CREATE SEQUENCE IF NOT EXISTS sbom_order_number_seq START 1;

CREATE OR REPLACE FUNCTION public.generate_sbom_order_number()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  year_str TEXT;
  seq_num INTEGER;
BEGIN
  year_str := TO_CHAR(NOW(), 'YYYY');
  seq_num := nextval('sbom_order_number_seq');
  NEW.order_number := 'S' || year_str || LPAD(seq_num::TEXT, 5, '0');
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_sbom_order_number
  BEFORE INSERT ON public.sbom_orders
  FOR EACH ROW
  WHEN (NEW.order_number = '' OR NEW.order_number IS NULL)
  EXECUTE FUNCTION public.generate_sbom_order_number();

-- updated_at trigger
CREATE TRIGGER set_sbom_orders_updated_at
  BEFORE UPDATE ON public.sbom_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();

-- 8. sbom_order_items
CREATE TABLE public.sbom_order_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sbom_order_id UUID NOT NULL REFERENCES public.sbom_orders(id) ON DELETE CASCADE,
  article_number TEXT NOT NULL,
  qty INT NOT NULL DEFAULT 1,
  diagram_code TEXT,
  page_index INT
);
ALTER TABLE public.sbom_order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Dealers can manage own sbom_order_items" ON public.sbom_order_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.sbom_orders WHERE sbom_orders.id = sbom_order_items.sbom_order_id AND sbom_orders.dealer_id = auth.uid()));
CREATE POLICY "Admins can manage sbom_order_items" ON public.sbom_order_items FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- 9. sbom_order_status_history
CREATE TABLE public.sbom_order_status_history (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sbom_order_id UUID NOT NULL REFERENCES public.sbom_orders(id) ON DELETE CASCADE,
  old_status sbom_order_status,
  new_status sbom_order_status NOT NULL,
  changed_by UUID NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.sbom_order_status_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Dealers can read own sbom_order_status_history" ON public.sbom_order_status_history FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.sbom_orders WHERE sbom_orders.id = sbom_order_status_history.sbom_order_id AND sbom_orders.dealer_id = auth.uid()));
CREATE POLICY "Admins can manage sbom_order_status_history" ON public.sbom_order_status_history FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Authenticated can insert sbom_order_status_history" ON public.sbom_order_status_history FOR INSERT TO authenticated
  WITH CHECK (changed_by = auth.uid());

-- 10. Storage buckets
INSERT INTO storage.buckets (id, name, public) VALUES ('sbom-documents', 'sbom-documents', true);
INSERT INTO storage.buckets (id, name, public) VALUES ('sbom-rendered-pages', 'sbom-rendered-pages', true);

-- Storage RLS for sbom-documents
CREATE POLICY "Admins can upload sbom documents" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'sbom-documents' AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Anyone can read sbom documents" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'sbom-documents');
CREATE POLICY "Admins can delete sbom documents" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'sbom-documents' AND public.has_role(auth.uid(), 'admin'));

-- Storage RLS for sbom-rendered-pages
CREATE POLICY "Admins can upload sbom rendered pages" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'sbom-rendered-pages' AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Anyone can read sbom rendered pages" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'sbom-rendered-pages');
CREATE POLICY "Admins can delete sbom rendered pages" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'sbom-rendered-pages' AND public.has_role(auth.uid(), 'admin'));
