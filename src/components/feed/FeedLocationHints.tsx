import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { MapPin, MapPinLine, NavigationArrow } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import StepCity from '@/components/onboarding/steps/StepCity';
import { supabase } from '@/integrations/supabase/client';
import { useProfile } from '@/hooks/useProfile';
import { useLocationConsent } from '@/hooks/useLocationConsent';
import { checkLocationPermission, openAppSettings } from '@/lib/geo';

const HintCard = ({ icon, title, text, children, testId }: { icon: React.ReactNode; title: string; text: string; children?: React.ReactNode; testId: string }) => (
  <div className="flex flex-col items-center rounded-3xl border border-border/60 bg-card/60 px-6 py-12 text-center" data-testid={testId}>
    <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">{icon}</div>
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <p className="mt-1.5 max-w-xs text-sm text-muted-foreground">{text}</p>
    {children && <div className="mt-5 flex w-full max-w-xs flex-col gap-2">{children}</div>}
  </div>
);

const PrimaryButton = (props: React.ComponentProps<typeof Button>) => (
  <Button {...props} className="h-11 w-full rounded-2xl font-semibold text-white" style={{ background: 'var(--color-accent-gradient)' }} />
);

/** Bottom sheet to pick the "Meine Stadt" cities (same choices as at sign-up). */
export const CityPickerSheet = ({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) => {
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (open) setSelected(profile?.cities ?? (profile?.city ? [profile.city] : [])); }, [open, profile?.cities, profile?.city]);

  const save = async () => {
    if (!profile) return;
    setSaving(true);
    const cities = selected.filter((c) => c.toLowerCase() !== 'andere');
    const { error } = await supabase.from('profiles').update({ cities: selected, city: cities[0] ?? null }).eq('id', profile.id);
    setSaving(false);
    if (error) { toast.error('Konnte nicht gespeichert werden. Bitte nochmal versuchen.'); return; }
    await qc.invalidateQueries({ queryKey: ['profile'] });
    toast.success('Deine Städte sind gespeichert');
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-3xl pb-[calc(env(safe-area-inset-bottom)+16px)]">
        <SheetHeader><SheetTitle>Deine Städte</SheetTitle></SheetHeader>
        <p className="mt-1 text-sm text-muted-foreground">Unter „Meine Stadt“ siehst du öffentliche Posts aus allen Städten, die du wählst.</p>
        <div className="mt-4" data-testid="city-picker"><StepCity selected={selected} onChange={setSelected} /></div>
        <PrimaryButton className="mt-6" onClick={save} disabled={saving || selected.filter((c) => c.toLowerCase() !== 'andere').length === 0} data-testid="city-picker-save">
          Speichern
        </PrimaryButton>
      </SheetContent>
    </Sheet>
  );
};

/** "Meine Stadt" without any chosen city. */
export const FeedNoCityHint = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <HintCard testId="feed-no-city" icon={<MapPin weight="fill" className="h-8 w-8" />} title="Wähle deine Städte"
        text="Sag uns, wo du feierst – dann siehst du hier öffentliche Posts aus diesen Städten.">
        <PrimaryButton onClick={() => setOpen(true)} data-testid="feed-pick-cities">Städte wählen</PrimaryButton>
      </HintCard>
      <CityPickerSheet open={open} onOpenChange={setOpen} />
    </>
  );
};

const PENDING_KEY = 'feyrn.onsite-location-pending';

/**
 * "Vor Ort" without location. One tap: switches "Standort nutzen" on (asks the iPhone if needed). If the iPhone
 * blocked location earlier, the app may not ask again — then the button opens Feyrn's iPhone settings and,
 * back in the app, location is switched on automatically.
 */
export const FeedLocationOffHint = ({ blocked }: { blocked?: boolean }) => {
  const { enable } = useLocationConsent();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const activate = async () => {
    setBusy(true);
    try {
      if ((await checkLocationPermission()) === 'denied') {
        try { sessionStorage.setItem(PENDING_KEY, '1'); } catch { /* private mode */ }
        if (!openAppSettings()) {
          toast.message('Standort ist blockiert', { description: 'Erlaube den Standort für Feyrn in den Einstellungen deines Browsers bzw. Geräts.', duration: 8000 });
        }
        return;
      }
      if (await enable('feed_onsite')) {
        await qc.invalidateQueries({ queryKey: ['current-city'] });
      }
    } finally {
      setBusy(false);
    }
  };

  // Back from the iPhone settings: if location is allowed now, switch it on without another tap.
  useEffect(() => {
    const onVisible = async () => {
      if (document.visibilityState !== 'visible') return;
      let pending = false;
      try { pending = sessionStorage.getItem(PENDING_KEY) === '1'; } catch { /* ignore */ }
      if (!pending || (await checkLocationPermission()) !== 'granted') return;
      try { sessionStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }
      if (await enable('feed_onsite_settings')) await qc.invalidateQueries({ queryKey: ['current-city'] });
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [enable, qc]);

  return (
    <HintCard testId="feed-location-off" icon={<NavigationArrow weight="fill" className="h-8 w-8" />}
      title="Standort aktivieren"
      text={blocked
        ? 'Feyrn findet gerade keinen Standort. Erlaube den Standort, um zu sehen, was Feyrn hier zu bieten hat.'
        : 'Aktiviere deinen Standort, um zu sehen, was Feyrn hier zu bieten hat.'}>
      <PrimaryButton onClick={activate} disabled={busy} data-testid="feed-enable-location">Standort aktivieren</PrimaryButton>
      <p className="text-xs text-muted-foreground">Nur während du die App nutzt – jederzeit in den Privacy-Einstellungen änderbar.</p>
    </HintCard>
  );
};

/** "Vor Ort" with location, but no Feyrn city nearby. */
export const FeedNoNearbyCityHint = () => (
  <HintCard testId="feed-no-nearby-city" icon={<MapPinLine weight="fill" className="h-8 w-8" />} title="Hier ist Feyrn noch nicht"
    text="In deiner Nähe gibt es noch keine Feyrn-Stadt. Schau unter „Meine Stadt“ oder „Alle“ vorbei." />
);
