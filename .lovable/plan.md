

# Fix: SBOM PDF Processing - AI Cannot Read PDF URLs

## Root Cause

The Gemini AI gateway rejects PDF files sent as `image_url` with a public URL. The error is explicit:
> "Unsupported image format for URL: ...pdf. Supported formats: PNG, JPEG, WebP, GIF. For other formats, use a data URL with the MIME type specified."

All three AI steps (structure extraction, parts extraction, hotspot detection) fail because they pass the PDF's public URL as an `image_url`.

## Fix

Convert the PDF binary to a **base64 data URL** with `data:application/pdf;base64,...` — Gemini supports PDFs via data URLs, just not via URL references.

### Changes to `process-sbom-pdf/index.ts`:

1. **Create a base64 data URL** from the downloaded PDF bytes (once, reuse for all steps):
   ```typescript
   const base64Pdf = btoa(String.fromCharCode(...new Uint8Array(pdfBytes)));
   const pdfDataUrl = `data:application/pdf;base64,${base64Pdf}`;
   ```

2. **Step 1 (Structure)** and **Step 2 (Parts)**: Replace `{ type: "image_url", image_url: { url: publicUrl } }` with `{ type: "image_url", image_url: { url: pdfDataUrl } }`.

3. **Step 3 (Hotspots)**: For per-page hotspot detection, extract each page as a single-page PDF using `pdf-lib`, convert to base64 data URL, and send that instead. This is more efficient and gives the AI a focused view of one page:
   ```typescript
   const singlePageDoc = await PDFDocument.create();
   const [copiedPage] = await singlePageDoc.copyPages(pdfDoc, [pageIndex]);
   singlePageDoc.addPage(copiedPage);
   const singlePageBytes = await singlePageDoc.save();
   const pageBase64 = btoa(String.fromCharCode(...new Uint8Array(singlePageBytes)));
   const pageDataUrl = `data:application/pdf;base64,${pageBase64}`;
   ```

4. **Large PDF handling**: For very large PDFs, the base64 string could be huge. Add a chunked base64 conversion helper to avoid stack overflow from `String.fromCharCode(...spread)` on large arrays.

### Files Modified:
- `supabase/functions/process-sbom-pdf/index.ts` — fix all three AI call steps to use data URLs instead of public URLs

