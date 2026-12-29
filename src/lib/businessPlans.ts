import type { AdReach } from '@/lib/feedAds';

export type BusinessPlan = 'free' | 'prime' | 'pro';

export interface BusinessPlanInfo {
  id: BusinessPlan;
  name: string;
  /** Price per month in euros. */
  priceEur: number;
  priceId: string | null;
  /** Ads that may run at the same time. Mirrored server-side in enforce_venue_ad_limit. */
  maxActiveAds: number;
  features: string[];
}

export const BUSINESS_PLANS: Record<BusinessPlan, BusinessPlanInfo> = {
  free: {
    id: 'free',
    name: 'Kostenlos',
    priceEur: 0,
    priceId: null,
    maxActiveAds: 0,
    features: ['Dashboard mit deinen Zahlen', 'Anzeigen als Entwurf vorbereiten'],
  },
  prime: {
    id: 'prime',
    name: 'Prime',
    priceEur: 99,
    priceId: 'business_prime_monthly',
    maxActiveAds: 3,
    features: ['Alles aus Kostenlos', 'Ads Manager', 'Bis zu 3 Anzeigen gleichzeitig', 'Reichweite: Deine Stadt'],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceEur: 159,
    priceId: 'business_pro_monthly',
    maxActiveAds: 10,
    features: ['Alles aus Prime', 'Bis zu 10 Anzeigen gleichzeitig', 'Reichweite: Bis zu 10 Städte'],
  },
};

/**
 * Where an ad may run, by plan. Mirrored server-side in enforce_venue_ad_limit (migration 0043):
 * 'city' for every plan, 'cities' (up to 10) only Pro, 'germany' locked for all until the Deutschland-Boost.
 * Legacy 'region' ads keep working.
 */
export function canUseAdReach(plan: BusinessPlan, reach: AdReach): boolean {
  if (reach === 'germany') return false;
  if (reach === 'cities') return plan === 'pro';
  return true;
}

/** Toast text for the server's reach errors, null for anything else. */
export function adReachErrorMessage(err: unknown): string | null {
  const m = String((err as { message?: string })?.message ?? err ?? '');
  if (m.includes('AD_REACH_REQUIRES_PRO')) return 'Ausgewählte Städte gibt es ab Pro. Wechsel deinen Plan oder wähl „Meine Stadt“.';
  if (m.includes('AD_REACH_LOCKED')) return 'Deutschlandweite Anzeigen kommen bald mit dem Deutschland-Boost.';
  return null;
}

export const PLAN_ORDER: BusinessPlan[] = ['free', 'prime', 'pro'];

export interface SubscriptionState {
  price_id: string;
  status: string;
  current_period_end: string | null;
}

export const planFromPriceId = (priceId: string | null | undefined): BusinessPlan =>
  PLAN_ORDER.find((p) => BUSINESS_PLANS[p].priceId && BUSINESS_PLANS[p].priceId === priceId) ?? 'free';

/** Running = paid and current, or cancelled but still inside the paid period. */
export const isSubscriptionRunning = (sub: SubscriptionState | null | undefined, now = new Date()): boolean => {
  if (!sub) return false;
  const end = sub.current_period_end ? new Date(sub.current_period_end) : null;
  if (['active', 'trialing', 'past_due'].includes(sub.status)) return !end || end > now;
  if (sub.status === 'canceled') return !!end && end > now;
  return false;
};

export const planFromSubscription = (sub: SubscriptionState | null | undefined, now = new Date()): BusinessPlan =>
  isSubscriptionRunning(sub, now) ? planFromPriceId(sub!.price_id) : 'free';

export type PlanChangeKind = 'upgrade' | 'downgrade' | 'same';

export const planChangeKind = (current: BusinessPlan, target: BusinessPlan): PlanChangeKind => {
  const distance = PLAN_ORDER.indexOf(target) - PLAN_ORDER.indexOf(current);
  return distance > 0 ? 'upgrade' : distance < 0 ? 'downgrade' : 'same';
};

export const canActivateAd = (plan: BusinessPlan, activeAds: number): boolean =>
  activeAds < BUSINESS_PLANS[plan].maxActiveAds;

export const formatPlanPrice = (plan: BusinessPlan): string =>
  BUSINESS_PLANS[plan].priceEur === 0 ? '0 €' : `${BUSINESS_PLANS[plan].priceEur} €`;
