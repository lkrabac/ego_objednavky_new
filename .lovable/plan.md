

# Fix: SBOM Processing — Parts Not Extracted + Hotspot Offset

## Problems Identified

From the edge function logs:

1. **Parts not extracted**: On first run, "No parts-table pages found" (structure didn't classify them). On second run, it found 38 parts-table pages but sent the **entire 11MB PDF** to Gemini in one call — this likely timed out or Gemini couldn't focus on specific pages from a massive document.

2. **Hotspot coordinate offset**: Gemini returns bounding boxes relative to the PDF page's visual content area, but the viewer renders the full PDF page including margins. The coordinates don't align because Gemini's (0,0) may not match pdf.js canvas (0,0) — PDF pages often have margins/headers that shift the content area.

3. **Timeout**: Edge function shuts down after processing only ~2 diagram pages (90 pages × sequential AI calls = way too slow).

## Fix Plan

### 1. Parts extraction — per-page single-page PDFs (like hotspots)
Instead of sending the whole 11MB PDF, extract each parts-table page as a single-page PDF and send individually. Process in batches of 5 concurrently using `Promise.allSettled`.

### 2. Hotspot coordinates — explicit prompt improvement
The AI prompt needs to be crystal clear that coordinates are relative to the **full page rectangle** (0,0 = absolute top-left corner, 1,1 = absolute bottom-right corner of the entire page). Add explicit instruction to include margins/headers in the coordinate space. Also add a small padding factor to hotspot boxes to improve click targets.

### 3. Timeout — parallel processing with concurrency limit
Process diagram pages in parallel batches (5 at a time) instead of sequentially. This reduces total time from ~90 × 5s = 450s to ~18 × 5s = 90s.

### Files Modified
- `supabase/functions/process-sbom-pdf/index.ts` — all three fixes in the edge function

