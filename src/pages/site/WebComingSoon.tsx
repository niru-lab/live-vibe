import { Link } from 'react-router-dom';
import { Sparkle } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { FeyrnLogo } from '@/components/brand/FeyrnLogo';

/** Shown instead of the web app on the published site until launch. */
export default function WebComingSoon() {
  return (
    <div className="dark flex min-h-[100dvh] flex-col bg-background text-foreground">
      <header className="border-b border-border/50" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <FeyrnLogo size="md" asLink={false} />
          <Link to="/business" className="text-sm font-medium text-muted-foreground hover:text-foreground">
            Für Venues
          </Link>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
          <Sparkle weight="thin" className="h-7 w-7" />
        </span>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.24em] text-primary">Bald verfügbar</p>
        <h1 className="mt-3 font-display text-3xl font-bold leading-tight sm:text-5xl">Feyrn kommt bald.</h1>
        <p className="mt-4 text-base text-muted-foreground">
          Wir bauen gerade die App für dein Nachtleben. Sei als Erstes dabei und teste Feyrn schon jetzt in der Beta.
        </p>
        <Button asChild className="mt-8">
          <Link to="/beta">Zur Beta-Anmeldung</Link>
        </Button>
      </main>
      <footer className="flex justify-center gap-4 pb-6 text-xs text-muted-foreground" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
        <Link to="/impressum" className="hover:text-foreground">Impressum</Link>
        <Link to="/datenschutz" className="hover:text-foreground">Datenschutz</Link>
      </footer>
    </div>
  );
}
