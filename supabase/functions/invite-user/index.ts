import { createClient } from "npm:@supabase/supabase-js@2";

const appOrigin = Deno.env.get("APP_ORIGIN") ?? "http://localhost:5173";
const allowedOrigins = new Set([appOrigin, "http://localhost:5173"]);

function response(body: Record<string, unknown>, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : appOrigin,
      "Vary": "Origin",
    },
  });
}

Deno.serve(async (request) => {
  const origin = request.headers.get("Origin");
  if (origin && !allowedOrigins.has(origin)) {
    return response({ error: "Origin is not allowed." }, 403, null);
  }
  if (request.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Origin": origin ?? appOrigin,
        "Vary": "Origin",
      },
    });
  }
  if (request.method !== "POST") return response({ error: "Method not allowed." }, 405, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return response({ error: "The invite function is missing its Supabase configuration." }, 500, origin);
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return response({ error: "Sign in as a GTEC administrator to send an invitation." }, 401, origin);
  }
  const accessToken = authorization.slice("Bearer ".length);
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userResult, error: userError } = await callerClient.auth.getUser(accessToken);
  if (userError || !userResult.user) {
    return response({ error: "Your session is invalid. Sign in again." }, 401, origin);
  }

  const { data: callerProfile, error: profileError } = await adminClient
    .from("profiles")
    .select("organization_id, role")
    .eq("id", userResult.user.id)
    .maybeSingle();
  if (profileError) return response({ error: "Could not verify administrator access." }, 500, origin);
  if (!callerProfile || callerProfile.role !== "admin") {
    return response({ error: "Only GTEC administrators can invite staff." }, 403, origin);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return response({ error: "The invitation details are not valid JSON." }, 400, origin);
  }
  if (!body || typeof body !== "object") {
    return response({ error: "Provide an email address, name, and access role." }, 400, origin);
  }

  const payload = body as Record<string, unknown>;
  const fullName = typeof payload.fullName === "string" ? payload.fullName.trim() : "";
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const role = payload.role;
  if (
    fullName.length < 1 ||
    fullName.length > 120 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    (role !== "staff" && role !== "admin")
  ) {
    return response({ error: "Check the name, email address, and access role." }, 400, origin);
  }

  const { data: invitation, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
    email,
    {
      data: { full_name: fullName },
      redirectTo: `${appOrigin}/`,
    },
  );
  if (inviteError) return response({ error: inviteError.message }, 400, origin);
  if (!invitation.user) return response({ error: "Supabase did not return an invited user." }, 502, origin);

  const { error: updateError } = await adminClient
    .from("profiles")
    .update({
      organization_id: callerProfile.organization_id,
      full_name: fullName,
      role,
    })
    .eq("id", invitation.user.id);
  if (updateError) {
    return response({
      error: "The invitation email was sent, but the access role could not be saved. Ask an administrator to review this account.",
    }, 500, origin);
  }

  return response({ invited: true }, 200, origin);
});
