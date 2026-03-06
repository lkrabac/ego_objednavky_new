## SBOM Náhradné Diely — Implementačný plán

### Batch 1: Databázové tabuľky + Storage bucket ✅
- Enumy: `sbom_document_status`, `sbom_order_status`, `sbom_hotspot_source`
- Tabuľky: `sbom_categories`, `sbom_documents`, `sbom_model_sections`, `sbom_diagram_pages`, `sbom_diagram_hotspots`, `sbom_orders`, `sbom_order_items`, `sbom_order_status_history`
- Storage buckety: `sbom-documents`, `sbom-rendered-pages`
- RLS politiky pre všetky tabuľky
- Trigger na generovanie order_number (S2026XXXXX)
- Trigger na updated_at

### Batch 2: Sidebar navigácia + placeholder stránky
- Rozdeliť sidebar na 2 sekcie: "Objednávky" a "Náhradné diely (SBOM)"
- Nové routes:
  - Dealer: `/dealer/sbom`, `/dealer/sbom/orders/new`, `/dealer/sbom/orders/:id`
  - Admin: `/admin/sbom`, `/admin/sbom/orders/:id`, `/admin/sbom/categories`
- Placeholder komponenty

### Batch 3: Admin — SBOM kategórie + upload PDF
- CRUD kategórií
- Upload PDF do storage
- Edge function `process-sbom-pdf`

### Batch 4: Admin — manuálna korekcia modelov + diagramov
- Editácia model sekcií
- Editácia diagram_code
- Preview strán

### Batch 5: Admin — správa hotspotov
- Zoom/pan viewer
- Hotspot overlay + CRUD
- Voliteľná AI detekcia

### Batch 6: Dealer — SBOM objednávky (vytvorenie)
- SBOM Dashboard
- Wizard: kategória → model → diagramy → hotspot klik → košík
- Odoslanie objednávky

### Batch 7: Admin — SBOM objednávky dashboard + detail
- Tabuľka + filtre
- Detail s "Show on diagram"
- Zmena stavu + audit
- CSV export

### Batch 8: Polish + edge cases
- Dealer editácia
- Status timeline
- Email notifikácie
- Performance
