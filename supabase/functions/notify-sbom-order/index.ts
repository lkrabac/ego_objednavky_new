import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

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

interface SbomOrderItem {
  article_number: string;
  part_number: string | null;
  description: string | null;
  quantity: number;
}

interface SbomOrderPayload {
  orderNumber: string;
  companyName: string;
  categoryName: string;
  documentTitle: string;
  modelKey: string;
  note: string | null;
  items: SbomOrderItem[];
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    if (!RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY not configured");
    }

    const payload: SbomOrderPayload = await req.json();

    const itemsRows = payload.items
      .map(
        (item) =>
          `<tr>
            <td style="padding:8px 12px;border-bottom:1px solid #eee;font-family:monospace;font-size:13px">${item.article_number}</td>
            <td style="padding:8px 12px;border-bottom:1px solid #eee">${item.part_number || "—"}</td>
            <td style="padding:8px 12px;border-bottom:1px solid #eee">${item.description || "—"}</td>
            <td style="padding:8px 12px;border-bottom:1px solid #eee;text-align:center">${item.quantity}</td>
          </tr>`
      )
      .join("");

    const totalQty = payload.items.reduce((sum, i) => sum + i.quantity, 0);

    const html = `
    <div style="font-family:Arial,sans-serif;max-width:700px;margin:0 auto;color:#333">
      <h2 style="color:#16a34a">Nová SBOM objednávka #${payload.orderNumber}</h2>
      ${payload.companyName ? `<p><strong>Firma:</strong> ${payload.companyName}</p>` : ""}
      ${payload.categoryName ? `<p><strong>Kategória:</strong> ${payload.categoryName}</p>` : ""}
      ${payload.documentTitle ? `<p><strong>Dokument:</strong> ${payload.documentTitle}</p>` : ""}
      <p><strong>Model:</strong> ${payload.modelKey}</p>
      ${payload.note ? `<p><strong>Poznámka:</strong> ${payload.note}</p>` : ""}

      <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px">
        <thead>
          <tr style="background:#f3f4f6">
            <th style="padding:8px 12px;text-align:left">Článok</th>
            <th style="padding:8px 12px;text-align:left">Part No.</th>
            <th style="padding:8px 12px;text-align:left">Popis</th>
            <th style="padding:8px 12px;text-align:center">Ks</th>
          </tr>
        </thead>
        <tbody>${itemsRows}</tbody>
      </table>

      <div style="text-align:right;font-size:15px;margin-top:12px">
        <p>Celkom dielov: <strong>${payload.items.length}</strong></p>
        <p>Celkom kusov: <strong>${totalQty}</strong></p>
      </div>
    </div>`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: "EGO Power+ Objednávky <objednavky@egopower.sk>",
        to: RECIPIENTS,
        subject: `Nová SBOM objednávka #${payload.orderNumber} — ${payload.modelKey}`,
        html,
      }),
    });

    const result = await res.json();

    if (!res.ok) {
      console.error("Resend error:", result);
      return new Response(JSON.stringify({ error: result }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true, id: result.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("notify-sbom-order error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
