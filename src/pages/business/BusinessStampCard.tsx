import { useState } from 'react';
import { toast } from 'sonner';
import { Minus, Pause, Play, Plus, Stamp, StopCircle, PencilSimple } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { StampCardFace } from '@/components/stamps/StampCard';
import { StampCardSettingsPanel } from '@/components/stamps/StampCardSettingsPanel';
import { useBusiness } from '@/hooks/useBusiness';
import { useOwnerStampCard, useSaveStampCard, useSetStampCardStatus, useStampCardStats } from '@/hooks/useStampCards';
import { OFFER_CATEGORY_EMOJI, OFFER_CATEGORY_LABELS, type OfferCategory } from '@/lib/offers';
import {
  REWARD_MAX, REWARD_SUGGESTIONS, STAMP_MAX, STAMP_MIN, STAMP_PRESETS, STAMP_SCAN_MESSAGES, clampStamps, type StampCard,
} from '@/lib/stampCards';
import { cn } from '@/lib/utils';

const CATEGORIES: OfferCategory[] = ['drinks', 'alcohol', 'food', 'entry', 'other'];
const DEFAULTS = { reward: '1 Drink gratis', stamps: 10, category: 'drinks' as OfferCategory };

const Chip = ({ on, onClick, children, testId }: { on: boolean; onClick: () => void; children: React.ReactNode; testId?: string }) => (
  <button type="button" aria-pressed={on} onClick={onClick} data-testid={testId}
    className={cn('rounded-full border px-3 py-1.5 text-sm transition-colors', on ? 'border-primary bg-primary/15 font-medium text-primary' : 'border-border text-muted-foreground hover:border-primary/50')}>
    {children}
  </button>
);

/** Create / edit form with live preview. Defaults are ready to publish: 3 clicks (open → adjust → publish). */
const StampCardEditor = ({ venueId, venueName, card, onDone }: { venueId: string; venueName: string; card: StampCard | null; onDone: () => void }) => {
  const save = useSaveStampCard();
  const [reward, setReward] = useState(card?.reward ?? DEFAULTS.reward);
  const [stamps, setStamps] = useState(card?.stamps_required ?? DEFAULTS.stamps);
  const [category, setCategory] = useState<OfferCategory>((card?.category as OfferCategory) ?? DEFAULTS.category);
  const valid = reward.trim().length >= 2 && reward.trim().length <= REWARD_MAX;

  const publish = () => {
    if (!valid) { toast.error('Bitte gib eine Belohnung an (2–60 Zeichen).'); return; }
    save.mutate({ venueId, reward, stampsRequired: clampStamps(stamps), category }, {
      onSuccess: () => { toast.success(card ? 'Stempelkarte gespeichert' : 'Stempelkarte ist live 🎉'); onDone(); },
      onError: () => toast.error('Konnte die Stempelkarte nicht speichern. Bitte nochmal versuchen.'),
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_minmax(280px,360px)]" data-testid="stamp-card-editor">
      <div className="space-y-5 rounded-2xl border border-border/70 bg-card/60 p-5">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Wie viele Stempel bis zur Belohnung?</legend>
          <div className="flex flex-wrap items-center gap-2">
            {STAMP_PRESETS.map((n) => <Chip key={n} on={stamps === n} onClick={() => setStamps(n)} testId={`stamp-preset-${n}`}>{n}</Chip>)}
            <div className="ml-1 flex items-center gap-1 rounded-full border border-border px-1">
              <Button type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label="Weniger" onClick={() => setStamps((s) => clampStamps(s - 1))} disabled={stamps <= STAMP_MIN}><Minus className="h-3.5 w-3.5" /></Button>
              <span className="w-6 text-center text-sm font-semibold tabular-nums" data-testid="stamp-count">{stamps}</span>
              <Button type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label="Mehr" onClick={() => setStamps((s) => clampStamps(s + 1))} disabled={stamps >= STAMP_MAX}><Plus className="h-3.5 w-3.5" /></Button>
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Belohnung</legend>
          <div className="flex flex-wrap gap-2">
            {REWARD_SUGGESTIONS.map((r) => <Chip key={r} on={reward === r} onClick={() => setReward(r)}>{r}</Chip>)}
          </div>
          <Input value={reward} onChange={(e) => setReward(e.target.value.slice(0, REWARD_MAX))} placeholder="z. B. 1 Drink gratis" aria-label="Belohnung" data-testid="stamp-reward-input" />
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Art der Belohnung</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <Chip key={c} on={category === c} onClick={() => setCategory(c)} testId={`stamp-category-${c}`}>
                {OFFER_CATEGORY_EMOJI[c]} {OFFER_CATEGORY_LABELS[c]}
              </Chip>
            ))}
          </div>
          {category === 'alcohol' && <p className="text-xs text-muted-foreground">Alkohol-Belohnungen sehen und sammeln nur Gäste ab 18 (Jugendschutz).</p>}
        </fieldset>

        <div className="flex flex-wrap gap-2 pt-1">
          <Button onClick={publish} disabled={!valid || save.isPending} className="h-11 flex-1 rounded-xl font-semibold text-white" style={{ background: 'var(--color-accent-gradient)' }} data-testid="stamp-card-publish">
            {card ? 'Speichern' : 'Veröffentlichen'}
          </Button>
          {card && <Button variant="outline" className="h-11" onClick={onDone}>Abbrechen</Button>}
        </div>
        {card && <p className="text-xs text-muted-foreground">Gesammelte Stempel deiner Gäste bleiben beim Ändern erhalten.</p>}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Vorschau in der App</p>
        <StampCardFace venueName={venueName} reward={reward.trim() || '…'} stampsRequired={clampStamps(stamps)} stamps={Math.min(3, clampStamps(stamps) - 1)} category={category}
          footer="1 Stempel pro Tag · nach dem Kauf den Theken-QR scannen" />
      </div>
    </div>
  );
};

