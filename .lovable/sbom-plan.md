## SBOM Náhradné Diely — Implementačný plán

### Phase 1: Database schema ✅
- sbom_model_index, sbom_parts_catalog_items tables
- sbom_diagram_pages: page_type, page_label_text, model_key_from_header, needs_review columns
- sbom_diagram_hotspots: confidence column, auto_textlayer/auto_vision source enum values

### Phase 2: AI-powered PDF processing ✅
- process-sbom-pdf edge function rewritten with Gemini AI
- Structural parsing: index page → model list, page classification, model sections
- Parts catalog extraction from parts-table pages
- Auto-hotspot detection on diagram pages via Gemini Vision
- Dedup, normalization, confidence scoring, needs_review flagging

### Phase 3: Admin UI enhancements ✅
- AdminSbomDocumentDetail: tabs for viewer/model index/parts catalog
- Needs review filter, page type badges, auto/manual hotspot counts
- Reprocess button, model index editor, parts catalog viewer

### Phase 4: Dealer flow rework ✅
- Model selection from sbom_model_index with SN lookup
- Parts catalog popup on hotspot click (description, part_number, default_qty)
- Cart with catalog metadata

### Phase 5-6: Admin orders + polish ✅
- Hotspot source display (auto_textlayer, auto_vision, manual)
- All existing admin order features preserved

**Všetky fázy dokončené.**
