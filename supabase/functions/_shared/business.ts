import { createClient } from "npm:@supabase/supabase-js@2";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

export const json = (body: unknown, status: number, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });

/** Published site origins: test payments are never accepted from these. */
const LIVE_ORIGINS = new Set(["https://www.feyrn.de", "https://feyrn.de", "https://www-feyrn-de.lovable.app"]);
export const isLiveOrigin = (origin: string | null): boolean => !!origin && LIVE_ORIGINS.has(origin);

/** Return links may only point back to Feyrn's own pages. */
export const isAllowedReturnUrl = (value: string): boolean => {
  try {
    const u = new URL(value);
    if (u.protocol === "http:") return u.hostname === "localhost";
    if (u.protocol !== "https:") return false;
    return u.hostname === "feyrn.de" || u.hostname.endsWith(".feyrn.de") ||
      u.hostname.endsWith(".lovable.app") || u.hostname.endsWith(".lovableproject.com");
  } catch {
    return false;
  }
};

/** Signed-in caller plus a client that acts with the caller's own rights. */
export const callerFrom = async (req: Request) => {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;
  const userClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: { user }, error } = await userClient.auth.getUser(authHeader.replace("Bearer ", ""));
  if (error || !user) return null;
  return { user, userClient };
};

export const adminClient = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