const Stat = ({ label, value }: { label: string; value: number | string }) => (
  <div className="rounded-xl border border-border/70 bg-card/60 p-3">
    <p className="text-xs text-muted-foreground">{label}</p>
    <p className="mt-1 font-display text-2xl font-bold tabular-nums">{value}</p>
  </div>
);

/** Feyrn for Business → Stempelkarte (Basic: free for every venue). */
export default function BusinessStampCard() {
  const { venue, isLoading: bizLoading } = useBusiness();
  const venueId = venue?.id;
  const { data: card, isLoading } = useOwnerStampCard(venueId);
  const { data: stats } = useStampCardStats(venueId, !!card);
  const setStatus = useSetStampCardStatus();
  const [editing, setEditing] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  if (bizLoading || isLoading) return <Skeleton className="h-64 w-full rounded-2xl" />;
  if (!venue || !venueId) return <p className="text-sm text-muted-foreground">Keine Location gefunden.</p>;

  const changeStatus = (status: 'active' | 'paused' | 'archived') => {
    if (!card) return;
    setStatus.mutate({ venueId, cardId: card.id, status }, {
      onSuccess: () => toast.success(status === 'active' ? 'Stempelkarte ist wieder aktiv' : status === 'paused' ? 'Stempelkarte pausiert' : 'Stempelkarte beendet'),
      onError: () => toast.error('Das hat nicht geklappt. Bitte nochmal versuchen.'),
    });
  };

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-border/70 bg-gradient-to-br from-primary/10 via-card/60 to-neon-pink/5 p-5 sm:p-6">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-primary">Feyrn for Business · im Basic-Plan inklusive</p>
        <h1 className="mt-2 flex items-center gap-2 font-display text-3xl font-bold"><Stamp weight="fill" className="h-7 w-7 text-primary" />Stempelkarte</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Gäste holen die Karte in deinem Feyrn-Profil. Nach dem Kauf scannen sie deinen Theken-QR – 1 Stempel pro Tag, nur direkt bei dir vor Ort. Ist die Karte voll, zeigen sie die Belohnung und halten sie vor euch gedrückt. Dein Team muss nichts scannen.
        </p>
      </header>

      {!card && !editing ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-card/40 px-6 py-12 text-center" data-testid="stamp-card-empty">
          <Stamp weight="thin" className="h-12 w-12 text-primary" />
          <p className="mt-3 font-semibold">Noch keine Stempelkarte</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">Mach aus Gästen Stammgäste – in drei Klicks, ohne Drucken.</p>
          <Button className="mt-5 h-11 rounded-xl px-6 font-semibold text-white" style={{ background: 'var(--color-accent-gradient)' }} onClick={() => setEditing(true)} data-testid="stamp-card-create">
            Stempelkarte erstellen
          </Button>
        </div>
      ) : editing || !card ? (
        <StampCardEditor venueId={venueId} venueName={venue.name} card={card ?? null} onDone={() => setEditing(false)} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(280px,360px)_1fr]" data-testid="stamp-card-live">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', card.status === 'active' ? 'bg-green-500/15 text-green-600 dark:text-green-400' : 'bg-muted text-muted-foreground')} data-testid="stamp-card-status">
                {card.status === 'active' ? '● Live' : 'Pausiert'}
              </span>
            </div>
            <StampCardFace venueName={venue.name} reward={card.reward} stampsRequired={card.stamps_required} stamps={0} category={card.category}
              dimmed={card.status !== 'active'} footer={`Pro Besuch 1 Stempel – nach ${card.stamps_required} gibt’s ${card.reward}.`} />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(true)} data-testid="stamp-card-edit"><PencilSimple className="mr-1.5 h-4 w-4" />Bearbeiten</Button>
              {card.status === 'active'
                ? <Button variant="outline" size="sm" onClick={() => changeStatus('paused')} disabled={setStatus.isPending} data-testid="stamp-card-pause"><Pause className="mr-1.5 h-4 w-4" />Pausieren</Button>
                : <Button variant="outline" size="sm" onClick={() => changeStatus('active')} disabled={setStatus.isPending} data-testid="stamp-card-resume"><Play className="mr-1.5 h-4 w-4" />Fortsetzen</Button>}
              <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setConfirmEnd(true)} data-testid="stamp-card-end"><StopCircle className="mr-1.5 h-4 w-4" />Beenden</Button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Gäste mit Karte" value={stats?.members ?? 0} />
              <Stat label="Stempel (7 Tage)" value={stats?.stamps_7d ?? 0} />
              <Stat label="Belohnungen verdient" value={stats?.rewards_earned ?? 0} />
              <Stat label="Belohnungen eingelöst" value={stats?.rewards_redeemed ?? 0} />
            </div>
            <div className="rounded-2xl border border-border/70 bg-card/60 p-4">
              <p className="text-sm font-medium">Letzte Scans</p>
              <p className="text-xs text-muted-foreground">Wer wann gestempelt hat – so fällt auf, wenn etwas nicht stimmt.</p>
              {stats?.recent?.length ? (
                <ul className="mt-3 divide-y divide-border/60" data-testid="stamp-card-recent">
                  {stats.recent.map((r, i) => (
                    <li key={`${r.at}-${i}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="truncate">{STAMP_SCAN_MESSAGES[r.result]?.title ?? r.result}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{r.scanner} · {new Date(r.at).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-3 text-sm text-muted-foreground">Noch keine Scans.</p>}
            </div>
            <StampCardSettingsPanel venueId={venueId} venueName={venue.name} reward={card.reward} />
          </div>
        </div>
      )}

      <AlertDialog open={confirmEnd} onOpenChange={setConfirmEnd}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stempelkarte beenden?</AlertDialogTitle>
            <AlertDialogDescription>Gäste können keine Stempel mehr sammeln. Bereits verdiente Belohnungen bleiben gültig und können weiter eingelöst werden. Danach kannst du eine neue Karte erstellen.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={() => changeStatus('archived')} data-testid="stamp-card-end-confirm">Beenden</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
