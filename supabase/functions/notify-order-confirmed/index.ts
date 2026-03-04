import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface ConfirmedItem {
  sku: string;
  name: string;
  originalQuantity: number;
  confirmedQuantity: number;
  unitPriceWithVat: number;
  discountPercent: number;
  totalWithVat: number;
  totalWithoutVat: number;
  adminNote: string | null;
  isNew: boolean;
}

interface ConfirmedOrderPayload {
  orderNumber: string;
  companyName: string;
  dealerEmail: string;
  paymentTerms: string;
  vatRate: number;
  invoiceUrl: string;
  items: ConfirmedItem[];
  totalWithVat: number;
  totalWithoutVat: number;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY not configured");

    const payload: ConfirmedOrderPayload = await req.json();

    const itemsRows = payload.items
      .filter((item) => item.confirmedQuantity > 0)
      .map((item) => {
        const qtyCell =
          item.isNew
            ? `<span style="color:#16a34a;font-weight:bold">${item.confirmedQuantity} (nové)</span>`
            : item.confirmedQuantity < item.originalQuantity
            ? `<span style="text-decoration:line-through;color:#999">${item.originalQuantity}</span> → <strong>${item.confirmedQuantity}</strong>`
            : `${item.confirmedQuantity}`;

        const noteCell = item.adminNote
          ? `<br/><span style="font-size:12px;color:#666;font-style:italic">${item.adminNote}</span>`
          : "";

        return `<tr>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;font-family:monospace;font-size:13px">${item.sku}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee">${item.name}${noteCell}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;text-align:center">${qtyCell}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;text-align:right">${item.discountPercent}%</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;text-align:right">${item.totalWithoutVat.toFixed(2)} €</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;text-align:right">${item.totalWithVat.toFixed(2)} €</td>
        </tr>`;
      })
      .join("");

    // Removed items
    const removedItems = payload.items.filter((item) => item.confirmedQuantity === 0 && !item.isNew);
    const removedHtml = removedItems.length > 0
      ? `<h3 style="color:#dc2626;margin-top:16px">Odobraté položky:</h3>
         <ul style="color:#999">${removedItems.map((i) => `<li><s>${i.name} (${i.sku}) — ${i.originalQuantity}×</s>${i.adminNote ? ` <em>(${i.adminNote})</em>` : ""}</li>`).join("")}</ul>`
      : "";

    const html = `
    <div style="font-family:Arial,sans-serif;max-width:700px;margin:0 auto;color:#333">
      <h2 style="color:#16a34a">Objednávka #${payload.orderNumber} bola potvrdená</h2>
      <p>Dobrý deň,</p>
      <p>Vaša objednávka <strong>#${payload.orderNumber}</strong> bola potvrdená. Nižšie nájdete prehľad potvrdených položiek.</p>
      
      <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px">
        <thead>
          <tr style="background:#f3f4f6">
            <th style="padding:8px 12px;text-align:left">SKU</th>
            <th style="padding:8px 12px;text-align:left">Názov</th>
            <th style="padding:8px 12px;text-align:center">Ks</th>
            <th style="padding:8px 12px;text-align:right">Zľava</th>
            <th style="padding:8px 12px;text-align:right">Bez DPH</th>
            <th style="padding:8px 12px;text-align:right">S DPH</th>
          </tr>
        </thead>
        <tbody>${itemsRows}</tbody>
      </table>

      ${removedHtml}

      <div style="text-align:right;font-size:15px;margin-top:12px">
        <p>Celkom bez DPH: <strong>${payload.totalWithoutVat.toFixed(2)} €</strong></p>
        <p>DPH (${payload.vatRate}%): <strong>${(payload.totalWithVat - payload.totalWithoutVat).toFixed(2)} €</strong></p>
        <p style="font-size:18px">Celkom s DPH: <strong>${payload.totalWithVat.toFixed(2)} €</strong></p>
      </div>

      <div style="margin-top:24px;padding:16px;background:#f0fdf4;border-radius:8px;text-align:center">
        <p style="margin:0 0 8px 0"><strong>Faktúra k objednávke:</strong></p>
        <a href="${payload.invoiceUrl}" style="display:inline-block;padding:10px 24px;background:#16a34a;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold">
          Stiahnuť faktúru (PDF)
        </a>
      </div>

      <p style="margin-top:24px;font-size:13px;color:#666">S pozdravom,<br/>EGO Power+ tím</p>
    </div>`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: "EGO Power+ Objednávky <objednavky@egopower.sk>",
        to: [payload.dealerEmail],
        subject: `Objednávka #${payload.orderNumber} potvrdená`,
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
    console.error("notify-order-confirmed error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
