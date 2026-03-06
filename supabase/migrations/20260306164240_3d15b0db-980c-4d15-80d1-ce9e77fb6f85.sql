
-- Expand hotspot source enum
ALTER TYPE public.sbom_hotspot_source ADD VALUE IF NOT EXISTS 'auto_textlayer';
ALTER TYPE public.sbom_hotspot_source ADD VALUE IF NOT EXISTS 'auto_vision';

-- Add columns to sbom_diagram_pages
ALTER TABLE public.sbom_diagram_pages
  ADD COLUMN IF NOT EXISTS page_type text DEFAULT 'diagram',
  ADD COLUMN IF NOT EXISTS page_label_text text,
  ADD COLUMN IF NOT EXISTS model_key_from_header text,
  ADD COLUMN IF NOT EXISTS needs_review boolean DEFAULT false;

-- Add confidence to hotspots
ALTER TABLE public.sbom_diagram_hotspots
  ADD COLUMN IF NOT EXISTS confidence double precision;

-- Model index table (from PDF index page)
CREATE TABLE IF NOT EXISTS public.sbom_model_index (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.sbom_documents(id) ON DELETE CASCADE,
  model text NOT NULL,
  version text,
  sn_start text,
  sn_end text,
  year text,
  UNIQUE(document_id, model, version)
);
ALTER TABLE public.sbom_model_index ENABLE ROW LEVEL SECURITY;

-- RLS for sbom_model_index
CREATE POLICY "Admins can manage sbom_model_index" ON public.sbom_model_index FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Authenticated can read sbom_model_index" ON public.sbom_model_index FOR SELECT TO authenticated USING (true);

-- Parts catalog table (parsed from parts-table pages)
CREATE TABLE IF NOT EXISTS public.sbom_parts_catalog_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.sbom_documents(id) ON DELETE CASCADE,
  model_key text NOT NULL,
  article_number text NOT NULL,
  part_number text,
  description text,
  default_qty integer DEFAULT 1,
  replacement text,
  technical_notes text,
  source_page_index integer
);
ALTER TABLE public.sbom_parts_catalog_items ENABLE ROW LEVEL SECURITY;

-- RLS for sbom_parts_catalog_items
CREATE POLICY "Admins can manage sbom_parts_catalog_items" ON public.sbom_parts_catalog_items FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Authenticated can read sbom_parts_catalog_items" ON public.sbom_parts_catalog_items FOR SELECT TO authenticated USING (true);
