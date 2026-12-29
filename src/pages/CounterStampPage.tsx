import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Stamp } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { FeyrnLogo } from '@/components/brand/FeyrnLogo';
import { CounterStampResult, toCounterOutcome, type CounterOutcome } from '@/components/stamps/CounterStamp';
import { useAuth } from '@/contexts/AuthContext';
import { useStampByCounter } from '@/hooks/useOnSite';
import { showWebComingSoon } from '@/lib/businessLaunch';
import { isNativeApp } from '@/lib/nativeSocialSignIn';
import { counterAppLink, parseCounterToken } from '@/lib/stampCards';

/** Browser on the published site (web app not open yet): send the guest into the app. */
const OpenInApp = ({ token }: { token: string }) => (
  <div className="dark flex min-h-[100dvh] flex-col bg-background text-foreground" data-testid="counter-open-in-app">
    <header className="border-b border-border/50 px-4 py-3" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
      <FeyrnLogo size="md" asLink={false} />
    </header>
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Stamp weight="fill" className="h-8 w-8" /></span>
      <h1 className="mt-5 text-2xl font-bold">Stempel sammeln</h1>
      <p className="mt-2 text-sm text-muted-foreground">Öffne Feyrn, um deinen Stempel zu bekommen. Deine Stempelkarte holst du vorher im Profil der Location.</p>
      <Button asChild className="mt-6 h-12 w-full rounded-2xl font-semibold"><a href={counterAppLink(token)} data-testid="counter-app-link">In der Feyrn-App öffnen</a></Button>
      <Link to="/beta" className="mt-4 text-sm text-muted-foreground underline-offset-2 hover:underline">Noch keine App? Zur Beta</Link>
    </main>
  </div>
);

/**
 * Target of the counter QR (https://www.feyrn.de/s/<token>), also opened in the app by the deep link.
 * Signed in: checks the position once and adds the day's stamp.
 */
export default function CounterStampPage() {
  const { token: raw } = useParams();
  const token = parseCounterToken(raw ?? '');
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const stamp = useStampByCounter();
  const [outcome, setOutcome] = useState<CounterOutcome | null>(null);
  const started = useRef(false);
  const webClosed = !isNativeApp() && showWebComingSoon('/feed');

  const run = () => {
    if (!token) return;
    setOutcome(null);
    stamp.mutateAsync(token).then(setOutcome).catch((e) => setOutcome(toCounterOutcome(e)));
  };

  useEffect(() => {
    if (webClosed || loading || !user || !token || started.current) return;
    started.current = true;
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webClosed, loading, user, token]);

  if (!token) return <Navigate to="/" replace />;
  if (webClosed) return <OpenInApp token={token} />;
  if (!loading && !user) return <Navigate to={`/auth?redirect=${encodeURIComponent(`/s/${token}`)}`} replace />;

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-background px-6 text-foreground" data-testid="counter-stamp-page"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {outcome ? (
        <CounterStampResult outcome={outcome} onAgain={run} onDone={() => navigate('/deals', { replace: true })}
          onOpenVenue={(id) => navigate(`/venues/${id}`, { replace: true })} />
      ) : (
        <div className="flex flex-col items-center text-center" data-testid="counter-stamp-working">
          <span className="flex h-16 w-16 animate-pulse items-center justify-center rounded-2xl bg-primary/10 text-primary"><Stamp weight="fill" className="h-8 w-8" /></span>
          <p className="mt-4 font-semibold">Stempel wird gesetzt…</p>
          <p className="mt-1 text-sm text-muted-foreground">Wir prüfen kurz, ob du vor Ort bist.</p>
        </div>
      )}
    </div>
  );
}
