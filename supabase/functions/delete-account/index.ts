import { createClient } from "@supabase/supabase-js";
import { corsHeaders } from "@supabase/supabase-js/cors";

const url = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!url || !serviceRoleKey)
  throw new Error("Missing Supabase server configuration");

const admin = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return new Response(null, {
      status: 405,
      headers: { ...corsHeaders, Allow: "POST, OPTIONS" },
    });
  }

  const token = request.headers
    .get("Authorization")
    ?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return new Response(null, { status: 401, headers: corsHeaders });

  const {
    data: { user },
    error: authError,
  } = await admin.auth.getUser(token);
  if (authError?.status && authError.status >= 500) {
    return new Response(null, { status: 503, headers: corsHeaders });
  }
  if (authError || !user) {
    return new Response(null, { status: 401, headers: corsHeaders });
  }

  // The database cascade also removes the user's synced diary state.
  const { error } = await admin.auth.admin.deleteUser(user.id, false);
  if (error && error.code !== "user_not_found") {
    console.error("Account deletion failed", error.code, error.status);
    return new Response(null, { status: 500, headers: corsHeaders });
  }

  return new Response(null, { status: 204, headers: corsHeaders });
});
