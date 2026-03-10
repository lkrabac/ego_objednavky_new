-- SBOM (Spare Parts) Module Schema
-- Completely separate from regular orders

-- Enums
CREATE TYPE sbom_order_status AS ENUM (
  'sbom_draft',
  'sbom_prijate',
  'sbom_potvrdene',
  'sbom_vybavovane',
  'sbom_pripravene',
  'sbom_odoslane'
);

CREATE TYPE sbom_document_status AS ENUM (
  'uploaded',
  'processing',
  'ready',
  'error'
);

CREATE TYPE sbom_page_type AS ENUM (
  'diagram',
  'parts_table',
  'intro',
  'unknown'
);

-- Tables

CREATE TABLE sbom_categories (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  description text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE sbom_documents (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  category_id uuid NOT NULL REFERENCES sbom_categories(id) ON DELETE CASCADE,
  title text NOT NULL,
  storage_path text NOT NULL,
  file_name text NOT NULL,
  status sbom_document_status DEFAULT 'uploaded',
  page_count int,
  error_message text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE sbom_model_sections (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES sbom_documents(id) ON DELETE CASCADE,
  model_key text NOT NULL,
  start_page int NOT NULL,
  end_page int NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE sbom_pages (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES sbom_documents(id) ON DELETE CASCADE,
  page_index int NOT NULL,
  page_type sbom_page_type DEFAULT 'unknown',
  diagram_code text,
  model_section_id uuid REFERENCES sbom_model_sections(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE sbom_model_index (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES sbom_documents(id) ON DELETE CASCADE,
  model text,
  version text,
  sn_start text,
  sn_end text,
  year text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE sbom_parts_catalog_items (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES sbom_documents(id) ON DELETE CASCADE,
  model_key text NOT NULL,
  article_number text NOT NULL,
  part_number text,
  description text,
  default_qty int DEFAULT 1,
  source_page_index int,
  technical_notes text,
  replacement text,
  created_at timestamptz DEFAULT now()
);

-- SBOM Order number sequence
CREATE SEQUENCE sbom_order_number_seq START 1;

CREATE TABLE sbom_orders (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  order_number text NOT NULL DEFAULT '',
  dealer_id uuid NOT NULL REFERENCES auth.users(id),
  status sbom_order_status DEFAULT 'sbom_draft',
  category_id uuid REFERENCES sbom_categories(id),
  document_id uuid REFERENCES sbom_documents(id),
  model_key text,
  note text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE sbom_order_items (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES sbom_orders(id) ON DELETE CASCADE,
  article_number text NOT NULL,
  part_number text,
  description text,
  quantity int NOT NULL DEFAULT 1,
  source_page_index int,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE sbom_order_status_history (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES sbom_orders(id) ON DELETE CASCADE,
  old_status sbom_order_status,
  new_status sbom_order_status NOT NULL,
  changed_by uuid NOT NULL,
  changed_at timestamptz DEFAULT now()
);

-- Auto-generate SBOM order number: SBOM-YYYY00001
CREATE OR REPLACE FUNCTION generate_sbom_order_number()
RETURNS trigger AS $$
DECLARE
  seq_val int;
BEGIN
  seq_val := nextval('sbom_order_number_seq');
  NEW.order_number := 'SBOM-' || to_char(now(), 'YYYY') || lpad(seq_val::text, 5, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_sbom_order_number
  BEFORE INSERT ON sbom_orders
  FOR EACH ROW
  WHEN (NEW.order_number = '')
  EXECUTE FUNCTION generate_sbom_order_number();

-- Indexes
CREATE INDEX idx_sbom_parts_catalog_doc_model_page ON sbom_parts_catalog_items(document_id, model_key, source_page_index);
CREATE INDEX idx_sbom_parts_catalog_article ON sbom_parts_catalog_items(article_number);
CREATE INDEX idx_sbom_orders_dealer_status ON sbom_orders(dealer_id, status);
CREATE INDEX idx_sbom_pages_doc_page ON sbom_pages(document_id, page_index);
CREATE INDEX idx_sbom_model_sections_doc ON sbom_model_sections(document_id);
CREATE INDEX idx_sbom_model_index_doc ON sbom_model_index(document_id);

-- Storage bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('sbom-documents', 'sbom-documents', false)
ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "Authenticated users can read sbom documents"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'sbom-documents');

CREATE POLICY "Admins can upload sbom documents"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'sbom-documents'
    AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "Admins can delete sbom documents"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'sbom-documents'
    AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
  );

-- RLS
ALTER TABLE sbom_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE sbom_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE sbom_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE sbom_model_index ENABLE ROW LEVEL SECURITY;
ALTER TABLE sbom_model_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE sbom_parts_catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE sbom_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE sbom_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE sbom_order_status_history ENABLE ROW LEVEL SECURITY;

-- Admin: full access to all SBOM tables
CREATE POLICY "Admins full access sbom_categories" ON sbom_categories FOR ALL TO authenticated
  USING (has_role('admin', auth.uid())) WITH CHECK (has_role('admin', auth.uid()));

CREATE POLICY "Admins full access sbom_documents" ON sbom_documents FOR ALL TO authenticated
  USING (has_role('admin', auth.uid())) WITH CHECK (has_role('admin', auth.uid()));

CREATE POLICY "Admins full access sbom_pages" ON sbom_pages FOR ALL TO authenticated
  USING (has_role('admin', auth.uid())) WITH CHECK (has_role('admin', auth.uid()));

CREATE POLICY "Admins full access sbom_model_index" ON sbom_model_index FOR ALL TO authenticated
  USING (has_role('admin', auth.uid())) WITH CHECK (has_role('admin', auth.uid()));

CREATE POLICY "Admins full access sbom_model_sections" ON sbom_model_sections FOR ALL TO authenticated
  USING (has_role('admin', auth.uid())) WITH CHECK (has_role('admin', auth.uid()));

CREATE POLICY "Admins full access sbom_parts_catalog_items" ON sbom_parts_catalog_items FOR ALL TO authenticated
  USING (has_role('admin', auth.uid())) WITH CHECK (has_role('admin', auth.uid()));

CREATE POLICY "Admins full access sbom_orders" ON sbom_orders FOR ALL TO authenticated
  USING (has_role('admin', auth.uid())) WITH CHECK (has_role('admin', auth.uid()));

CREATE POLICY "Admins full access sbom_order_items" ON sbom_order_items FOR ALL TO authenticated
  USING (has_role('admin', auth.uid())) WITH CHECK (has_role('admin', auth.uid()));

CREATE POLICY "Admins full access sbom_order_status_history" ON sbom_order_status_history FOR ALL TO authenticated
  USING (has_role('admin', auth.uid())) WITH CHECK (has_role('admin', auth.uid()));

-- Dealers: read catalog data
CREATE POLICY "Dealers read sbom_categories" ON sbom_categories FOR SELECT TO authenticated
  USING (has_role('dealer', auth.uid()));

CREATE POLICY "Dealers read ready sbom_documents" ON sbom_documents FOR SELECT TO authenticated
  USING (has_role('dealer', auth.uid()) AND status = 'ready');

CREATE POLICY "Dealers read sbom_pages" ON sbom_pages FOR SELECT TO authenticated
  USING (has_role('dealer', auth.uid()));

CREATE POLICY "Dealers read sbom_model_index" ON sbom_model_index FOR SELECT TO authenticated
  USING (has_role('dealer', auth.uid()));

CREATE POLICY "Dealers read sbom_model_sections" ON sbom_model_sections FOR SELECT TO authenticated
  USING (has_role('dealer', auth.uid()));

CREATE POLICY "Dealers read sbom_parts_catalog_items" ON sbom_parts_catalog_items FOR SELECT TO authenticated
  USING (has_role('dealer', auth.uid()));

-- Dealers: CRUD own orders
CREATE POLICY "Dealers select own sbom_orders" ON sbom_orders FOR SELECT TO authenticated
  USING (dealer_id = auth.uid());

CREATE POLICY "Dealers insert own sbom_orders" ON sbom_orders FOR INSERT TO authenticated
  WITH CHECK (dealer_id = auth.uid());

CREATE POLICY "Dealers update own sbom_orders" ON sbom_orders FOR UPDATE TO authenticated
  USING (dealer_id = auth.uid() AND status IN ('sbom_draft', 'sbom_prijate', 'sbom_potvrdene'))
  WITH CHECK (dealer_id = auth.uid());

-- Dealers: CRUD own order items (via order ownership)
CREATE POLICY "Dealers select own sbom_order_items" ON sbom_order_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM sbom_orders WHERE id = order_id AND dealer_id = auth.uid()));

CREATE POLICY "Dealers insert own sbom_order_items" ON sbom_order_items FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM sbom_orders WHERE id = order_id AND dealer_id = auth.uid()));

CREATE POLICY "Dealers update own sbom_order_items" ON sbom_order_items FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM sbom_orders WHERE id = order_id AND dealer_id = auth.uid()
    AND status IN ('sbom_draft', 'sbom_prijate', 'sbom_potvrdene')));

CREATE POLICY "Dealers delete own sbom_order_items" ON sbom_order_items FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM sbom_orders WHERE id = order_id AND dealer_id = auth.uid()
    AND status IN ('sbom_draft', 'sbom_prijate', 'sbom_potvrdene')));

-- Dealers: read own order status history
CREATE POLICY "Dealers read own sbom_order_status_history" ON sbom_order_status_history FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM sbom_orders WHERE id = order_id AND dealer_id = auth.uid()));

CREATE POLICY "Dealers insert own sbom_order_status_history" ON sbom_order_status_history FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM sbom_orders WHERE id = order_id AND dealer_id = auth.uid()));
