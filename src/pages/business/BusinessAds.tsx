import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trash } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useBusiness, useCreateAd, useDeleteAd, useAdCities, useSetAdStatus, useVenueAdEvents, useVenueAds, type VenueAd } from '@/hooks/useBusiness';
import { useProfile } from '@/hooks/useProfile';
import { GENRES } from '@/components/onboarding/steps/StepGenres';
import { DRINKS } from '@/components/onboarding/steps/StepDrink';
import { AD_AGE_GROUPS, AD_MAX_CITIES, AD_MAX_TAGS, AD_REACH_OPTIONS, adAudienceSummary, promotesAlcohol, type AdReach } from '@/lib/feedAds';
import { VENUE_TYPES } from '@/lib/onboardingChoices';
import { BUSINESS_PLANS, adReachErrorMessage, canActivateAd, canUseAdReach } from '@/lib/businessPlans';

const STATUS_LABEL: Record<VenueAd['status'], string> = { draft: 'Entwurf', active: 'Aktiv', paused: 'Pausiert' };
const today = () => new Date().toISOString().slice(0, 10);
// Every audience value is one of the fixed choices guests pick when they sign up, so it can match their answers.
const DRINK_OPTIONS = DRINKS.map((d) => d.label).filter((label) => label !== 'Kommt drauf an');
const NO_EVENT = 'none';
const AGE_LABELS = AD_AGE_GROUPS.map((g) => g.label);
const MIXED = 'Gemischt';

function TagPicker({ label, options, selected, onChange, max = AD_MAX_TAGS, emptyOption }: { label: string; options: string[]; selected: string[]; onChange: (next: string[]) => void; max?: number; emptyOption?: string }) {
  const toggle = (option: string) => {
    if (selected.includes(option)) return onChange(selected.filter((s) => s !== option));
    if (selected.length >= max) return void toast.error(`Du kannst höchstens ${max} auswählen.`);
    onChange([...selected, option]);
  };
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium">{label}{max < options.length && <span className="font-normal text-muted-foreground"> ({selected.length} von {max})</span>}</legend>
      <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto pt-1.5">
        {options.map((option) => {
          const on = selected.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(option)}
              className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${on ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:border-primary/50'}`}
            >
              {option}
            </button>
          );
        })}
        {emptyOption && (
          <button
            type="button"
            aria-pressed={selected.length === 0}
            onClick={() => onChange([])}
            className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${selected.length === 0 ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:border-primary/50'}`}
          >
            {emptyOption}
          </button>
        )}
      </div>
    </fieldset>
  );
}

