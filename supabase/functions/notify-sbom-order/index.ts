import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const RECIPIENTS = [
  "lkrabac@vved.sk",
  "info@egopower.sk",
  "objednavky@egopower.sk",
  "j.jelenikova@egopower.sk",
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { orderNumber, companyName, modelKey, categoryName, items } = await req.json();

    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (!resendApiKey) {
      return new Response(JSON.stringify({ error: "RESEND_API_KEY not set" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const itemsHtml = items
      .map((i: any) => `<tr><td style="padding:4px 8px;border:1px solid #ddd">${i.article_number}</td><td style="padding:4px 8px;border:1px solid #ddd;text-align:center">${i.qty}</td></tr>`)
      .join("");

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:600px">
        <h2 style="color:#2E7D32">Nová SBOM objednávka ${orderNumber}</h2>
        <p><strong>Dealer:</strong> ${companyName}</p>
        <p><strong>Kategória:</strong> ${categoryName || "—"}</p>
        <p><strong>Model:</strong> ${modelKey || "—"}</p>
        <h3>Položky (${items.length})</h3>
        <table style="border-collapse:collapse;width:100%">
          <tr style="background:#f5f5f5">
            <th style="padding:4px 8px;border:1px solid #ddd;text-align:left">Číslo dielu</th>
            <th style="padding:4px 8px;border:1px solid #ddd;text-align:center">Qty</th>
          </tr>
          ${itemsHtml}
        </table>
      </div>
    `;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: "EGO Power+ Objednávky <objednavky@egopower.sk>",
        to: RECIPIENTS,
        subject: `Nová SBOM objednávka ${orderNumber} — ${companyName}`,
        html,
      }),
    });

    const resData = await res.json();

    return new Response(JSON.stringify({ success: true, data: resData }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("notify-sbom-order error:", err);
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
