

## SBOM Náhradné Diely — Samostatný modul (Plán implementácie v dávkach)

Toto je rozsiahly modul, ktorý vyžaduje 6-8 implementačných dávok. Vytvorím `.lovable/sbom-plan.md` s kompletným plánom a začneme implementovať po dávkach.

---

### Batch 1: Databázové tabuľky + Storage bucket

**Nové tabuľky:**
- `sbom_categories` (id, name, created_at)
- `sbom_documents` (id, category_id FK, filename, storage_path, status enum[uploading/processing/ready/error], uploaded_at)
- `sbom_model_sections` (id, document_id FK, model_key text, start_page int, end_page int)
- `sbom_diagram_pages` (id, document_id FK, model_section_id FK, diagram_code text, page_index int, rendered_image_url text)
- `sbom_diagram_hotspots` (id, diagram_page_id FK, article_number text, x_norm float, y_norm float, w_norm float, h_norm float, source enum[auto/manual], updated_by uuid)
- `sbom_orders` (id, dealer_id, category_id FK, model_key, status enum[draft/prijate/potvrdene/vybavovane/pripravene/odoslane], note, created_at, updated_at)
- `sbom_order_items` (id, sbom_order_id FK, article_number text, qty int, diagram_code text, page_index int)
- `sbom_order_status_history` (id, sbom_order_id FK, old_status, new_status, changed_by, changed_at)

**Nový enum:** `sbom_order_status` (draft, prijate, potvrdene, vybavovane, pripravene_na_odoslanie, odoslane)

**Storage bucket:** `sbom-documents` (public) + `sbom-rendered-pages` (public)

**RLS:** Dealer CRUD own orders, read documents/pages/hotspots. Admin full access.

### Batch 2: Sidebar navigácia + placeholder stránky

- Rozdeliť sidebar na 2 sekcie: "Objednávky" a "Náhradné diely (SBOM)"
- Nové routes:
  - Dealer: `/dealer/sbom`, `/dealer/sbom/orders/new`, `/dealer/sbom/orders/:id`
  - Admin: `/admin/sbom`, `/admin/sbom/orders/:id`, `/admin/sbom/categories`
- Placeholder komponenty pre všetky nové stránky

### Batch 3: Admin — SBOM kategórie + upload PDF

- Stránka `AdminSbomCategories`: CRUD kategórií
- Upload PDF do storage bucketu
- Edge function `process-sbom-pdf`:
  - Prijme PDF, rozdelí na strany (pomocou pdf-lib alebo podobnej knižnice)
  - Renderuje strany ako obrázky (uloží do `sbom-rendered-pages`)
  - Pokúsi sa detegovať model sekcie z textu na stranách
  - Vytvorí záznamy v `sbom_model_sections` a `sbom_diagram_pages`
  - Nastaví status dokumentu na `ready`

### Batch 4: Admin — manuálna korekcia modelov + diagramov

- Admin UI na editáciu model sekcií (start_page, end_page, model_key)
- Admin UI na editáciu diagram_code pre jednotlivé strany
- Preview renderovaných strán s navigáciou

### Batch 5: Admin — správa hotspotov

- Viewer renderovanej strany so zoom/pan (CSS transform)
- Overlay hotspotov (absolútne pozicované podľa bbox_norm)
- Admin môže pridať/editovať/zmazať hotspoty (klik na obrázok → zadaj article_number)
- Automatická detekcia hotspotov cez AI (edge function s Gemini) — voliteľné

### Batch 6: Dealer — SBOM objednávky (vytvorenie)

- SBOM Dashboard dealera: drafty, história, štatistiky
- Wizard na novú SBOM objednávku:
  1. Výber kategórie
  2. Výber modelu
  3. Prehliadanie diagramov s hotspot overlay
  4. Klik na hotspot → popup s qty → pridať do košíka
- Sidebar "košík" počas prehliadania diagramov
- Odoslanie objednávky (draft → prijaté)

### Batch 7: Admin — SBOM objednávky dashboard + detail

- Tabuľka SBOM objednávok s filtrami (dealer, kategória, model, stav, dátum, číslo dielu)
- Detail objednávky: položky s "Show on diagram" linkom
- Zmena stavu + audit história
- Export do CSV

### Batch 8: Polish + edge cases

- Dealer editácia SBOM objednávky (draft/prijaté/potvrdené)
- Order status timeline pre SBOM
- Email notifikácie
- Performance optimalizácie (lazy load, caching)

---

### Technické poznámky

- **PDF processing**: Edge function s `pdf-lib` na rozdelenie strán. Renderovanie strán na obrázky vyžaduje buď externú službu alebo klientske renderovanie cez `pdfjs-dist`.
- **Hotspot detekcia**: Gemini vision API cez Lovable AI na identifikáciu čísel dielov na diagrame.
- **Zoom/pan viewer**: CSS transform-based s wheel/touch support, hotspot overlay cez absolútne pozicované `div` elementy s normalizovanými súradnicami.
- **Oddelenie od bežných objednávok**: Kompletne separátne tabuľky, enumy, stránky. Žiadne zdieľanie s existujúcimi order tabuľkami.

Plán bude zapísaný do `.lovable/sbom-plan.md` a implementácia začne od Batch 1.

