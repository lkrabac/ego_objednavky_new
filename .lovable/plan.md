

# Redesign: Remove Hotspots, Add Parts List with Quick-Add by Number

## What Changes

The diagram viewer becomes a simple PDF viewer (no hotspot overlays). Next to it, a parts list table for the selected model is shown, plus an input field where the dealer types a diagram number (e.g. "35") and clicks "Add" — the system looks up the part in the catalog and adds it to the cart automatically.

## Changes

### 1. `DiagramHotspotViewer.tsx` → Simplify to pure PDF viewer
- Remove all hotspot overlay rendering, hotspot click handling, add/edit hotspot dialogs
- Remove `hotspots`, `partsCatalog`, `modelKey`, `onHotspotClick`, `onAddHotspot`, `onUpdateHotspot`, `onDeleteHotspot` props
- Keep: PDF rendering, zoom, pan — rename component to `PdfDiagramViewer` or just simplify in-place
- Remove the editable drawing mode entirely

### 2. `CreateSbomOrder.tsx` — Diagram step redesign
- Remove hotspots query and `handleHotspotClick`
- Remove hotspot popup dialog
- Add a **quick-add input** in the sidebar (next to cart): an input field for "Číslo z diagramu" (e.g. 35) + quantity + "Pridať" button
  - On submit: look up `article_number` matching the input in `partsCatalog` for `selectedModelKey`
  - If found: auto-populate description, part_number, add to cart with toast
  - If not found: show error "Diel s číslom X nebol nájdený v katalógu"
- Add a **parts catalog table** below the quick-add or as a collapsible section showing all parts for the selected model (article_number, part_number, description, qty) with an "Add" button on each row
- Remove `DiagramHotspotViewer` hotspot-related props, just pass `pdfUrl` and `pageIndex`

### 3. `AdminSbomDocumentDetail.tsx` — Remove hotspot viewer usage (if referencing hotspots)
- Keep admin page functional but remove hotspot overlay from diagram viewer there too, or keep it for admin editing purposes (will check and adapt)

### Files Modified
| File | Change |
|------|--------|
| `DiagramHotspotViewer.tsx` | Strip hotspot overlays, keep as pure PDF viewer |
| `CreateSbomOrder.tsx` | Replace hotspot click flow with quick-add input + parts table in sidebar |

