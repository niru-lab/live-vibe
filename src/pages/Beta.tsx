import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle, AppleLogo, AndroidLogo, Spinner, MapPin, Ticket, UsersThree } from '@phosphor-icons/react';
import { supabase } from '@/integrations/supabase/client';
import { FeyrnLogo } from '@/components/brand/FeyrnLogo';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { BETA_RESULT_TEXT, betaSource, validateBetaForm, type BetaPlatform } from '@/lib/betaSignup';

/**
 * Public beta / waitlist page (feyrn.de/beta). No login. Writes only via the `join_beta` RPC (migration 0034);
 * the list itself is never readable from the client.
 */
const PERKS = [
  { icon: MapPin, title: 'Sieh, wo was geht', text: 'Live-Events, Hauspartys und wie voll es gerade ist.' },
  { icon: Ticket, title: 'Exklusive Deals', text: 'Drinks & Eintritt günstiger – direkt in der App aktivieren.' },
  { icon: UsersThree, title: 'Deine Crew', text: 'Sieh, wohin deine Leute gehen, und zieht zusammen los.' },
];

type Joiner = (args: {
  _first_name: string; _last_name: string; _email: string; _platform: string; _consent: boolean; _source: string | null;
}) => PromiseLike<{ data: unknown; error: unknown }>;

const joinBeta: Joiner = (args) =>
  (supabase.rpc as unknown as (fn: string, a: object) => PromiseLike<{ data: unknown; error: unknown }>)('join_beta', args);

