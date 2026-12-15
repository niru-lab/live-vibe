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
    features: ['Alles aus Kostenlos', 'Ads Manager', 'Bis zu 3 Anzeigen gleichzeitig'],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceEur: 159,
    priceId: 'business_pro_monthly',
    maxActiveAds: 10,
    features: ['Alles aus Prime', 'Bis zu 10 Anzeigen gleichzeitig'],
  },
};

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
