import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { DOMParser } from "https://deno.land/x/deno_dom@v0.1.38/deno-dom-wasm.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SKU_PREFIXES_BATERIE: string[] = ["ZT", "TR", "BA", "CH", "CHV", "CCH", "BH", "BHX", "CHX", "PGX", "HC"];

// Map feed CATEGORYTEXT values to our DB categories
const CATEGORY_TEXT_MAP: Record<string, string> = {
  "traktory a ridery": "baterie_ridery_traktory",
  "batérie": "baterie_ridery_traktory",
  "baterie": "baterie_ridery_traktory",
  "nabíjačky": "baterie_ridery_traktory",
  "nabijacky": "baterie_ridery_traktory",
  "batérie a nabíjačky": "baterie_ridery_traktory",
  "kosačky": "stroje",
  "kosacky": "stroje",
  "robotické kosačky": "stroje",
  "roboticke kosacky": "stroje",
  "plotostrihy": "stroje",
  "fukáre": "stroje",
  "fukare": "stroje",
  "krovinorezy": "stroje",
  "reťazové píly": "stroje",
  "retazove pily": "stroje",
  "teleskopický systém": "stroje",
  "teleskopicky system": "stroje",
  "multi-tool systém": "stroje",
  "multi-tool system": "stroje",
  "pohonná jednotka": "stroje",
  "pohonna jednotka": "stroje",
  "lifestyle": "stroje",
  "príslušenstvo": "prislusenstvo",
  "prislusenstvo": "prislusenstvo",
  "nadstavce": "stroje",
};

