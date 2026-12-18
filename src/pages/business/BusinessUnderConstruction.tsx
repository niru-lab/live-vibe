import { Link } from 'react-router-dom';
import { Wrench } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { FeyrnLogo } from '@/components/brand/FeyrnLogo';
import { BusinessAppLink } from '@/components/business/BusinessLayout';

/** Shown instead of every /business page on the published site until launch. */
export default function BusinessUnderConstruction() {
  return (
    <div className="dark flex min-h-[100dvh] flex-col bg-background text-foreground">
      <header className="border-b border-border/50" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-baseline gap-1.5">
          <FeyrnLogo size="md" asLink={false} />
          <span className="text-sm font-medium text-muted-foreground">for Business</span>
          </div>
          <BusinessAppLink />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
          <Wrench weight="thin" className="h-7 w-7" />
        </span>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.24em] text-primary">Under Construction</p>
        <h1 className="mt-3 font-display text-3xl font-bold leading-tight sm:text-5xl">Hier entsteht Feyrn for Business.</h1>
        <p className="mt-4 text-base text-muted-foreground">
          Wir bauen gerade den Bereich für Bars, Clubs und Veranstalter. Schau bald wieder vorbei.
        </p>
        <Button asChild variant="outline" className="mt-8">
          <Link to="/">Zurück zu Feyrn</Link>
        </Button>
      </main>
    </div>
  );
}
