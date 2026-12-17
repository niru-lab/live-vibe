import { MaskHappy } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from './DashboardPanel';
import {
  PERSONA_MAX_AGE,
  PERSONA_MIN_AGE,
  normalizePersonaAges,
  personaAgeLabel,
  personaPercentLabel,
  type BusinessPersonaData,
  type PersonaAges,
  type PersonaDimension,
  type PersonaMode,
  type PersonaRow,
} from '@/lib/businessDashboard';

const TITLES: Record<PersonaDimension, string> = {
  genres: 'Musikrichtungen',
  age: 'Altersgruppen',
  drinks: 'Getränke',
  days: 'Ausgeh-Tage',
  budget: 'Budget pro Abend',
  venue_types: 'Location-Typen',
};

const SHORT: Record<PersonaDimension, string> = {
  genres: 'Musik',
  age: 'Alter',
  drinks: 'Getränk',
  days: 'Tag',
  budget: 'Budget',
  venue_types: 'Location',
};

const ORDER: Record<PersonaMode, PersonaDimension[]> = {
  age: ['genres', 'drinks', 'days', 'budget', 'venue_types'],
  genre: ['age', 'drinks', 'days', 'budget', 'venue_types'],
};

const LAST_SELECTABLE_AGE = 65;
const AGES = Array.from({ length: LAST_SELECTABLE_AGE - PERSONA_MIN_AGE + 1 }, (_, index) => PERSONA_MIN_AGE + index);

export function PersonaModeToggle({ mode, onMode }: { mode: PersonaMode; onMode: (mode: PersonaMode) => void }) {
  const button = (value: PersonaMode, label: string) => (
    <button
      type="button"
      aria-pressed={mode === value}
      onClick={() => onMode(value)}
      className={`rounded-md px-3 py-1 text-xs ${mode === value ? 'bg-primary/15 text-primary' : 'text-muted-foreground'}`}
    >
      {label}
    </button>
  );
  return (
    <div className="flex gap-1 rounded-lg border border-border/70 p-1" role="group" aria-label="Party Persona nach">
      {button('age', 'Nach Alter')}
      {button('genre', 'Nach Genre')}
    </div>
  );
}