export default function Beta() {
  const location = useLocation();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [platform, setPlatform] = useState<BetaPlatform | null>(null);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(''); // honeypot – humans never see or fill it
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<BetaPlatform | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    const errs = validateBetaForm({ firstName, lastName, email, platform, consent });
    setErrors(errs as Record<string, string>);
    if (Object.keys(errs).length > 0 || !platform) return;
    if (website) { setDone(platform); return; } // bot: pretend success, store nothing
    setSending(true);
    try {
      const { data, error } = await joinBeta({
        _first_name: firstName.trim(), _last_name: lastName.trim(), _email: email.trim(),
        _platform: platform, _consent: consent, _source: betaSource(location.search),
      });
      if (error) throw error;
      if (data === 'ok') setDone(platform);
      else setServerError(BETA_RESULT_TEXT[String(data)] ?? 'Das hat nicht geklappt. Bitte versuch es nochmal.');
    } catch {
      setServerError('Verbindung fehlgeschlagen. Bitte versuch es gleich nochmal.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="dark min-h-[100dvh] bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,hsl(var(--primary)/0.22),transparent_60%)]" />
      <main className="relative mx-auto flex min-h-[100dvh] max-w-md flex-col px-5 pb-10" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 28px)' }}>
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary/35 bg-primary/10 shadow-[0_0_24px_hsl(var(--primary)/0.24)]">
            <img src="/icon-192.png" alt="" className="h-7 w-7 rounded-md" />
          </div>
          <FeyrnLogo size="md" asLink={false} />
        </div>

        {done ? (
          <section className="my-auto py-12 text-center" data-testid="beta-done">
            <CheckCircle weight="fill" className="mx-auto h-16 w-16 text-primary" />
            <h1 className="mt-5 text-3xl font-bold">Du bist dabei! 🎉</h1>
            <p className="mt-3 text-muted-foreground">
              {done === 'ios'
                ? 'Wir schicken dir die Einladung zur Testversion per Mail. Installier dir schon mal die App „TestFlight“ aus dem App Store – darüber bekommst du Feyrn.'
                : 'Die Testversion gibt es zuerst fürs iPhone. Du stehst auf der Liste und erfährst als Erste:r, wenn Feyrn für Android kommt.'}
            </p>
            <p className="mt-6 text-sm text-muted-foreground">Erzähl deiner Crew davon – je mehr ihr seid, desto mehr geht.</p>
          </section>
        ) : (
          <>
            <section className="mt-10">
              <span className="inline-block rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">Beta · begrenzte Plätze</span>
              <h1 className="mt-4 text-[2rem] font-bold leading-tight">Teste Feyrn,<br />bevor es alle haben.</h1>
              <p className="mt-3 text-muted-foreground">Die Nightlife-App für deine Stadt. Melde dich an – wir schicken dir die Einladung zur Testversion.</p>
            </section>

            <ul className="mt-6 space-y-3">
              {PERKS.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-3 rounded-2xl border border-border/60 bg-card/40 p-3">
                  <Icon weight="duotone" className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
                  <div><p className="text-sm font-semibold">{title}</p><p className="text-sm text-muted-foreground">{text}</p></div>
                </li>
              ))}
            </ul>

            <form onSubmit={submit} noValidate className="mt-8 space-y-4" data-testid="beta-form">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="beta-first">Vorname</Label>
                  <Input id="beta-first" autoComplete="given-name" value={firstName} maxLength={60} onChange={(e) => setFirstName(e.target.value)} aria-invalid={!!errors.firstName} />
                  {errors.firstName && <p className="text-xs text-destructive">{errors.firstName}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="beta-last">Nachname</Label>
                  <Input id="beta-last" autoComplete="family-name" value={lastName} maxLength={60} onChange={(e) => setLastName(e.target.value)} aria-invalid={!!errors.lastName} />
                  {errors.lastName && <p className="text-xs text-destructive">{errors.lastName}</p>}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="beta-email">E-Mail</Label>
                <Input id="beta-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} />
                <p className="text-xs text-muted-foreground">Fürs iPhone: die E-Mail deiner Apple-ID, dann klappt die Einladung am einfachsten.</p>
                {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Dein Handy</Label>
                <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Dein Handy">
                  {([['ios', 'iPhone', AppleLogo], ['android', 'Android', AndroidLogo]] as const).map(([value, label, Icon]) => (
                    <button key={value} type="button" role="radio" aria-checked={platform === value} data-testid={`beta-platform-${value}`}
                      onClick={() => setPlatform(value)}
                      className={`flex h-12 items-center justify-center gap-2 rounded-xl border text-sm font-medium transition ${platform === value ? 'border-primary bg-primary/15 text-foreground ring-1 ring-primary' : 'border-border/70 bg-card/40 text-muted-foreground'}`}>
                      <Icon weight="fill" className="h-5 w-5" /> {label}
                    </button>
                  ))}
                </div>
                {errors.platform && <p className="text-xs text-destructive">{errors.platform}</p>}
              </div>

              {/* Honeypot: off-screen, not focusable, ignored by humans. */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
              </div>

              <div className="flex items-start gap-3">
                <Checkbox id="beta-consent" checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" data-testid="beta-consent" />
                <Label htmlFor="beta-consent" className="text-xs font-normal leading-relaxed text-muted-foreground">
                  Ich bin einverstanden, dass Feyrn meinen Namen, meine E-Mail und mein Handy-System speichert, um mich zur Testversion
                  einzuladen und über den Start zu informieren. Widerruf jederzeit per Mail an hello@feyrn.de.
                  Mehr in der <Link to="/datenschutz" className="underline">Datenschutzerklärung</Link>.
                </Label>
              </div>
              {errors.consent && <p className="text-xs text-destructive">{errors.consent}</p>}
              {serverError && <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{serverError}</p>}

              <button type="submit" disabled={sending} data-testid="beta-submit"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-primary to-pink-500 py-3.5 text-base font-semibold text-primary-foreground shadow-[0_0_30px_hsl(var(--primary)/0.35)] disabled:opacity-60">
                {sending ? <Spinner className="h-5 w-5 animate-spin" /> : 'Platz sichern'}
              </button>
            </form>
          </>
        )}

        <p className="mt-10 text-center text-xs text-muted-foreground">
          <Link className="underline" to="/impressum">Impressum</Link> · <Link className="underline" to="/datenschutz">Datenschutz</Link>
        </p>
      </main>
    </div>
  );
}