function norm(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function detectCategory(sku: string, name: string, categoryText?: string): string {
  // 1. Try CATEGORYTEXT from feed first
  if (categoryText) {
    const cats = categoryText.split(",").map(c => c.trim());
    for (const cat of cats) {
      const catNorm = norm(cat);
      if (catNorm === "všetky produkty" || catNorm === "vsetky produkty") continue;
      if (CATEGORY_TEXT_MAP[catNorm] !== undefined) {
        return CATEGORY_TEXT_MAP[catNorm];
      }
      // Partial match
      for (const [key, val] of Object.entries(CATEGORY_TEXT_MAP)) {
        if (catNorm.includes(key) || key.includes(catNorm)) {
          return val;
        }
      }
    }
  }

  // 2. Fallback: SKU prefix detection
  const skuUpper = sku.toUpperCase();
  const sorted = [...SKU_PREFIXES_BATERIE].sort((a, b) => b.length - a.length);
  for (const prefix of sorted) {
    if (skuUpper.startsWith(prefix)) return "baterie_ridery_traktory";
  }

  // 3. Default: stroje
  return "stroje";
}

// Map feed CATEGORYTEXT values to display categories
const DISPLAY_CATEGORY_TEXT_MAP: Record<string, string> = {
  "kosacky": "kosacky",
  "roboticke kosacky": "roboticke_kosacky",
  "traktory a ridery": "traktory_ridery",
  "multi-tool": "multi_tool",
  "multi-tool system": "multi_tool",
  "pohonna jednotka": "multi_tool",
  "krovinorezy": "vyzinace_krovinorezy",
  "retazove pily": "retazove_pily",
  "fukare": "fukare",
  "snehove frezy": "snehove_frezy",
  "plotostrihy": "plotostrihy",
  "teleskopicky system": "teleskopicky_system",
  "lifestyle": "lifestyle",
  "agro stroje": "agro_stroje",
  "cistenie povrchov": "cistenie_povrchov",
  "komunalny rad prox": "komunalny_rad_prox",
  "baterie": "baterie_nabijacky",
  "nabijacky": "baterie_nabijacky",
  "baterie a nabijacky": "baterie_nabijacky",
  "prislusenstvo": "prislusenstvo",
  "nadstavce": "prislusenstvo",
};

function detectDisplayCategory(sku: string, _name: string, categoryText?: string): string {
  if (categoryText) {
    const cats = categoryText.split(",").map(c => c.trim());
    for (const cat of cats) {
      const catNorm = norm(cat);
      if (catNorm === "vsetky produkty") continue;
      if (DISPLAY_CATEGORY_TEXT_MAP[catNorm] !== undefined) return DISPLAY_CATEGORY_TEXT_MAP[catNorm];
      for (const [key, val] of Object.entries(DISPLAY_CATEGORY_TEXT_MAP)) {
        if (catNorm.includes(key) || key.includes(catNorm)) return val;
      }
    }
  }
  const skuUpper = sku.toUpperCase();
  if (skuUpper.startsWith("ZT") || skuUpper.startsWith("TR")) return "traktory_ridery";
  if (["BA", "CH", "CHV", "CCH", "BH", "BHX", "CHX", "PGX", "HC"].some(p => skuUpper.startsWith(p))) return "baterie_nabijacky";
  return "kosacky";
}

function extractSku(item: any, skuSelector: string): string | null {
  // First try direct element
  const direct = item.querySelector(skuSelector)?.textContent?.trim();
  if (direct) return direct;

  // Try param-based SKU extraction (Shopify feeds)
  const params = item.querySelectorAll("param");
  for (const param of params) {
    const paramName = param.querySelector("param_name")?.textContent?.trim();
    if (paramName?.toUpperCase() === "SKU") {
      return param.querySelector("val")?.textContent?.trim() || null;
    }
  }
  return null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await callerClient.auth.getUser();
    if (userError || !user) {
      console.error("Auth error:", userError?.message);
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const callerId = user.id;

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: roleCheck } = await adminClient
      .from("user_roles")
      .select("id")
      .eq("user_id", callerId)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleCheck) {
      return new Response(JSON.stringify({ error: "Forbidden: admin only" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const {
      feed_url,
      item_element,
      sku_element,
      name_element,
      price_element,
      category_element,
      default_category,
    } = await req.json();

    if (!feed_url || !item_element || !sku_element || !name_element || !price_element || !default_category) {
      return new Response(JSON.stringify({ error: "Missing required fields" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch XML
    const xmlResponse = await fetch(feed_url);
    if (!xmlResponse.ok) {
      return new Response(JSON.stringify({ error: `Failed to fetch XML: ${xmlResponse.status}` }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const xmlText = await xmlResponse.text();
    const doc = new DOMParser().parseFromString(xmlText, "text/html");
    if (!doc) {
      return new Response(JSON.stringify({ error: "Failed to parse XML" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Convert selectors to lowercase since HTML parser lowercases all tag names
    const itemSelector = item_element.toLowerCase();
    const skuSelector = sku_element.toLowerCase();
    const nameSelector = name_element.toLowerCase();
    const priceSelector = price_element.toLowerCase();
    const categorySelector = category_element ? category_element.toLowerCase() : null;

    const items = doc.querySelectorAll(itemSelector);
    console.log(`Found ${items.length} items with selector "${itemSelector}"`);

    let inserted = 0;
    let updated = 0;
    let errors = 0;

    for (const item of items) {
      try {
        const sku = extractSku(item, skuSelector);
        const name = item.querySelector(nameSelector)?.textContent?.trim();
        const priceStr = item.querySelector(priceSelector)?.textContent?.trim();

        if (!sku || !name || !priceStr) {
          console.log(`Skipping item - missing data: sku=${sku}, name=${name}, price=${priceStr}`);
          errors++;
          continue;
        }

        const price = parseFloat(priceStr.replace(",", "."));
        if (isNaN(price)) {
          console.log(`Skipping item ${sku} - invalid price: ${priceStr}`);
          errors++;
          continue;
        }

        // Get CATEGORYTEXT if available
        const categoryText = categorySelector
          ? item.querySelector(categorySelector)?.textContent?.trim()
          : null;

        const category = detectCategory(sku, name, categoryText || undefined);
        const display_category = detectDisplayCategory(sku, name, categoryText || undefined);

        console.log(`Product ${sku}: categoryText="${categoryText}" -> ${category}, display=${display_category}`);

        const { data: existing } = await adminClient
          .from("products")
          .select("id")
          .eq("sku", sku)
          .maybeSingle();

        if (existing) {
          await adminClient
            .from("products")
            .update({ name, retail_price_with_vat: price, category, display_category })
            .eq("sku", sku);
          updated++;
        } else {
          await adminClient
            .from("products")
            .insert({ sku, name, retail_price_with_vat: price, category, display_category });
          inserted++;
        }
      } catch (e) {
        console.error("Error processing item:", e);
        errors++;
      }
    }

    console.log(`Import done: total=${items.length}, inserted=${inserted}, updated=${updated}, errors=${errors}`);

    return new Response(
      JSON.stringify({ success: true, total: items.length, inserted, updated, errors }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Import function error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
