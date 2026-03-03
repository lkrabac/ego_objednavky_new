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

interface OrderItem {
  sku: string;
  name: string;
  quantity: number;
  unitPriceWithVat: number;
  discountPercent: number;
  totalWithVat: number;
  totalWithoutVat: number;
}

interface OrderPayload {
  orderNumber: string;
  companyName: string;
  paymentTerms: string;
  vatRate: number;
  note: string | null;
  deliveryAddress: {
    label: string;
    street: string;
    city: string;
    zip: string;
    country: string;
    contact_person: string | null;
    phone: string | null;
  } | null;
  items: OrderItem[];
  totalWithVat: number;
  totalWithoutVat: number;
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

    const payload: OrderPayload = await req.json();

    const itemsRows = payload.items
      .map(
        (item) =>
          `<tr>
            <td style="padding:8px 12px;border-bottom:1px solid #eee;font-family:monospace;font-size:13px">${item.sku}</td>
            <td style="padding:8px 12px;border-bottom:1px solid #eee">${item.name}</td>
            <td style="padding:8px 12px;border-bottom:1px solid #eee;text-align:center">${item.quantity}</td>
            <td style="padding:8px 12px;border-bottom:1px solid #eee;text-align:right">${item.discountPercent}%</td>
            <td style="padding:8px 12px;border-bottom:1px solid #eee;text-align:right">${item.totalWithoutVat.toFixed(2)} €</td>
            <td style="padding:8px 12px;border-bottom:1px solid #eee;text-align:right">${item.totalWithVat.toFixed(2)} €</td>
          </tr>`
      )
      .join("");

    const addr = payload.deliveryAddress;
    const addressHtml = addr
      ? `<p><strong>Dodacia adresa:</strong> ${addr.label}<br/>
         ${addr.street}, ${addr.zip} ${addr.city}, ${addr.country}
         ${addr.contact_person ? `<br/>Kontakt: ${addr.contact_person}` : ""}
         ${addr.phone ? `<br/>Tel: ${addr.phone}` : ""}</p>`
      : "";

    const html = `
    <div style="font-family:Arial,sans-serif;max-width:700px;margin:0 auto;color:#333">
      <h2 style="color:#16a34a">Nová objednávka #${payload.orderNumber}</h2>
      <p><strong>Firma:</strong> ${payload.companyName}</p>
      <p><strong>Splatnosť:</strong> ${payload.paymentTerms}</p>
      ${payload.note ? `<p><strong>Poznámka:</strong> ${payload.note}</p>` : ""}
      ${addressHtml}
      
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

      <div style="text-align:right;font-size:15px;margin-top:12px">
        <p>Celkom bez DPH: <strong>${payload.totalWithoutVat.toFixed(2)} €</strong></p>
        <p>DPH (${payload.vatRate}%): <strong>${(payload.totalWithVat - payload.totalWithoutVat).toFixed(2)} €</strong></p>
        <p style="font-size:18px">Celkom s DPH: <strong>${payload.totalWithVat.toFixed(2)} €</strong></p>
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
        subject: `Nová objednávka #${payload.orderNumber} od ${payload.companyName}`,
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
    console.error("notify-new-order error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
