import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { type StripeEnv, createStripeClient } from "../_shared/stripe.ts";
import { adminClient, callerFrom, isLiveOrigin, json } from "../_shared/business.ts";

const Body = z.object({
  venueId: z.string().uuid(),
  targetPlan: z.enum(["prime", "pro"]),
  environment: z.enum(["sandbox", "live"]),
});

const PRICE_LOOKUP = {
  prime: "business_prime_monthly",
  pro: "business_pro_monthly",
} as const;

type BusinessPlan = keyof typeof PRICE_LOOKUP;

const planFromPrice = (value: string | null | undefined): BusinessPlan | null => {
  if (value === PRICE_LOOKUP.prime) return "prime";
  if (value === PRICE_LOOKUP.pro) return "pro";
  return null;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, corsHeaders);

  try {
    const caller = await callerFrom(req);
    if (!caller) return json({ error: "Nicht angemeldet" }, 401, corsHeaders);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400, corsHeaders);
    const { venueId, targetPlan, environment } = parsed.data;

    if (environment === "sandbox" && isLiveOrigin(req.headers.get("Origin"))) {
      return json({ error: "Testzahlungen sind hier nicht möglich" }, 403, corsHeaders);
    }

    const { data: isOwner, error: ownerError } = await caller.userClient.rpc("is_venue_owner", { _venue_id: venueId });
    if (ownerError) throw ownerError;
    if (!isOwner) return json({ error: "Nur der Inhaber der Location kann den Plan wechseln" }, 403, corsHeaders);

    const { data: row, error: rowError } = await adminClient()
      .from("subscriptions")
      .select("stripe_subscription_id, price_id, status, current_period_end, cancel_at_period_end")
      .eq("venue_id", venueId)
      .eq("environment", environment)
      .in("status", ["active", "trialing", "past_due"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (rowError) throw rowError;
    if (!row) return json({ error: "Kein laufendes Abo gefunden" }, 404, corsHeaders);
    if (row.cancel_at_period_end) {
      return json({ error: "Ein gekündigtes Abo kann nicht gewechselt werden" }, 409, corsHeaders);
    }
    if (row.current_period_end && new Date(row.current_period_end) <= new Date()) {
      return json({ error: "Die aktuelle Abo-Periode ist bereits beendet" }, 409, corsHeaders);
    }

    const env: StripeEnv = environment;
    const stripe = createStripeClient(env);
    const [subscription, prices] = await Promise.all([
      stripe.subscriptions.retrieve(row.stripe_subscription_id),
      stripe.prices.list({ lookup_keys: [PRICE_LOOKUP[targetPlan]] }),
    ]);
    const item = subscription.items.data[0];
    const targetPrice = prices.data[0];
    if (!item || subscription.items.data.length !== 1 || !targetPrice) {
      return json({ error: "Das Abo kann mit diesem Aufbau nicht gewechselt werden" }, 409, corsHeaders);
    }

    const currentPlan = planFromPrice(
      item.price.lookup_key || item.price.metadata?.lovable_external_id || row.price_id,
    );
    if (!currentPlan) return json({ error: "Der aktuelle Plan ist unbekannt" }, 409, corsHeaders);
    if (currentPlan === targetPlan) return json({ error: "Dieser Plan ist bereits aktiv" }, 409, corsHeaders);

    const scheduleId = typeof subscription.schedule === "string"
      ? subscription.schedule
      : subscription.schedule?.id;

    // An upgrade replaces any scheduled downgrade and starts now. Stripe bills
    // the prorated difference immediately; an incomplete payment fails the change.
    if (currentPlan === "prime" && targetPlan === "pro") {
      if (scheduleId) await stripe.subscriptionSchedules.release(scheduleId);
      await stripe.subscriptions.update(subscription.id, {
        items: [{ id: item.id, price: targetPrice.id, quantity: 1 }],
        proration_behavior: "always_invoice",
        payment_behavior: "error_if_incomplete",
        metadata: { ...subscription.metadata, userId: caller.user.id, venueId },
      });
      return json({ outcome: "upgraded", targetPlan }, 200, corsHeaders);
    }

    // A downgrade keeps Pro until the paid period ends, then renews as Prime.
    // Recreate an existing schedule so repeated clicks cannot stack changes.
    if (scheduleId) await stripe.subscriptionSchedules.release(scheduleId);
    const schedule = await stripe.subscriptionSchedules.create({ from_subscription: subscription.id });
    const currentPhase = schedule.phases[0];
    if (!currentPhase || currentPhase.items.length !== 1 || !currentPhase.end_date) {
      return json({ error: "Die nächste Verlängerung konnte nicht bestimmt werden" }, 409, corsHeaders);
    }
    if (currentPhase.discounts?.length) {
      return json({ error: "Ein Abo mit Rabatt kann hier nicht gewechselt werden" }, 409, corsHeaders);
    }

    const currentPhasePrice = typeof currentPhase.items[0].price === "string"
      ? currentPhase.items[0].price
      : currentPhase.items[0].price.id;
    const metadata = { ...currentPhase.metadata, userId: caller.user.id, venueId };
    await stripe.subscriptionSchedules.update(schedule.id, {
      end_behavior: "release",
      proration_behavior: "none",
      phases: [
        {
          items: [{ price: currentPhasePrice, quantity: currentPhase.items[0].quantity ?? 1 }],
          start_date: currentPhase.start_date,
          end_date: currentPhase.end_date,
          metadata,
        },
        {
          items: [{ price: targetPrice.id, quantity: 1 }],
          duration: { interval: "month", interval_count: 1 },
          metadata,
          proration_behavior: "none",
        },
      ],
    });

    return json({
      outcome: "downgrade_scheduled",
      targetPlan,
      effectiveAt: new Date(currentPhase.end_date * 1000).toISOString(),
    }, 200, corsHeaders);
  } catch (e) {
    console.error("change-business-plan error:", e);
    return json({ error: e instanceof Error ? e.message : "Planwechsel fehlgeschlagen" }, 500, corsHeaders);
  }
});
