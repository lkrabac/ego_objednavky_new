import { createClient } from "npm:@supabase/supabase-js@2";
import { PDFDocument } from "npm:pdf-lib@1.17.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const AI_GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";

// Chunked base64 encoding to avoid stack overflow on large arrays
function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 8192;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, i + CHUNK_SIZE);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function callAI(apiKey: string, messages: any[], tools?: any[], toolChoice?: any, model = "google/gemini-2.5-flash") {
  const body: any = { model, messages, temperature: 0 };
  if (tools) body.tools = tools;
  if (toolChoice) body.tool_choice = toolChoice;

  const resp = await fetch(AI_GATEWAY, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`AI gateway error ${resp.status}: ${errText}`);
  }

  const data = await resp.json();
  const msg = data.choices?.[0]?.message;
  if (msg?.tool_calls?.[0]) {
    const args = msg.tool_calls[0].function.arguments;
    return typeof args === "string" ? JSON.parse(args) : args;
  }
  return msg?.content || "";
}

async function extractSinglePageDataUrl(pdfDoc: PDFDocument, pageIndex: number): Promise<string> {
  const singlePageDoc = await PDFDocument.create();
  const [copiedPage] = await singlePageDoc.copyPages(pdfDoc, [pageIndex]);
  singlePageDoc.addPage(copiedPage);
  const singlePageBytes = await singlePageDoc.save();
  return `data:application/pdf;base64,${uint8ArrayToBase64(new Uint8Array(singlePageBytes))}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const lovableApiKey = Deno.env.get("LOVABLE_API_KEY");

    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: roleData } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleData) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { document_id } = await req.json();
    if (!document_id) {
      return new Response(JSON.stringify({ error: "Missing document_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: doc, error: docError } = await adminClient
      .from("sbom_documents")
      .select("*")
      .eq("id", document_id)
      .single();

    if (docError || !doc) {
      return new Response(JSON.stringify({ error: "Document not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    await adminClient
      .from("sbom_documents")
      .update({ status: "processing" })
      .eq("id", document_id);

    const { data: fileData, error: downloadError } = await adminClient.storage
      .from("sbom-documents")
      .download(doc.storage_path);

    if (downloadError || !fileData) {
      await adminClient
        .from("sbom_documents")
        .update({ status: "error" })
        .eq("id", document_id);
      return new Response(
        JSON.stringify({ error: "Failed to download PDF", details: downloadError?.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const pdfBytes = await fileData.arrayBuffer();
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const pageCount = pdfDoc.getPageCount();

    // Convert full PDF to base64 data URL for AI calls
    const pdfDataUrl = `data:application/pdf;base64,${uint8ArrayToBase64(new Uint8Array(pdfBytes))}`;
    console.log(`PDF loaded: ${pageCount} pages, base64 length: ${pdfDataUrl.length}`);

    // Clean up existing data for re-processing
    await adminClient.from("sbom_diagram_hotspots").delete().neq("source", "manual").in(
      "diagram_page_id",
      (await adminClient.from("sbom_diagram_pages").select("id").eq("document_id", document_id)).data?.map((p: any) => p.id) || []
    );
    await adminClient.from("sbom_diagram_pages").delete().eq("document_id", document_id);
    await adminClient.from("sbom_model_sections").delete().eq("document_id", document_id);
    await adminClient.from("sbom_model_index").delete().eq("document_id", document_id);
    await adminClient.from("sbom_parts_catalog_items").delete().eq("document_id", document_id);

    // Create diagram_page records for each page
    const diagramPages = [];
    for (let i = 0; i < pageCount; i++) {
      diagramPages.push({
        document_id,
        model_section_id: null,
        diagram_code: null,
        page_index: i,
        rendered_image_url: null,
        page_type: "diagram",
        page_label_text: null,
        model_key_from_header: null,
        needs_review: false,
      });
    }

    const { data: insertedPages, error: insertError } = await adminClient
      .from("sbom_diagram_pages")
      .insert(diagramPages)
      .select("id, page_index");

    if (insertError) {
      await adminClient
        .from("sbom_documents")
        .update({ status: "error" })
        .eq("id", document_id);
      return new Response(
        JSON.stringify({ error: "Failed to create diagram pages", details: insertError.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!lovableApiKey) {
      await adminClient
        .from("sbom_documents")
        .update({ status: "ready" })
        .eq("id", document_id);
      return new Response(
        JSON.stringify({ success: true, page_count: pageCount, document_id, ai_processing: false }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const pageMap = new Map(insertedPages?.map(p => [p.page_index, p.id]) || []);

    // --- Step 1: Analyze document structure with AI using base64 data URL ---
    try {
      console.log("Step 1: Analyzing document structure...");
      const structureResult = await callAI(
        lovableApiKey,
        [
          {
            role: "system",
            content: `You are analyzing an SBOM (Service Bill of Materials) PDF document. The PDF has ${pageCount} pages.

The PDF typically has:
1. An INDEX page at the beginning with a table of models (Model, Version, SN Start, SN End, Year)
2. Model sections with headers like "MODEL_KEY | Page N" (e.g., "LM1900E-SP_A | Page 18")
3. For each model: intro pages, diagram pages (exploded views), and parts-table pages
4. Parts-table pages have headers: "# Article Number Description Qty Replacement Technical Notes"

Analyze the provided PDF and extract the document structure.`,
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Analyze this SBOM PDF document and extract:
1. The model index (list of models with version, SN start, SN end, year)
2. Page classification (which pages are index, intro, diagram, parts_table)
3. Model key from each page header (pattern: MODEL_KEY | Page N)

Total pages: ${pageCount}

IMPORTANT: Look at ALL pages. For each page, identify the type and the model key from the header.`,
              },
              {
                type: "image_url",
                image_url: { url: pdfDataUrl },
              },
            ],
          },
        ],
        [
          {
            type: "function",
            function: {
              name: "extract_structure",
              description: "Extract the SBOM document structure",
              parameters: {
                type: "object",
                properties: {
                  model_index: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        model: { type: "string" },
                        version: { type: "string" },
                        sn_start: { type: "string" },
                        sn_end: { type: "string" },
                        year: { type: "string" },
                      },
                      required: ["model"],
                    },
                  },
                  pages: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        page_index: { type: "integer", description: "0-based page index" },
                        page_type: { type: "string", enum: ["index", "intro", "diagram", "parts_table"] },
                        model_key_from_header: { type: "string", description: "e.g. LM1700E_A" },
                        page_label_text: { type: "string", description: "Raw header text e.g. 'LM1900E_A | Page 16'" },
                      },
                      required: ["page_index", "page_type"],
                    },
                  },
                  model_sections: {
                    type: "array",
                    description: "Computed model sections with start/end page ranges",
                    items: {
                      type: "object",
                      properties: {
                        model_key: { type: "string" },
                        start_page: { type: "integer" },
                        end_page: { type: "integer" },
                      },
                      required: ["model_key", "start_page", "end_page"],
                    },
                  },
                },
                required: ["model_index", "pages", "model_sections"],
              },
            },
          },
        ],
        { type: "function", function: { name: "extract_structure" } },
        "google/gemini-2.5-flash"
      );

      console.log("Structure result:", JSON.stringify(structureResult).substring(0, 1000));

      // Insert model index
      if (structureResult.model_index?.length > 0) {
        const indexRows = structureResult.model_index.map((m: any) => ({
          document_id,
          model: m.model,
          version: m.version || null,
          sn_start: m.sn_start || null,
          sn_end: m.sn_end || null,
          year: m.year || null,
        }));
        const { error: idxErr } = await adminClient.from("sbom_model_index").insert(indexRows);
        console.log(`Inserted ${indexRows.length} model index rows`, idxErr ? `Error: ${idxErr.message}` : "OK");
      }

      // Update page metadata
      if (structureResult.pages?.length > 0) {
        for (const p of structureResult.pages) {
          const pageId = pageMap.get(p.page_index);
          if (pageId) {
            await adminClient
              .from("sbom_diagram_pages")
              .update({
                page_type: p.page_type || "diagram",
                model_key_from_header: p.model_key_from_header || null,
                page_label_text: p.page_label_text || null,
              })
              .eq("id", pageId);
          }
        }
        console.log(`Updated ${structureResult.pages.length} page metadata records`);
      }

      // Insert model sections
      if (structureResult.model_sections?.length > 0) {
        const sectionRows = structureResult.model_sections.map((s: any) => ({
          document_id,
          model_key: s.model_key,
          start_page: s.start_page,
          end_page: s.end_page,
        }));
        await adminClient.from("sbom_model_sections").insert(sectionRows);
        console.log(`Inserted ${sectionRows.length} model sections`);
      }
    } catch (aiErr) {
      console.error("AI structure extraction error:", aiErr);
    }

    // --- Step 2: Extract parts catalog from parts-table pages (per-page, batched) ---
    try {
      const { data: ptPages } = await adminClient
        .from("sbom_diagram_pages")
        .select("*")
        .eq("document_id", document_id)
        .eq("page_type", "parts_table")
        .order("page_index");

      if (ptPages && ptPages.length > 0) {
        console.log(`Step 2: Extracting parts from ${ptPages.length} parts-table pages (per-page)...`);

        const extractPartsFromPage = async (page: any) => {
          const pageDataUrl = await extractSinglePageDataUrl(pdfDoc, page.page_index);
          console.log(`Extracting parts from page ${page.page_index} (data URL length: ${pageDataUrl.length})`);

          const partsResult = await callAI(
            lovableApiKey,
            [
              {
                role: "system",
                content: `You are extracting parts catalog data from a single SBOM parts-table page.
Extract all rows from the parts table on this page.
Each row typically has: # (article number / diagram reference like 1, 2, 201-1), Article Number (actual part number like 3660814001), Description, Qty, Replacement, Technical Notes.
The model_key should be extracted from the page header (pattern: MODEL_KEY | Page N).`,
              },
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: `Extract ALL parts catalog rows from this single parts-table page.
For each part, extract: article_number (the # column / diagram reference number), part_number (the Article Number column), description, default_qty, replacement, technical_notes.
Also extract the model_key from the page header.`,
                  },
                  {
                    type: "image_url",
                    image_url: { url: pageDataUrl },
                  },
                ],
              },
            ],
            [
              {
                type: "function",
                function: {
                  name: "extract_parts",
                  description: "Extract parts catalog items from a parts table page",
                  parameters: {
                    type: "object",
                    properties: {
                      parts: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            model_key: { type: "string" },
                            article_number: { type: "string" },
                            part_number: { type: "string" },
                            description: { type: "string" },
                            default_qty: { type: "integer" },
                            replacement: { type: "string" },
                            technical_notes: { type: "string" },
                          },
                          required: ["model_key", "article_number"],
                        },
                      },
                    },
                    required: ["parts"],
                  },
                },
              },
            ],
            { type: "function", function: { name: "extract_parts" } },
            "google/gemini-2.5-flash"
          );

          if (partsResult.parts?.length > 0) {
            const partRows = partsResult.parts.map((p: any) => ({
              document_id,
              model_key: p.model_key,
              article_number: String(p.article_number).replace(/\s+/g, "").replace(/–/g, "-"),
              part_number: p.part_number || null,
              description: p.description || null,
              default_qty: p.default_qty || 1,
              replacement: p.replacement || null,
              technical_notes: p.technical_notes || null,
              source_page_index: page.page_index,
            }));

            await adminClient.from("sbom_parts_catalog_items").insert(partRows);
            console.log(`Page ${page.page_index}: inserted ${partRows.length} parts`);
            return partRows.length;
          }
          return 0;
        };

        // Process in batches of 5
        let totalParts = 0;
        for (let i = 0; i < ptPages.length; i += 5) {
          const batch = ptPages.slice(i, i + 5);
          const results = await Promise.allSettled(batch.map(p => extractPartsFromPage(p)));
          for (const r of results) {
            if (r.status === "fulfilled") totalParts += r.value;
            else console.error("Parts extraction batch item error:", r.reason);
          }
        }
        console.log(`Step 2 complete: ${totalParts} total parts extracted`);
      } else {
        console.log("Step 2: No parts-table pages found, skipping parts extraction");
      }
    } catch (partsErr) {
      console.error("AI parts extraction error:", partsErr);
    }

    // --- Step 3: Auto-detect hotspots on diagram pages (parallel batches of 5) ---
    try {
      const { data: diagramPages2 } = await adminClient
        .from("sbom_diagram_pages")
        .select("*")
        .eq("document_id", document_id)
        .eq("page_type", "diagram")
        .order("page_index");

      if (diagramPages2 && diagramPages2.length > 0) {
        console.log(`Step 3: Detecting hotspots on ${diagramPages2.length} diagram pages (batched)...`);

        const processHotspotPage = async (dp: any) => {
          try {
            const pageDataUrl = await extractSinglePageDataUrl(pdfDoc, dp.page_index);
            console.log(`Processing hotspots for page ${dp.page_index} (data URL length: ${pageDataUrl.length})`);

            const hsResult = await callAI(
              lovableApiKey,
              [
                {
                  role: "system",
                  content: `You are detecting article number labels in SBOM exploded-view diagrams.
Look for numeric labels/callouts in the diagram that reference parts (like 1, 2, 3, 12, 201-1, 202-33, 201-401).

CRITICAL COORDINATE INSTRUCTIONS:
- All coordinates MUST be relative to the ENTIRE PAGE including all margins, headers, footers, and whitespace.
- (0, 0) = absolute top-left corner of the full page.
- (1, 1) = absolute bottom-right corner of the full page.
- Do NOT use coordinates relative to the diagram content area only.
- The bounding box should TIGHTLY surround the number text with a small padding (~5% of the label size on each side).

Article numbers can be: single digits (1, 2, 12), dash-separated (201-1, 202-33, 201-401).
Do NOT include page numbers, SN numbers, model names, or other non-article-number text.`,
                },
                {
                  role: "user",
                  content: [
                    {
                      type: "text",
                      text: `Detect ALL article number labels/callouts on this SBOM diagram page.

Return bounding boxes as normalized coordinates (x, y, w, h) where:
- x = left edge position as fraction of TOTAL page width (0 to 1)
- y = top edge position as fraction of TOTAL page height (0 to 1)  
- w = box width as fraction of TOTAL page width
- h = box height as fraction of TOTAL page height
- The coordinate system covers the ENTIRE page from corner to corner, including margins and headers.

Make the bounding boxes slightly larger than the text to ensure the number is fully contained within the box.`,
                    },
                    {
                      type: "image_url",
                      image_url: { url: pageDataUrl },
                    },
                  ],
                },
              ],
              [
                {
                  type: "function",
                  function: {
                    name: "detect_hotspots",
                    description: "Detect article number hotspots in diagram",
                    parameters: {
                      type: "object",
                      properties: {
                        hotspots: {
                          type: "array",
                          items: {
                            type: "object",
                            properties: {
                              article_number: { type: "string" },
                              x_norm: { type: "number", description: "Left edge as fraction of total page width (0-1)" },
                              y_norm: { type: "number", description: "Top edge as fraction of total page height (0-1)" },
                              w_norm: { type: "number", description: "Width as fraction of total page width (0-1)" },
                              h_norm: { type: "number", description: "Height as fraction of total page height (0-1)" },
                              confidence: { type: "number", description: "0-1 confidence score" },
                            },
                            required: ["article_number", "x_norm", "y_norm", "w_norm", "h_norm"],
                          },
                        },
                      },
                      required: ["hotspots"],
                    },
                  },
                },
              ],
              { type: "function", function: { name: "detect_hotspots" } },
              "google/gemini-2.5-pro"
            );

            if (hsResult.hotspots?.length > 0) {
              const seen = new Map<string, any>();
              const PAD = 0.005; // Add small padding to each box
              for (const hs of hsResult.hotspots) {
                const articleNum = String(hs.article_number).replace(/\s+/g, "").replace(/–/g, "-");
                if (!/^\d+(-\d+)?$/.test(articleNum)) continue;

                const key = `${articleNum}_${Math.round(hs.x_norm * 10)}_${Math.round(hs.y_norm * 10)}`;
                if (!seen.has(key) || (hs.confidence || 0.8) > (seen.get(key).confidence || 0.8)) {
                  seen.set(key, {
                    diagram_page_id: dp.id,
                    article_number: articleNum,
                    x_norm: Math.max(0, Math.min(1, hs.x_norm - PAD)),
                    y_norm: Math.max(0, Math.min(1, hs.y_norm - PAD)),
                    w_norm: Math.max(0.015, Math.min(0.3, hs.w_norm + PAD * 2)),
                    h_norm: Math.max(0.015, Math.min(0.3, hs.h_norm + PAD * 2)),
                    source: "auto_vision",
                    confidence: hs.confidence ?? 0.8,
                  });
                }
              }

              const hotspotRows = Array.from(seen.values());
              if (hotspotRows.length > 0) {
                await adminClient.from("sbom_diagram_hotspots").insert(hotspotRows);
                console.log(`Page ${dp.page_index}: inserted ${hotspotRows.length} hotspots`);
              }

              const avgConf = hotspotRows.reduce((s, h) => s + (h.confidence || 0), 0) / hotspotRows.length;
              if (hotspotRows.length < 3 || avgConf < 0.6) {
                await adminClient
                  .from("sbom_diagram_pages")
                  .update({ needs_review: true })
                  .eq("id", dp.id);
              }
            } else {
              console.log(`Page ${dp.page_index}: no hotspots detected, marking for review`);
              await adminClient
                .from("sbom_diagram_pages")
                .update({ needs_review: true })
                .eq("id", dp.id);
            }
          } catch (hsErr) {
            console.error(`Hotspot detection error for page ${dp.page_index}:`, hsErr);
            await adminClient
              .from("sbom_diagram_pages")
              .update({ needs_review: true })
              .eq("id", dp.id);
          }
        };

        // Process in batches of 5
        for (let i = 0; i < diagramPages2.length; i += 5) {
          const batch = diagramPages2.slice(i, i + 5);
          console.log(`Hotspot batch ${Math.floor(i / 5) + 1}/${Math.ceil(diagramPages2.length / 5)}: pages ${batch.map(b => b.page_index).join(", ")}`);
          await Promise.allSettled(batch.map(dp => processHotspotPage(dp)));
        }
        console.log("Step 3 complete: all hotspot batches processed");
      }
    } catch (hotspotErr) {
      console.error("Hotspot detection batch error:", hotspotErr);
    }

    // Update status to ready
    await adminClient
      .from("sbom_documents")
      .update({ status: "ready" })
      .eq("id", document_id);

    return new Response(
      JSON.stringify({ success: true, page_count: pageCount, document_id, ai_processing: true }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("process-sbom-pdf error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error", details: String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
