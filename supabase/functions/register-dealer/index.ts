import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { user_id, company_name, ico, dic } = await req.json();

    if (!user_id || !company_name) {
      return new Response(
        JSON.stringify({ error: "user_id and company_name are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Assign dealer role
    const { error: roleErr } = await adminClient
      .from("user_roles")
      .insert({ user_id, role: "dealer" });

    if (roleErr) {
      console.error("Role insert error:", roleErr);
      return new Response(
        JSON.stringify({ error: roleErr.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get user email from auth
    const { data: authUser } = await adminClient.auth.admin.getUserById(user_id);
    const userEmail = authUser?.user?.email || null;

    // Update profile with company info (approved stays false by default)
    const { error: profileErr } = await adminClient
      .from("profiles")
      .update({
        company_name,
        ico: ico || null,
        dic: dic || null,
        approved: false,
        email: userEmail,
      })
      .eq("id", user_id);

    if (profileErr) {
      console.error("Profile update error:", profileErr);
      return new Response(
        JSON.stringify({ error: profileErr.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Unexpected error:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
