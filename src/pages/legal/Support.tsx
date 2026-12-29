import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowLeft, EnvelopeSimple } from '@phosphor-icons/react';
import { goBack } from '@/lib/goBack';

/** Public support page (App Store "Support URL"). Reachable without login. */
const FAQ: { q: string; a: string }[] = [
  { q: 'Wie melde ich mich an?', a: 'Mit E-Mail und Passwort, mit Apple oder mit Google. Beim ersten Start beantwortest du ein paar kurze Fragen zu deinem Ausgeh-Geschmack.' },
  { q: 'Wo finde ich Deals?', a: 'Auf dem Profil einer Location im Reiter „Deals“ und als Live-Deals im Feed. Mit „Aktivieren“ landet der QR-Code in deinem Wallet; an der Bar wird er gescannt.' },
  { q: 'Was sind Social-Cloud-Punkte?', a: 'Punkte für Aktivität in Feyrn, z. B. für Beiträge und Bewertungen. Du siehst sie oben in deinem Profil unter deinem Namen.' },
  { q: 'Wofür braucht Feyrn meinen Standort?', a: 'Während du die App nutzt, um Events und Locations in deiner Nähe zu zeigen und beim Stempeln oder Einlösen von Deals zu prüfen, ob du vor Ort bist. Nur wenn du freiwillig „Immer“ erlaubst, erinnert dich dein iPhone an deinen Deal, wenn du vorbeikommst – Feyrn bekommt dabei keine Standortdaten. Ohne Standort funktioniert die App ebenfalls – nur Stempeln und Deals einlösen brauchen ihn vor Ort; du kannst ihn jederzeit unter Profil → Einstellungen → Privacy-Einstellungen → „Standort nutzen“ ändern.' },
  { q: 'Wie lösche ich mein Konto?', a: 'In der App unter Profil → Einstellungen → „Konto & Daten löschen“, oder per E-Mail an uns.' },
  { q: 'Wie melde ich unangemessene Inhalte?', a: 'Über „Melden“ an Beitrag, Profil, Kommentar, Nachricht oder Bewertung. Unser Team prüft jede Meldung.' },
];

export default function Support() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border/50 bg-background/80 px-4 py-3 backdrop-blur" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full" aria-label="Zurück"
          onClick={() => goBack(navigate, '/')}>
          <ArrowLeft weight="thin" size={20} />
        </Button>
      </header>
      <main className="mx-auto max-w-2xl space-y-6 px-5 py-8 text-sm leading-relaxed">
        <h1 className="text-2xl font-bold">Hilfe &amp; Support</h1>
        <p>Du hast eine Frage, ein Problem oder Feedback zu Feyrn? Schreib uns – wir antworten in der Regel innerhalb von 48 Stunden.</p>
        <a href="mailto:hello@feyrn.de?subject=Feyrn%20Support" className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground">
          <EnvelopeSimple size={18} /> hello@feyrn.de
        </a>
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Häufige Fragen</h2>
          {FAQ.map((f) => (
            <div key={f.q} className="rounded-xl border border-border/60 p-4">
              <p className="font-semibold">{f.q}</p>
              <p className="mt-1 text-muted-foreground">{f.a}</p>
            </div>
          ))}
        </section>
        <p className="text-muted-foreground">
          Weitere Infos: <Link className="underline" to="/impressum">Impressum</Link> · <Link className="underline" to="/datenschutz">Datenschutz</Link> · <Link className="underline" to="/agb">AGB</Link> · <Link className="underline" to="/konto-loeschen">Konto löschen</Link>
        </p>
      </main>
    </div>
  );
}
