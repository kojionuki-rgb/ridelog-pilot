import { createClient } from "npm:@supabase/supabase-js@2.105.0";

const allowedOrigin = "https://ridelog-pilot.pages.dev";
const cors = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Cache-Control": "no-store",
};
const reply = (status, data) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
  if (req.headers.get("origin") !== allowedOrigin) return reply(403, { error: "origin_not_allowed" });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply(405, { error: "method_not_allowed" });
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ") || !auth.slice(7).trim()) return reply(401, { error: "authentication_required" });
  try {
    const payload = await req.json();
    if (!payload || payload.confirmation !== "削除" || typeof payload.email !== "string" ||
        Object.keys(payload).some((k) => !["confirmation", "email"].includes(k))) {
      return reply(400, { error: "confirmation_required" });
    }
    const url = Deno.env.get("SUPABASE_URL");
    const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !secret) return reply(503, { error: "service_unavailable" });
    const admin = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
    const token = auth.slice(7);
    const { data, error } = await admin.auth.getUser(token);
    const user = data?.user;
    if (error || !user || user.is_anonymous || !user.email) return reply(401, { error: "authentication_required" });
    if (payload.email.trim().toLowerCase() !== user.email.trim().toLowerCase()) {
      return reply(400, { error: "confirmation_required" });
    }
    // User identity is derived only from the validated token, never from submitted IDs.
    const signedOut = await admin.auth.admin.signOut(token, "global");
    if (signedOut.error) return reply(503, { error: "session_revocation_failed" });
    // ride_backups.user_id references auth.users(id) ON DELETE CASCADE.
    const result = await admin.auth.admin.deleteUser(user.id, false);
    if (result.error) return reply(503, { error: "account_deletion_failed" });
    return reply(200, { deleted: true });
  } catch {
    return reply(400, { error: "request_failed" });
  }
});
