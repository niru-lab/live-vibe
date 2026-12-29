// German messages for Supabase OTP errors on the sign-in / sign-up screen (never show raw server text).
export type OtpMethod = 'email' | 'phone';
export type OtpMode = 'login' | 'register';

export function otpErrorMessage(raw: string | null | undefined, method: OtpMethod, mode: OtpMode): string {
  const msg = (raw ?? '').toLowerCase();
  // Signing in (shouldCreateUser: false) with an e-mail/number that has no account yet.
  if (mode === 'login' && /signups? not allowed|user not found|not found/.test(msg)) {
    return method === 'phone'
      ? 'Zu dieser Nummer gibt es noch kein Konto. Registriere dich zuerst – oder melde dich mit deiner E-Mail an, falls du dich damit registriert hast.'
      : 'Kein Konto mit dieser E-Mail gefunden. Registriere dich zuerst.';
  }
  if (method === 'phone' && /signups? not allowed|disabled|unsupported/.test(msg)) {
    return 'SMS-Anmeldung aktuell nicht verfügbar. Nutze stattdessen E-Mail.';
  }
  if (msg.includes('rate') || msg.includes('limit') || msg.includes('seconds')) return 'Zu viele Versuche. Warte kurz und probier es erneut.';
  if (method === 'phone' && (msg.includes('sms') || msg.includes('phone') || msg.includes('provider'))) {
    return 'SMS-Anmeldung aktuell nicht verfügbar. Nutze stattdessen E-Mail.';
  }
  if (msg.includes('invalid') && msg.includes('email')) return 'Bitte gib eine gültige E-Mail-Adresse ein.';
  return 'Das hat nicht geklappt. Bitte versuch es nochmal.';
}
