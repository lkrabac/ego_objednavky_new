import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const users = [
      { email: "admin@ego.sk", password: "admin123", role: "admin", company: "EGO Power+ Distribútor", group: "K1" },
      { email: "dealer1@ego.sk", password: "dealer123", role: "dealer", company: "Záhradná Technika s.r.o.", group: "K1", ico: "12345678" },
      { email: "dealer2@ego.sk", password: "dealer123", role: "dealer", company: "GreenPro Tools a.s.", group: "K3", ico: "87654321" },
    ];

    const results = [];

    for (const u of users) {
      // Check if user exists
      const { data: existingUsers } = await supabase.auth.admin.listUsers();
      const existing = existingUsers?.users?.find((eu: any) => eu.email === u.email);
      
      let userId: string;
      
      if (existing) {
        userId = existing.id;
        results.push({ email: u.email, status: "already exists" });
      } else {
        const { data, error } = await supabase.auth.admin.createUser({
          email: u.email,
          password: u.password,
          email_confirm: true,
        });
        if (error) {
          results.push({ email: u.email, error: error.message });
          continue;
        }
        userId = data.user.id;
        results.push({ email: u.email, status: "created" });
      }

      // Upsert role
      await supabase.from("user_roles").upsert(
        { user_id: userId, role: u.role },
        { onConflict: "user_id,role" }
      );

      // Update profile
      await supabase.from("profiles").upsert(
        {
          id: userId,
          company_name: u.company,
          discount_group: u.group,
          ico: u.ico || null,
        },
        { onConflict: "id" }
      );
    }

    return new Response(JSON.stringify({ success: true, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
