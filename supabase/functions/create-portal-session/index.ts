import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { createStripeClient } from "../_shared/stripe.ts";
import { adminClient, callerFrom, isAllowedReturnUrl, json } from "../_shared/business.ts";

const Body = z.object({
  venueId: z.string().uuid(),
  returnUrl: z.string().url().refine(isAllowedReturnUrl, "Ungültige Rückkehr-Adresse"),
  environment: z.enum(["sandbox", "live"]),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, corsHeaders);

  try {
    const caller = await callerFrom(req);
    if (!caller) return json({ error: "Nicht angemeldet" }, 401, corsHeaders);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400, corsHeaders);
    const { venueId, returnUrl, environment } = parsed.data;

    const { data: isOwner, error: ownerError } = await caller.userClient.rpc("is_venue_owner", { _venue_id: venueId });
    if (ownerError) throw ownerError;
    if (!isOwner) return json({ error: "Nur der Inhaber der Location kann das Abo verwalten" }, 403, corsHeaders);

    const { data: sub } = await adminClient()
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("venue_id", venueId)
      .eq("environment", environment)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!sub?.stripe_customer_id) return json({ error: "Kein Abo gefunden" }, 404, corsHeaders);

    const portal = await createStripeClient(environment).billingPortal.sessions.create({
      customer: sub.stripe_customer_id,
      return_url: returnUrl,
    });
    return json({ url: portal.url }, 200, corsHeaders);
  } catch (e) {
    console.error("create-portal-session error:", e);
    return json({ error: e instanceof Error ? e.message : "Abo-Verwaltung nicht erreichbar" }, 500, corsHeaders);
  }
});
