import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import type Stripe from "https://esm.sh/stripe@22.0.2";
import { type StripeEnv, createStripeClient } from "../_shared/stripe.ts";
import { adminClient, callerFrom, isAllowedReturnUrl, isLiveOrigin, json } from "../_shared/business.ts";

const Body = z.object({
  priceId: z.enum(["business_prime_monthly", "business_pro_monthly"]),
  venueId: z.string().uuid(),
  returnUrl: z.string().url().refine(isAllowedReturnUrl, "Ungültige Rückkehr-Adresse"),
  environment: z.enum(["sandbox", "live"]),
});

// Look up an existing Customer by userId metadata (then by email), or create one.
async function resolveOrCreateCustomer(
  stripe: ReturnType<typeof createStripeClient>,
  options: { email?: string; userId?: string },
): Promise<string> {
  if (options.userId && !/^[a-zA-Z0-9_-]+$/.test(options.userId)) {
    throw new Error("Invalid userId");
  }
  if (options.userId) {
    const found = await stripe.customers.search({
      query: `metadata['userId']:'${options.userId}'`,
      limit: 1,
    });
    if (found.data.length) return found.data[0].id;
  }
  if (options.email) {
    const existing = await stripe.customers.list({ email: options.email, limit: 1 });
    if (existing.data.length) {
      const customer = existing.data[0];
      if (options.userId && customer.metadata?.userId !== options.userId) {
        await stripe.customers.update(customer.id, {
          metadata: { ...customer.metadata, userId: options.userId },
        });
      }
      return customer.id;
    }
  }
  const created = await stripe.customers.create({
    ...(options.email && { email: options.email }),
    ...(options.userId && { metadata: { userId: options.userId } }),
  });
  return created.id;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, corsHeaders);

  try {
    const caller = await callerFrom(req);
    if (!caller) return json({ error: "Nicht angemeldet" }, 401, corsHeaders);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400, corsHeaders);
    const { priceId, venueId, returnUrl, environment } = parsed.data;

    // Test payments must never unlock a plan on the published site.
    if (environment === "sandbox" && isLiveOrigin(req.headers.get("Origin"))) {
      return json({ error: "Testzahlungen sind hier nicht möglich" }, 403, corsHeaders);
    }

    // Only the owner of the venue may book a plan for it (checked with the caller's own rights).
    const { data: isOwner, error: ownerError } = await caller.userClient.rpc("is_venue_owner", { _venue_id: venueId });
    if (ownerError) throw ownerError;
    if (!isOwner) return json({ error: "Nur der Inhaber der Location kann einen Plan buchen" }, 403, corsHeaders);

    // One running plan per venue.
    const { data: plan, error: planError } = await adminClient().rpc("venue_business_plan", { _venue_id: venueId });
    if (planError) throw planError;
    if (plan !== "free") {
      return json({ error: "Für diese Location läuft bereits ein Plan" }, 409, corsHeaders);
    }

    const env: StripeEnv = environment;
    const stripe = createStripeClient(env);
    const prices = await stripe.prices.list({ lookup_keys: [priceId] });
    if (!prices.data.length) return json({ error: "Preis nicht gefunden" }, 404, corsHeaders);

    const userId = caller.user.id;
    const customerId = await resolveOrCreateCustomer(stripe, { email: caller.user.email ?? undefined, userId });

    const session = await stripe.checkout.sessions.create({
      line_items: [{ price: prices.data[0].id, quantity: 1 }],
      mode: "subscription",
      ui_mode: "embedded_page",
      return_url: returnUrl,
      customer: customerId,
      managed_payments: { enabled: true },
      metadata: { userId, venueId, managed_payments: "true" },
      subscription_data: { metadata: { userId, venueId } },
    } as Stripe.Checkout.SessionCreateParams);

    return json({ clientSecret: session.client_secret }, 200, corsHeaders);
  } catch (e) {
    console.error("create-checkout error:", e);
    return json({ error: e instanceof Error ? e.message : "Checkout fehlgeschlagen" }, 500, corsHeaders);
  }
});
