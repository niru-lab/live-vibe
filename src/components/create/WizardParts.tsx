import { ArrowLeft, CaretDown, CaretRight } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';

/** Shared building blocks of the create wizards (post, event): header with progress, collapsible rows, thumb-zone CTA. */

export const WizardHeader = ({ title, step, total = 3, onBack }: { title: string; step: number; total?: number; onBack: () => void }) => (
  <header className="sticky top-0 z-40 border-b border-border/50 bg-background/80 px-4 pb-3 backdrop-blur-xl" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
    <div className="relative flex h-10 items-center justify-center">
      <Button variant="ghost" size="icon" className="absolute left-0" aria-label="Zurück" data-testid="wizard-back" onClick={onBack}><ArrowLeft weight="bold" className="h-5 w-5" /></Button>
      <h1 className="font-display text-lg font-bold" data-testid="wizard-title">{title}</h1>
    </div>
    <div className="mt-2 flex gap-1.5" aria-label={`Schritt ${step} von ${total}`}>
      {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
        <div key={n} className="h-1 flex-1 rounded-full bg-muted" style={n <= step ? { background: 'var(--color-accent-gradient)' } : undefined} />
      ))}
    </div>
  </header>
);

/** Collapsible list row ("Musik & Genres", "Person markieren", …) with an optional value badge. */
export const DetailRow = ({ icon, label, badge, open, onToggle, testId, children }: {
  icon: React.ReactNode; label: string; badge?: string | null; open: boolean; onToggle: () => void; testId: string; children: React.ReactNode;
}) => (
  <div className="rounded-2xl border border-border/60 bg-card">
    <button type="button" data-testid={testId} aria-expanded={open} onClick={onToggle} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
      <span className="text-primary">{icon}</span>
      <span className="flex-1 truncate text-sm font-medium text-foreground">{label}</span>
      {badge && <span className="max-w-[45%] truncate rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">{badge}</span>}
      {open ? <CaretDown weight="bold" className="h-4 w-4 text-muted-foreground" /> : <CaretRight weight="bold" className="h-4 w-4 text-muted-foreground" />}
    </button>
    {open && <div className="space-y-3 border-t border-border/50 px-4 pb-4 pt-3">{children}</div>}
  </div>
);

/** Full-width primary action in the thumb zone. */
export const PrimaryAction = ({ children, ...props }: React.ComponentProps<typeof Button>) => (
  <Button {...props} className="h-12 w-full rounded-2xl text-base font-semibold text-white shadow-lg disabled:opacity-50" style={{ background: 'var(--color-accent-gradient)' }}>
    {children}
  </Button>
);
