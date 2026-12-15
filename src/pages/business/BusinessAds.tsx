import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Trash } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { useBusiness, useCreateAd, useDeleteAd, useSetAdStatus, useVenueAds, type VenueAd } from '@/hooks/useBusiness';
import { BUSINESS_PLANS, canActivateAd } from '@/lib/businessPlans';

const STATUS_LABEL: Record<VenueAd['status'], string> = { draft: 'Entwurf', active: 'Aktiv', paused: 'Pausiert' };
const today = () => new Date().toISOString().slice(0, 10);

export default function BusinessAds() {
  const { venue, plan } = useBusiness();
  const ads = useVenueAds(venue?.id);
  const createAd = useCreateAd();
  const setStatus = useSetAdStatus();
  const deleteAd = useDeleteAd();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [city, setCity] = useState('');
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
    try {
      await createAd.mutateAsync({
        venue_id: venue.id,
        title: cleanTitle,
        body: body.trim() || null,
        target_city: city.trim() || null,
        starts_at: new Date(`${startsOn}T00:00:00`).toISOString(),
        ends_at: endsOn ? new Date(`${endsOn}T23:59:59`).toISOString() : null,
      });
      setTitle(''); setBody(''); setCity(''); setEndsOn('');
      toast.success('Anzeige als Entwurf gespeichert.');
    } catch {
      toast.error('Die Anzeige konnte nicht gespeichert werden.');
    }
  };

  const toggle = async (ad: VenueAd, on: boolean) => {
    if (on && !canActivateAd(plan, activeCount)) return toast.error(limitText);
    try {
      await setStatus.mutateAsync({ id: ad.id, status: on ? 'active' : 'paused' });
    } catch (err) {
      const limit = String((err as { message?: string })?.message ?? '').includes('AD_LIMIT_REACHED');
      toast.error(limit ? limitText : 'Das hat nicht geklappt. Bitte versuch es erneut.');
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
          <div className="space-y-1.5">
            <Label htmlFor="ad-city">Stadt</Label>
            <Input id="ad-city" value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} placeholder="z. B. Stuttgart" />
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
                      {ad.target_city ? ` · ${ad.target_city}` : ''} · ab {new Date(ad.starts_at).toLocaleDateString('de-DE')}
                      {ad.ends_at ? ` bis ${new Date(ad.ends_at).toLocaleDateString('de-DE')}` : ''}
                    </p>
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
