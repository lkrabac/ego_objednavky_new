import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { DOMParser } from "https://deno.land/x/deno_dom@v0.1.38/deno-dom-wasm.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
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

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await callerClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const callerId = claimsData.claims.sub;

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

    const items = doc.querySelectorAll(item_element);
    let inserted = 0;
    let updated = 0;
    let errors = 0;

    for (const item of items) {
      try {
        const sku = item.querySelector(sku_element)?.textContent?.trim();
        const name = item.querySelector(name_element)?.textContent?.trim();
        const priceStr = item.querySelector(price_element)?.textContent?.trim();

        if (!sku || !name || !priceStr) {
          errors++;
          continue;
        }

        const price = parseFloat(priceStr.replace(",", "."));
        if (isNaN(price)) {
          errors++;
          continue;
        }

        let category = default_category;
        if (category_element) {
          const catText = item.querySelector(category_element)?.textContent?.trim()?.toLowerCase();
          if (catText && VALID_CATEGORIES.includes(catText)) {
            category = catText;
          }
        }

        // Check if exists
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
      } catch {
        errors++;
      }
    }

    return new Response(
      JSON.stringify({ success: true, total: items.length, inserted, updated, errors }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
