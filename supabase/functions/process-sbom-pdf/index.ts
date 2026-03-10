import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { PDFDocument } from "https://esm.sh/pdf-lib@1.17.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const AI_GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const apiKey = Deno.env.get("LOVABLE_API_KEY") || "";

  const admin = createClient(supabaseUrl, serviceRoleKey);

  try {
    const { documentId } = await req.json();
    if (!documentId) throw new Error("documentId required");

    // Fetch document
    const { data: doc, error: docError } = await admin
      .from("sbom_documents")
      .select("*")
      .eq("id", documentId)
      .single();

    if (docError || !doc) throw new Error("Document not found");

    // Update status to processing
    await admin
      .from("sbom_documents")
      .update({ status: "processing" })
      .eq("id", documentId);

    // Download PDF
    const { data: fileData, error: dlError } = await admin.storage
      .from("sbom-documents")
      .download(doc.storage_path);

    if (dlError || !fileData) throw new Error("Failed to download PDF");

    const pdfBytes = await fileData.arrayBuffer();

    // Get page count using pdf-lib
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const pageCount = pdfDoc.getPageCount();

    // Update page count
    await admin
      .from("sbom_documents")
      .update({ page_count: pageCount })
      .eq("id", documentId);

    // Create page records
    const pageRecords = Array.from({ length: pageCount }, (_, i) => ({
      document_id: documentId,
      page_index: i,
      page_type: "unknown",
    }));

    // Delete existing pages (for reprocess)
    await admin.from("sbom_pages").delete().eq("document_id", documentId);
    await admin.from("sbom_model_index").delete().eq("document_id", documentId);
    await admin.from("sbom_model_sections").delete().eq("document_id", documentId);
    await admin.from("sbom_parts_catalog_items").delete().eq("document_id", documentId);

    // Insert pages
    await admin.from("sbom_pages").insert(pageRecords);

    // Set to READY immediately — dealers can now see the document
    await admin
      .from("sbom_documents")
      .update({ status: "ready", error_message: null })
      .eq("id", documentId);

    // Return success immediately — AI extraction continues below
    const response = new Response(
      JSON.stringify({ success: true, pageCount }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

    // Continue with AI extraction in the background
    if (apiKey) {
      // Run AI extraction without blocking the response
      runAiExtraction(admin, documentId, pdfDoc, pdfBytes, apiKey).catch(
        async (err) => {
          console.error("AI extraction error:", err);
          await admin
            .from("sbom_documents")
            .update({ error_message: `AI extraction failed: ${err.message}` })
            .eq("id", documentId);
        }
      );
    }

    return response;
  } catch (err) {
    console.error("process-sbom-pdf error:", err);

    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

async function runAiExtraction(
  admin: any,
  documentId: string,
  pdfDoc: any,
  pdfBytes: ArrayBuffer,
  apiKey: string
) {
  const pageCount = pdfDoc.getPageCount();

  // Extract individual pages as base64 PDFs for AI processing
  async function getPageAsBase64(pageIndex: number): Promise<string> {
    const singlePageDoc = await PDFDocument.create();
    const [copiedPage] = await singlePageDoc.copyPages(pdfDoc, [pageIndex]);
    singlePageDoc.addPage(copiedPage);
    const bytes = await singlePageDoc.save();
    const base64 = btoa(String.fromCharCode(...new Uint8Array(bytes)));
    return base64;
  }

  async function callAI(messages: any[], model = "gemini-2.5-flash"): Promise<string> {
    const res = await fetch(AI_GATEWAY, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`AI API error ${res.status}: ${text}`);
    }

    const data = await res.json();
    return data.choices?.[0]?.message?.content || "";
  }

  // Step 1: Analyze document structure from first few pages
  try {
    const firstPageB64 = await getPageAsBase64(0);
    const secondPageB64 = pageCount > 1 ? await getPageAsBase64(1) : null;

    const structurePrompt = `Analyze this SBOM PDF document. The first page typically contains a model index table.
Extract the model index in JSON format. Each entry should have:
- model: string (model name/key)
- version: string
- sn_start: string (serial number start)
- sn_end: string (serial number end)
- year: string

Also identify the document structure by looking at headers on pages. Models sections have headers like "MODELKEY | Page N".

Return ONLY a JSON object with this structure:
{
  "model_index": [{"model": "...", "version": "...", "sn_start": "...", "sn_end": "...", "year": "..."}],
  "notes": "any observations about document structure"
}`;

    const messages = [
      {
        role: "user",
        content: [
          { type: "text", text: structurePrompt },
          {
            type: "image_url",
            image_url: { url: `data:application/pdf;base64,${firstPageB64}` },
          },
          ...(secondPageB64
            ? [
                {
                  type: "image_url",
                  image_url: { url: `data:application/pdf;base64,${secondPageB64}` },
                },
              ]
            : []),
        ],
      },
    ];

    const structureResponse = await callAI(messages);

    // Parse model index
    const jsonMatch = structureResponse.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.model_index && Array.isArray(parsed.model_index)) {
          const indexRecords = parsed.model_index.map((m: any) => ({
            document_id: documentId,
            model: m.model || null,
            version: m.version || null,
            sn_start: m.sn_start || null,
            sn_end: m.sn_end || null,
            year: m.year || null,
          }));

          if (indexRecords.length > 0) {
            await admin.from("sbom_model_index").insert(indexRecords);
          }
        }
      } catch (e) {
        console.error("Failed to parse model index:", e);
      }
    }
  } catch (err) {
    console.error("Step 1 (structure) error:", err);
  }

  // Step 2: Classify pages and extract model sections + parts catalog
  // Process in batches of 5
  const batchSize = 5;
  for (let i = 0; i < pageCount; i += batchSize) {
    const batch = Array.from(
      { length: Math.min(batchSize, pageCount - i) },
      (_, j) => i + j
    );

    const batchPromises = batch.map(async (pageIndex) => {
      try {
        const pageB64 = await getPageAsBase64(pageIndex);

        const classifyPrompt = `Analyze this single page from a SBOM (Service Bill of Materials) PDF document.

Determine:
1. page_type: "diagram" (exploded view/technical drawing), "parts_table" (table with columns like #, Article Number, Description, Qty), or "intro" (index/cover page)
2. model_key: If the page header contains a pattern like "MODELKEY | Page N", extract the MODELKEY
3. If this is a parts_table page, extract all parts in JSON format with fields: article_number, part_number, description, default_qty

Return ONLY a JSON object:
{
  "page_type": "diagram" | "parts_table" | "intro",
  "model_key": "extracted key or null",
  "parts": [{"article_number": "...", "part_number": "...", "description": "...", "default_qty": 1}]
}`;

        const response = await callAI([
          {
            role: "user",
            content: [
              { type: "text", text: classifyPrompt },
              {
                type: "image_url",
                image_url: { url: `data:application/pdf;base64,${pageB64}` },
              },
            ],
          },
        ]);

        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (!jsonMatch) return;

        const parsed = JSON.parse(jsonMatch[0]);

        // Update page type
        if (parsed.page_type && ["diagram", "parts_table", "intro"].includes(parsed.page_type)) {
          await admin
            .from("sbom_pages")
            .update({ page_type: parsed.page_type })
            .eq("document_id", documentId)
            .eq("page_index", pageIndex);
        }

        // Extract parts from parts_table pages
        if (parsed.page_type === "parts_table" && parsed.parts && Array.isArray(parsed.parts)) {
          const modelKey = parsed.model_key || "UNKNOWN";
          const partsRecords = parsed.parts
            .filter((p: any) => p.article_number)
            .map((p: any) => ({
              document_id: documentId,
              model_key: modelKey,
              article_number: String(p.article_number),
              part_number: p.part_number || null,
              description: p.description || null,
              default_qty: parseInt(p.default_qty) || 1,
              source_page_index: pageIndex,
            }));

          if (partsRecords.length > 0) {
            await admin.from("sbom_parts_catalog_items").insert(partsRecords);
          }
        }

        return { pageIndex, modelKey: parsed.model_key };
      } catch (err) {
        console.error(`Page ${pageIndex} extraction error:`, err);
        return null;
      }
    });

    const results = await Promise.all(batchPromises);

    // Build model sections from collected model keys
    const modelKeyPages: Record<string, number[]> = {};
    for (const r of results) {
      if (r?.modelKey) {
        if (!modelKeyPages[r.modelKey]) modelKeyPages[r.modelKey] = [];
        modelKeyPages[r.modelKey].push(r.pageIndex);
      }
    }

    for (const [modelKey, pageIndices] of Object.entries(modelKeyPages)) {
      const startPage = Math.min(...pageIndices);
      const endPage = Math.max(...pageIndices);

      // Check if section already exists (from a previous batch)
      const { data: existing } = await admin
        .from("sbom_model_sections")
        .select("id, start_page, end_page")
        .eq("document_id", documentId)
        .eq("model_key", modelKey)
        .maybeSingle();

      if (existing) {
        // Expand range
        await admin
          .from("sbom_model_sections")
          .update({
            start_page: Math.min(existing.start_page, startPage),
            end_page: Math.max(existing.end_page, endPage),
          })
          .eq("id", existing.id);
      } else {
        await admin.from("sbom_model_sections").insert({
          document_id: documentId,
          model_key: modelKey,
          start_page: startPage,
          end_page: endPage,
        });
      }
    }
  }

  console.log(`AI extraction completed for document ${documentId}`);
}
