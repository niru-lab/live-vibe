// venues.price_tier (set in the venue onboarding) → compact € sign for chips and sheets.
export const PRICE_TIER_SIGNS: Record<string, string> = {
  free: 'Gratis',
  student: '€',
  mid: '€€',
  premium: '€€€',
};

export const PRICE_TIER_LABELS: Record<string, string> = {
  free: 'Kostenloser Eintritt',
  student: 'Günstig',
  mid: 'Mittel',
  premium: 'Gehoben',
};

export const priceTierSign = (tier: string | null | undefined): string | null => (tier ? PRICE_TIER_SIGNS[tier] ?? null : null);
