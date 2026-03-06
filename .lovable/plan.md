

# SBOM Module Rework — Implementation Plan

This is a major rework of the existing SBOM module. The current implementation has basic PDF page counting and manual hotspot placement. The new requirements add intelligent PDF parsing (index extraction, model detection, parts table parsing), automatic hotspot detection, parts catalog, and enhanced dealer/admin workflows.

## Current State vs Required

**Existing tables** that need modification:
- `sbom_diagram_hotspots` — needs `confidence`, expanded `source` enum, `needs_review` flag concept (on page level)
- `sbom_diagram_pages` — needs `page_type`, `page_label_text`, `model_key_from_header`, `needs_review`
- `sbom_documents` — OK as-is

**New tables needed:**
- `sbom_model_index` — parsed from PDF index page (model, version, sn_start, sn_end, year)
- `sbom_parts_catalog_items` — parsed from parts-table pages (article_number, part_number, description, default_qty, replacement, notes, source_page_index)

**Existing tables OK as-is:** `sbom_categories`, `sbom_model_sections`, `sbom_orders`, `sbom_order_items`, `sbom_order_status_history`

## Implementation Phases

### Phase 1: Database Schema Changes

**Migration 1 — Extend enums and tables:**

```sql
-- Expand hotspot source enum
ALTER TYPE public.sbom_hotspot_source ADD VALUE IF NOT EXISTS 'auto_textlayer';
ALTER TYPE public.sbom_hotspot_source ADD VALUE IF NOT EXISTS 'auto_vision';

-- Add columns to sbom_diagram_pages
ALTER TABLE public.sbom_diagram_pages
  ADD COLUMN IF NOT EXISTS page_type text DEFAULT 'diagram',  -- 'index', 'intro', 'diagram', 'parts_table'
  ADD COLUMN IF NOT EXISTS page_label_text text,              -- raw header e.g. "LM1900E_A | Page 16"
  ADD COLUMN IF NOT EXISTS model_key_from_header text,        -- parsed model key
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
```

**RLS policies** for new tables: admin full access, authenticated read.

### Phase 2: Enhanced PDF Processing Edge Function

Rewrite `process-sbom-pdf` to use **Lovable AI (Gemini)** for intelligent parsing:

1. **Download PDF, extract all text per page** using pdf-lib or a text extraction approach
2. **Send page texts to Gemini** in batches with structured tool calling to extract:
   - **Index page**: model list (model, version, sn_start, sn_end, year)
   - **Page classification**: for each page, identify type (index/intro/diagram/parts_table) and parse header pattern `MODEL_KEY | Page N`
   - **Parts tables**: extract rows (article_number, part_number, description, qty, replacement, notes)
3. **Auto-detect hotspots**: For diagram pages, use text-layer coordinates if available. If not, render page to image and send to Gemini Vision for article number detection with bounding boxes.
4. **Populate all tables**: `sbom_model_index`, `sbom_diagram_pages` (with page_type, model_key_from_header), `sbom_model_sections` (auto-computed from page headers), `sbom_parts_catalog_items`, `sbom_diagram_hotspots` (with source=auto_textlayer or auto_vision, confidence scores).
5. **Mark pages** with low hotspot count or low confidence as `needs_review = true`.

The edge function will:
- Use `LOVABLE_API_KEY` (already available) to call `https://ai.gateway.lovable.dev/v1/chat/completions`
- Use `google/gemini-2.5-flash` for text parsing (fast, cheap)
- Use `google/gemini-2.5-pro` for vision-based hotspot detection (needs image input)
- Use tool calling for structured output extraction

### Phase 3: Admin UI Enhancements

**AdminSbomDocumentDetail.tsx** — major rework:
- Show parsed model index table (editable — admin can fix model/version/SN)
- Show page list with type badges (index/intro/diagram/parts_table)
- "Needs review" filter to show pages requiring manual hotspot correction
- Per-page: show auto vs manual hotspot counts
- "Regenerate hotspots" button per page (re-runs AI detection, preserves manual overrides)
- Parts catalog viewer per model (parsed table data)
- Hotspot priority display: manual overrides shown over auto hotspots

**AdminSbomCategories.tsx** — minor: upload triggers enhanced processing

### Phase 4: Dealer Flow Rework

**CreateSbomOrder.tsx** — reworked wizard:
1. **Category selection** (same)
2. **Model selection from index** — show model list from `sbom_model_index` with version, SN range, year. Add SN input field that filters/recommends matching model.
3. **Diagram browser** — filtered to selected model's pages (diagram type only). Hotspot click shows popup with:
   - Article number (always)
   - If match in `sbom_parts_catalog_items`: description, part_number, default_qty
   - Qty input (pre-filled from catalog default_qty if available)
   - "Add to order" button
4. **Review & submit** (same)

### Phase 5: Admin SBOM Orders

**AdminSbomOrderDetail.tsx** — enhance "Open diagram at source" to highlight the specific hotspot on the diagram page.

### Phase 6: Edge Cases & Polish

- Hotspot dedup logic (same article_number near same position = merge)
- Label normalization (dash unification, whitespace removal, regex validation `^\d+(-\d+)?$`)
- Manual hotspot priority over auto when same article_number in same area
- Confidence threshold flagging

## Technical Notes

- **AI processing** happens server-side in the edge function. The PDF is downloaded from storage, text extracted, and pages rendered to images only when text-layer detection is insufficient.
- **Hotspot detection strategy**: First attempt text-layer extraction (coordinates from PDF text objects). Fall back to vision-based detection only for pages where text layer yields insufficient results.
- **Gemini tool calling** will be used for structured output (model index, parts table rows, hotspot bounding boxes) — no JSON parsing needed.
- The `sbom_hotspot_source` enum expansion to `auto_textlayer`/`auto_vision` requires a migration that runs before new values are inserted.
- Edge function will be long-running — may need to process in batches or use background processing for large PDFs.

## Estimated Scope

- **Phase 1**: 1 migration
- **Phase 2**: 1 edge function rewrite (~300 lines)
- **Phase 3**: 2 component rewrites
- **Phase 4**: 1 component rewrite
- **Phase 5-6**: Incremental updates

Total: ~8-10 files modified/created, 1 migration, 1 edge function.

