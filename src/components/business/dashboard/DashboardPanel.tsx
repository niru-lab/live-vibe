import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChartBar, Info, LockSimple } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { planAtLeast, planName, type BusinessDashboardRange } from '@/lib/businessDashboard';
import type { BusinessPlan } from '@/lib/businessPlans';

export function DashboardPanel({
  title,
  help,
  children,
  action,
  className,
}: {
  title: string;
  help: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-2xl border border-border/70 bg-card/60 p-5 shadow-[0_18px_60px_hsl(var(--background)/0.22)]', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <details className="group mt-1 text-xs text-muted-foreground">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Info size={14} weight="thin" aria-hidden /> Was bedeutet das?
            </summary>
            <p className="mt-2 max-w-2xl leading-relaxed">{help}</p>
          </details>
        </div>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function EmptyState({ title = 'Noch keine Daten', description }: { title?: string; description: string }) {
  return (
    <div className="flex min-h-36 flex-col items-center justify-center rounded-xl border border-dashed border-border/80 px-5 py-8 text-center">
      <ChartBar size={26} weight="thin" className="text-muted-foreground" aria-hidden />
      <p className="mt-3 text-sm font-medium">{title}</p>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">{description}</p>
    </div>
  );
}

export function PlanGate({
  plan,
  required,
  children,
  className,
}: {
  plan: BusinessPlan;
  required: Exclude<BusinessPlan, 'free'>;
  children: ReactNode;
  className?: string;
}) {
  if (planAtLeast(plan, required)) return children;
  return (
    <div className={cn('relative overflow-hidden rounded-2xl', className)}>
      <div className="pointer-events-none select-none blur-sm" aria-hidden="true">{children}</div>
      <div className="absolute inset-0 flex items-center justify-center bg-background/45 p-6">
        <div className="rounded-2xl border border-border bg-popover/95 px-6 py-5 text-center shadow-2xl">
          <LockSimple size={24} weight="thin" className="mx-auto text-primary" aria-hidden />
          <p className="mt-3 text-sm font-semibold">Ab {planName(required)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Diese Auswertung ist in deinem aktuellen Plan nicht enthalten.</p>
          <Link to="/business/plans" className="mt-3 inline-flex rounded-md px-3 py-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Plan ansehen
          </Link>
        </div>
      </div>
    </div>
  );
}

export const rangeLockLabel = (range: BusinessDashboardRange): string =>
  range === '12m' ? 'Ab Pro' : range === '90d' ? 'Ab Prime' : '';
