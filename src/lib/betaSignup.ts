/** Public beta sign-up (feyrn.de/beta) — validation shared by the page and tests. Server re-checks everything in join_beta. */
export type BetaPlatform = 'ios' | 'android';
export type BetaForm = { firstName: string; lastName: string; email: string; platform: BetaPlatform | null; consent: boolean };

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

export function validateBetaForm(f: BetaForm): Partial<Record<keyof BetaForm, string>> {
  const e: Partial<Record<keyof BetaForm, string>> = {};
  if (!f.firstName.trim()) e.firstName = 'Bitte gib deinen Vornamen ein.';
  else if (f.firstName.trim().length > 60) e.firstName = 'Maximal 60 Zeichen.';
  if (!f.lastName.trim()) e.lastName = 'Bitte gib deinen Nachnamen ein.';
  else if (f.lastName.trim().length > 60) e.lastName = 'Maximal 60 Zeichen.';
  if (!EMAIL_RE.test(f.email.trim()) || f.email.trim().length > 254) e.email = 'Bitte gib eine gültige E-Mail-Adresse ein.';
  if (!f.platform) e.platform = 'Wähle dein Handy.';
  if (!f.consent) e.consent = 'Bitte stimme zu, damit wir dich einladen dürfen.';
  return e;
}

export const BETA_RESULT_TEXT: Record<string, string> = {
  consent_required: 'Bitte stimme der Datenschutzerklärung zu.',
  invalid_name: 'Bitte prüfe deinen Namen.',
  invalid_email: 'Bitte prüfe deine E-Mail-Adresse.',
  invalid_platform: 'Bitte wähle iPhone oder Android.',
};

/** ?ref=instagram / ?utm_source=… → short source tag, so you see which channel brings testers. */
export function betaSource(search: string): string | null {
  const p = new URLSearchParams(search);
  const v = (p.get('ref') || p.get('utm_source') || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 60);
  return v || null;
}
