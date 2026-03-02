import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { DOMParser } from "https://deno.land/x/deno_dom@v0.1.38/deno-dom-wasm.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const VALID_CATEGORIES = ["stroje", "baterie_ridery_traktory", "prislusenstvo"];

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
        const sku = item.querySelector(skuSelector)?.textContent?.trim();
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

        let category = default_category;
        if (categorySelector) {
          const catText = item.querySelector(categorySelector)?.textContent?.trim()?.toLowerCase();
          if (catText && VALID_CATEGORIES.includes(catText)) {
            category = catText;
          }
        }

        const { data: existing } = await adminClient
          .from("products")
          .select("id")
          .eq("sku", sku)
          .maybeSingle();

        if (existing) {
          await adminClient
            .from("products")
            .update({ name, retail_price_with_vat: price, category })
            .eq("sku", sku);
          updated++;
        } else {
          await adminClient
            .from("products")
            .insert({ sku, name, retail_price_with_vat: price, category });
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