export default function BusinessAds() {
  const { venue, plan } = useBusiness();
  const navigate = useNavigate();
  const ads = useVenueAds(venue?.id);
  const createAd = useCreateAd();
  const setStatus = useSetAdStatus();
  const deleteAd = useDeleteAd();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const { data: profile } = useProfile();
  const events = useVenueAdEvents(venue?.id, profile?.id);
  const [reach, setReach] = useState<AdReach>('city');
  const [genres, setGenres] = useState<string[]>([]);
  const [drinks, setDrinks] = useState<string[]>([]);
  const cities = useAdCities();
  const [targetCities, setTargetCities] = useState<string[]>([]);
  const [ageLabels, setAgeLabels] = useState<string[]>([]);
  const [venueTypes, setVenueTypes] = useState<string[]>([]);
  const [eventId, setEventId] = useState(NO_EVENT);
  const [startsOn, setStartsOn] = useState(today());
  const [endsOn, setEndsOn] = useState('');

  const planInfo = BUSINESS_PLANS[plan];
  const list = ads.data ?? [];
  const activeCount = list.filter((a) => a.status === 'active').length;
  const limitText =
    planInfo.maxActiveAds === 0
      ? 'Mit Kostenlos kannst du Anzeigen vorbereiten. Schalten geht ab Prime.'
      : `Dein Plan ${planInfo.name} erlaubt ${planInfo.maxActiveAds} Anzeigen gleichzeitig.`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!venue) return;
    const cleanTitle = title.trim();
    if (cleanTitle.length < 3) return toast.error('Der Titel braucht mindestens 3 Zeichen.');
    if (endsOn && endsOn <= startsOn) return toast.error('Das Ende muss nach dem Start liegen.');
    if (reach === 'cities' && targetCities.length === 0) return toast.error('Wähl mindestens eine Stadt aus.');
    if (!canUseAdReach(plan, reach)) return toast.error(adReachErrorMessage(reach === 'germany' ? 'AD_REACH_LOCKED' : 'AD_REACH_REQUIRES_PRO')!);
    try {
      await createAd.mutateAsync({
        venue_id: venue.id,
        title: cleanTitle,
        body: body.trim() || null,
        starts_at: new Date(`${startsOn}T00:00:00`).toISOString(),
        ends_at: endsOn ? new Date(`${endsOn}T23:59:59`).toISOString() : null,
        reach,
        genres,
        drinks,
        event_id: eventId === NO_EVENT ? null : eventId,
        target_cities: reach === 'cities' ? targetCities : [],
        age_groups: AD_AGE_GROUPS.filter((g) => ageLabels.includes(g.label)).map((g) => g.id),
        venue_types: venueTypes,
      });
      setTitle(''); setBody(''); setEndsOn(''); setReach('city'); setGenres([]); setDrinks([]); setEventId(NO_EVENT);
      setTargetCities([]); setAgeLabels([]); setVenueTypes([]);
      toast.success('Anzeige als Entwurf gespeichert.');
    } catch (err) {
      toast.error(adReachErrorMessage(err) ?? 'Die Anzeige konnte nicht gespeichert werden.');
    }
  };

  const toggle = async (ad: VenueAd, on: boolean) => {
    if (on && !canActivateAd(plan, activeCount)) return toast.error(limitText);
    try {
      await setStatus.mutateAsync({ id: ad.id, status: on ? 'active' : 'paused' });
    } catch (err) {
      const limit = String((err as { message?: string })?.message ?? '').includes('AD_LIMIT_REACHED');
      toast.error(limit ? limitText : adReachErrorMessage(err) ?? 'Das hat nicht geklappt. Bitte versuch es erneut.');
    }
  };

  const remove = async (ad: VenueAd) => {
    try {
      await deleteAd.mutateAsync(ad.id);
    } catch {
      toast.error('Die Anzeige konnte nicht gelöscht werden.');
    }
  };

  return (
    <div>
      <h1 className="font-display text-3xl font-bold">Ads Manager</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {limitText}{' '}
        {planInfo.maxActiveAds > 0 && <span>{activeCount} von {planInfo.maxActiveAds} aktiv.</span>}
        {plan !== 'pro' && <Link to="/business/plans" className="ml-1 text-primary underline">Plan ändern</Link>}
      </p>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Aktive Anzeigen erscheinen im Feed der Feyrn-App – nur bei Gästen aus deiner Zielgruppe, und dort zuerst bei denen, die sich am meisten für deine Location interessieren.
      </p>
      {venue && venue.verification_status !== 'approved' && (
        <p role="status" className="mt-3 max-w-2xl rounded-xl border border-primary/30 bg-primary/10 p-3 text-sm">
          Deine Location ist noch nicht freigegeben. Du kannst Anzeigen schon vorbereiten – Gäste sehen sie, sobald die Freigabe da ist.
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,380px)_1fr]">
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-card/60 p-5">
          <h2 className="font-display text-lg font-bold">Neue Anzeige</h2>
          <div className="space-y-1.5">
            <Label htmlFor="ad-title">Titel</Label>
            <Input id="ad-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ad-body">Text</Label>
            <Textarea id="ad-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={200} rows={3} />
          </div>
          <div className="border-t border-border pt-4">
            <h3 className="font-display text-base font-bold">Zielgruppe</h3>
            <p className="mt-1 text-xs text-muted-foreground">Wer soll die Anzeige sehen? Was du leer lässt, schließt niemanden aus.</p>
          </div>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Ort</legend>
            <div className="grid gap-2 pt-1.5" role="radiogroup" aria-label="Ort">
              {AD_REACH_OPTIONS.map((option) => {
                const allowed = canUseAdReach(plan, option.id);
                const lockHint = option.id === 'germany' ? 'Deutschland-Boost folgt' : 'Ab Pro';
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={reach === option.id}
                    aria-disabled={!allowed}
                    data-testid={`ad-reach-${option.id}`}
                    onClick={() => {
                      if (allowed) return setReach(option.id);
                      if (option.id === 'cities') {
                        toast.message('Ausgewählte Städte gibt es ab Pro', {
                          description: 'Mit Pro erreichst du Gäste in bis zu 10 Städten.',
                          action: { label: 'Pläne ansehen', onClick: () => navigate('/business/plans') },
                        });
                      } else {
                        toast.message('Deutschland-Boost folgt', { description: 'Deutschlandweite Anzeigen kommen bald als eigenes Paket.' });
                      }
                    }}
                    className={`flex items-baseline justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-colors ${reach === option.id ? 'border-primary bg-primary/15' : 'border-border hover:border-primary/50'} ${allowed ? '' : 'opacity-60'}`}
                  >
                    <span className="flex items-center gap-2 text-sm font-medium">
                      {option.label}
                      {!allowed && (
                        <span className="whitespace-nowrap rounded-full border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary" data-testid={`ad-reach-${option.id}-lock`}>
                          {lockHint}
                        </span>
                      )}
                    </span>
                    <span className="text-right text-xs text-muted-foreground">{option.id === 'city' && venue?.city ? `Gäste aus ${venue.city}` : option.hint}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          {reach === 'cities' && (
            cities.error ? (
              <p className="text-xs text-muted-foreground">Die Städte konnten nicht geladen werden.</p>
            ) : (
              <TagPicker label="Städte" options={cities.data ?? []} selected={targetCities} onChange={setTargetCities} max={AD_MAX_CITIES} />
            )
          )}
          <TagPicker label="Alter" options={AGE_LABELS} selected={ageLabels} onChange={setAgeLabels} max={AGE_LABELS.length} />
          <TagPicker label="Musik" options={GENRES} selected={genres} onChange={setGenres} />
          <TagPicker label="Getränke" options={DRINK_OPTIONS} selected={drinks} onChange={setDrinks} />
          {promotesAlcohol(drinks) && (
            <p className="text-xs text-muted-foreground">Mit alkoholischen Getränken wird die Anzeige nur Gästen ab 18 gezeigt.</p>
          )}
          <TagPicker label="Feiert gerne in" options={VENUE_TYPES} selected={venueTypes} onChange={setVenueTypes} max={VENUE_TYPES.length} emptyOption={MIXED} />
          {(ageLabels.length > 0 || genres.length > 0 || drinks.length > 0 || venueTypes.length > 0) && (
            <p className="text-xs text-muted-foreground">
              Alter und Vorlieben kennen wir nur von Gästen, die Angeboten zugestimmt haben – nur sie sehen diese Anzeige. Bei Musik, Getränken und Feier-Ort reicht ein Treffer.
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="ad-event">Beworbenes Event (optional)</Label>
            <Select value={eventId} onValueChange={setEventId}>
              <SelectTrigger id="ad-event"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_EVENT}>Kein Event – die Location bewerben</SelectItem>
                {(events.data ?? []).map((event) => (
                  <SelectItem key={event.id} value={event.id}>
                    {event.name} · {new Date(event.starts_at).toLocaleDateString('de-DE')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ad-start">Start</Label>
              <Input id="ad-start" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ad-end">Ende (optional)</Label>
              <Input id="ad-end" type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={createAd.isPending}>Als Entwurf speichern</Button>
        </form>

        <section aria-label="Deine Anzeigen">
          <h2 className="font-display text-lg font-bold">Deine Anzeigen</h2>
          {ads.isLoading ? (
            <p className="mt-3 text-sm text-muted-foreground">Lädt …</p>
          ) : ads.error ? (
            <p className="mt-3 text-sm text-muted-foreground">Die Anzeigen konnten nicht geladen werden.</p>
          ) : list.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Noch keine Anzeigen. Leg links deine erste an.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {list.map((ad) => (
                <li key={ad.id} className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-card/60 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{ad.title}</p>
                    {ad.body && <p className="mt-1 text-sm text-muted-foreground">{ad.body}</p>}
                    <p className="mt-2 text-xs text-muted-foreground">
                      {STATUS_LABEL[ad.status]}
                      {ad.is_alcohol ? ' · ab 18' : ''} · ab {new Date(ad.starts_at).toLocaleDateString('de-DE')}
                      {ad.ends_at ? ` bis ${new Date(ad.ends_at).toLocaleDateString('de-DE')}` : ''}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">Zielgruppe: {adAudienceSummary(ad)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Switch
                      checked={ad.status === 'active'}
                      onCheckedChange={(on) => toggle(ad, on)}
                      disabled={setStatus.isPending}
                      aria-label={`${ad.title} aktiv schalten`}
                    />
                    <Button variant="ghost" size="icon" onClick={() => remove(ad)} aria-label={`${ad.title} löschen`}>
                      <Trash className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
