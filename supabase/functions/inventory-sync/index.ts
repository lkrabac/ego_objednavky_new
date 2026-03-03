import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-sync-secret",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Validate secret
  const syncSecret = req.headers.get("x-sync-secret");
  const expectedSecret = Deno.env.get("INVENTORY_SYNC_SECRET");

  if (!expectedSecret || syncSecret !== expectedSecret) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Parse body
  let body: { inventory?: Record<string, number> };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (!body.inventory || typeof body.inventory !== "object") {
    return new Response(
      JSON.stringify({ error: "Missing or invalid 'inventory' field" }),
      {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }

  // Create service role client
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const entries = Object.entries(body.inventory);
  const now = new Date().toISOString();

  // Upsert inventory_current
  const upsertRows = entries.map(([sku, quantity]) => ({
    sku,
    quantity,
    updated_at: now,
  }));

  const { error: upsertError } = await supabase
    .from("inventory_current")
    .upsert(upsertRows, { onConflict: "sku" });

  if (upsertError) {
    return new Response(
      JSON.stringify({ error: "Upsert failed", details: upsertError.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }

  // Insert inventory_history
  const historyRows = entries.map(([sku, quantity]) => ({
    sku,
    quantity,
    synced_at: now,
  }));

  const { error: historyError } = await supabase
    .from("inventory_history")
    .insert(historyRows);

  if (historyError) {
    return new Response(
      JSON.stringify({
        error: "History insert failed",
        details: historyError.message,
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }

  return new Response(
    JSON.stringify({ success: true, updated: entries.length }),
    {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    }
  );
});
