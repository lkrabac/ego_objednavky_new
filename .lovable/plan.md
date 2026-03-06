

# Fix: Hotspot Alignment + Part Number Mapping

## Problems Found

1. **Parts catalog is empty** — The edge function times out after ~3 batches (out of 18). Hotspot tasks are placed first in the task queue, parts tasks last, so parts extraction never runs.

2. **Hotspot offset** — Gemini returns coordinates based on its interpretation of a PDF data URL, which doesn't match pdf.js canvas rendering. All hotspots have identical tiny sizes (0.02 × 0.02) suggesting Gemini is guessing rather than measuring precisely.

3. **Part number mapping** — When a hotspot shows article_number "1", it should display the real part_number (e.g., "5640010003") from the parts catalog for that model.

## Fix Plan

### 1. Edge Function — Fix task ordering and parts extraction

**File:** `supabase/functions/process-sbom-pdf/index.ts`

- **Interleave tasks**: Alternate between parts and hotspot tasks so both types get processed before any timeout. Parts tasks first since they're faster (text extraction vs vision).
- **Batch parts pages**: Send 3-5 parts-table pages per AI call instead of 1, reducing total API calls.

### 2. Edge Function — Fix hotspot alignment with center-point approach

Instead of trusting Gemini's bounding boxes (which are imprecise for PDFs), switch to a **center-point** strategy:
- Ask Gemini to return the **center point** (cx, cy) of each article number label
- Create fixed-size boxes around each center point (e.g., 0.035 × 0.025)
- This eliminates the bounding box precision issue entirely

### 3. Viewer — Display part_number from catalog on hotspots

**File:** `src/components/sbom/DiagramHotspotViewer.tsx`

- Add optional `partsCatalog` prop to DiagramHotspotViewer
- On each hotspot overlay, look up the article_number in the catalog for the current model
- Display the part_number (e.g., "5640010003") as the hotspot label instead of just the article_number

**File:** `src/pages/sbom/CreateSbomOrder.tsx`

- Pass `partsCatalog` and `selectedModelKey` to DiagramHotspotViewer
- The popup already does catalog lookup — just need to also pass it to the viewer for label display

### 4. Viewer — Also pass catalog in admin view

**File:** `src/pages/sbom/AdminSbomDocumentDetail.tsx`

- Pass parts catalog to DiagramHotspotViewer so admin also sees part numbers on hotspots.

## Summary of Changes

| File | Change |
|------|--------|
| `process-sbom-pdf/index.ts` | Parts-first task ordering, center-point hotspot detection, batched parts extraction |
| `DiagramHotspotViewer.tsx` | Add `partsCatalog` + `modelKey` props, display part_number on labels |
| `CreateSbomOrder.tsx` | Pass partsCatalog and modelKey to viewer |
| `AdminSbomDocumentDetail.tsx` | Pass partsCatalog to viewer |