function PersonaBars({ dimension, rows }: { dimension: PersonaDimension; rows?: PersonaRow[] }) {
  return (
    <section className="rounded-2xl border border-border/70 bg-card/60 p-5">
      <h3 className="font-display text-base font-semibold">{TITLES[dimension]}</h3>
      <div className="mt-4">
        {!rows || rows.length === 0 ? (
          <p className="text-xs leading-relaxed text-muted-foreground">Hier sind die Gruppen noch zu klein für eine anonyme Auswertung.</p>
        ) : (
          <div className="space-y-4">
            {rows.map((row) => (
              <div key={row.label}>
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="truncate">{row.label}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{personaPercentLabel(row.percent)}</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-gradient-to-r from-primary to-neon-pink" style={{ width: `${Math.max(row.percent, 2)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function PersonaPanel({
  mode,
  ages,
  genre,
  persona,
  isLoading,
  error,
  onAges,
  onGenre,
}: {
  mode: PersonaMode;
  ages: PersonaAges;
  genre: string;
  persona?: BusinessPersonaData;
  isLoading: boolean;
  error: Error | null;
  onAges: (ages: PersonaAges) => void;
  onGenre: (genre: string) => void;
}) {
  const genres = persona?.genres ?? [];
  const city = persona?.city;
  const openEnd = ages.max >= PERSONA_MAX_AGE;

  const controls = mode === 'age' ? (
    <div className="flex flex-wrap items-end gap-3">
      <div>
        <label htmlFor="persona-age-min" className="mb-1.5 block text-xs text-muted-foreground">Alter von</label>
        <Select value={String(Math.min(ages.min, LAST_SELECTABLE_AGE))} onValueChange={(value) => onAges(normalizePersonaAges(value, Math.max(Number(value), ages.max)))}>
          <SelectTrigger id="persona-age-min" className="w-28 bg-background/70"><SelectValue /></SelectTrigger>
          <SelectContent>{AGES.map((age) => <SelectItem key={age} value={String(age)}>{age}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div>
        <label htmlFor="persona-age-max" className="mb-1.5 block text-xs text-muted-foreground">bis</label>
        <Select value={openEnd ? String(PERSONA_MAX_AGE) : String(ages.max)} onValueChange={(value) => onAges(normalizePersonaAges(Math.min(ages.min, Number(value)), value))}>
          <SelectTrigger id="persona-age-max" className="w-36 bg-background/70"><SelectValue /></SelectTrigger>
          <SelectContent>
            {AGES.filter((age) => age >= ages.min).map((age) => <SelectItem key={age} value={String(age)}>{age}</SelectItem>)}
            <SelectItem value={String(PERSONA_MAX_AGE)}>und älter</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  ) : (
    <div>
      <label htmlFor="persona-genre" className="mb-1.5 block text-xs text-muted-foreground">Genre</label>
      {genres.length > 0 ? (
        <Select value={genres.includes(genre) ? genre : undefined} onValueChange={onGenre}>
          <SelectTrigger id="persona-genre" className="w-full max-w-xs bg-background/70"><SelectValue placeholder="Genre wählen" /></SelectTrigger>
          <SelectContent>{genres.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
        </Select>
      ) : (
        <p id="persona-genre" className="text-xs text-muted-foreground">
          {isLoading ? 'Genres werden geladen …' : `Noch kein Genre mit mindestens 10 Personen${city ? ` in ${city}` : ''}.`}
        </p>
      )}
    </div>
  );

  let body;
  if (isLoading) {
    body = <div className="rounded-2xl border border-border/70 bg-card/60 p-8 text-sm text-muted-foreground">Party Persona wird anonymisiert berechnet …</div>;
  } else if (error) {
    body = <div role="alert" className="rounded-2xl border border-destructive/40 bg-card/60 p-6 text-sm">Die Party Persona konnte nicht geladen werden.</div>;
  } else if (!persona?.available) {
    const needsGenre = mode === 'genre' && !persona?.genre;
    body = (
      <div>
        <EmptyState
          title={needsGenre ? 'Wähle ein Genre' : 'Noch zu wenige Personen'}
          description={
            needsGenre
              ? 'Zur Auswahl stehen nur Genres, die mindestens 10 Personen in deiner Stadt angegeben haben.'
              : 'Eine Party Persona erscheint erst ab 10 erwachsenen Personen mit Analyse-Einwilligung. So bleibt niemand erkennbar.'
          }
        />
        {persona?.suggested && (
          <div className="mt-4 text-center">
            <Button variant="outline" size="sm" onClick={() => onAges(persona.suggested!)}>
              Stattdessen {personaAgeLabel(persona.suggested)} ansehen
            </Button>
          </div>
        )}
      </div>
    );
  } else {
    const order = ORDER[persona.mode];
    const headline = persona.mode === 'age'
      ? personaAgeLabel({ min: persona.age_min ?? ages.min, max: persona.age_max ?? ages.max })
      : `${persona.genre}-Fans`;
    const highlights = order
      .map((dimension) => ({ dimension, top: persona.dimensions[dimension]?.find((row) => row.label !== 'Sonstige') }))
      .filter((item) => item.top);
    body = (
      <div className="space-y-4">
        <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5">
          <div className="flex items-start gap-3">
            <MaskHappy size={28} weight="thin" className="shrink-0 text-primary" aria-hidden />
            <div className="min-w-0">
              <h3 className="font-display text-xl font-bold">{headline}{persona.city ? ` in ${persona.city}` : ''}</h3>
              <p className="mt-1 text-xs text-muted-foreground">Grundlage: mindestens {persona.total_floor} Feyrn-Nutzer der Stadt · gerundete Anteile · keine Einzeldaten</p>
            </div>
          </div>
          {highlights.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Steckbrief">
              {highlights.map(({ dimension, top }) => (
                <li key={dimension} className="rounded-full border border-border/70 bg-background/60 px-3 py-1.5 text-xs">
                  <span className="text-muted-foreground">{SHORT[dimension]}: </span>
                  <span className="font-medium">{top!.label}</span>
                  <span className="text-muted-foreground"> · {personaPercentLabel(top!.percent)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {order.map((dimension) => <PersonaBars key={dimension} dimension={dimension} rows={persona.dimensions[dimension]} />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {controls}
      {body}
    </div>
  );
}
