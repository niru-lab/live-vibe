import { useState, useEffect } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { Sparkle, Confetti, ArrowLeft } from '@phosphor-icons/react';
import { FeyrnLogo } from '@/components/brand/FeyrnLogo';
import { lovable } from '@/integrations/lovable/index';
import { EulaConsent } from '@/components/legal/EulaConsent';
import { appUrl, oauthRedirectUrl } from '@/lib/appUrl';
import { isNativeApp, startNativeSocialSignIn } from '@/lib/nativeSocialSignIn';
import { NATIVE_AUTH_EVENT } from '@/components/auth/NativeAuthBridge';
import { z } from 'zod';
import { resolvePostAuthRoute } from '@/lib/authRouting';
import { authReturnDestination } from '@/lib/authDestination';
import { goBack } from '@/lib/goBack';

const emailSchema = z.string().email('Bitte gib eine gültige E-Mail-Adresse ein');
const passwordSchema = z.string().min(6, 'Passwort muss mindestens 6 Zeichen haben');
const usernameSchema = z.string().min(3, 'Username muss mindestens 3 Zeichen haben').regex(/^[a-zA-Z0-9_]+$/, 'Nur Buchstaben, Zahlen und Unterstriche erlaubt');

export default function Auth() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; username?: string }>({});

  
  const { signIn, signUp, user } = useAuth();
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const navigate = useNavigate();
  // feyrn.de header buttons open this page on the right tab (/auth?tab=register).
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const role: 'guest' | 'venue_owner' | undefined = (location.state as { role?: 'guest' | 'venue_owner' } | null)?.role;
  const { toast } = useToast();

  useEffect(() => {
    if (!user) return;
    const redirect = new URLSearchParams(location.search).get('redirect');
    resolvePostAuthRoute(user)
      .then((route) => {
        navigate(authReturnDestination(route, redirect), { replace: true });
      })
      .catch(() => navigate('/role', { replace: true }));
  }, [user, navigate, location.search]);

  const validateForm = (isSignUp: boolean) => {
    const newErrors: { email?: string; password?: string; username?: string } = {};
    const emailResult = emailSchema.safeParse(email);
    if (!emailResult.success) newErrors.email = emailResult.error.errors[0].message;
    const passwordResult = passwordSchema.safeParse(password);
    if (!passwordResult.success) newErrors.password = passwordResult.error.errors[0].message;
    if (isSignUp && username) {
      const usernameResult = usernameSchema.safeParse(username);
      if (!usernameResult.success) newErrors.username = usernameResult.error.errors[0].message;
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleForgotPassword = async () => {
    const emailResult = emailSchema.safeParse(email);
    if (!emailResult.success) {
      setErrors({ email: 'Bitte gib zuerst deine E-Mail-Adresse ein' });
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: appUrl('/reset-password'),
    });
    setLoading(false);
    if (error) {
      toast({ variant: 'destructive', title: 'Fehler', description: error.message });
    } else {
      toast({ title: 'E-Mail unterwegs 📬', description: 'Check dein Postfach für den Link zum Zurücksetzen.' });
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm(false)) return;
    setLoading(true);
    const { error } = await signIn(email, password);
    setLoading(false);
    if (error) {
      toast({
        variant: 'destructive',
        title: 'Anmeldung fehlgeschlagen',
        description: error.message === 'Invalid login credentials' ? 'E-Mail oder Passwort ist falsch' : error.message,
      });
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm(true)) return;
    if (!acceptedTerms) {
      toast({ variant: 'destructive', title: 'Zustimmung erforderlich', description: 'Bitte akzeptiere AGB, Datenschutz und Community-Regeln.' });
      return;
    }
    setLoading(true);
    const { error } = await signUp(email, password, {
      username: username || undefined,
      display_name: username || undefined,
    });
    setLoading(false);
    if (error) {
      let errorMessage = error.message;
      if (error.message.includes('already registered')) errorMessage = 'Diese E-Mail-Adresse ist bereits registriert';
      toast({ variant: 'destructive', title: 'Registrierung fehlgeschlagen', description: errorMessage });
    } else {
      toast({ title: 'Fast geschafft! 📬', description: 'Bestätige deine E-Mail-Adresse.' });
      navigate('/verify', { state: { method: 'email', contact: email, mode: 'register' }, replace: true });
    }
  };

  // Native app: sign-in runs in the Safari sheet; NativeAuthBridge signals when it's over.
  useEffect(() => {
    const reset = () => setLoading(false);
    window.addEventListener(NATIVE_AUTH_EVENT, reset);
    return () => window.removeEventListener(NATIVE_AUTH_EVENT, reset);
  }, []);

  const handleSocial = async (provider: 'google' | 'apple') => {
    setLoading(true);
    if (isNativeApp()) {
      try {
        await startNativeSocialSignIn(provider);
      } catch {
        setLoading(false);
        toast({ variant: 'destructive', title: 'Anmeldung fehlgeschlagen', description: 'Bitte versuch es noch einmal.' });
      }
      return;
    }
    const { error } = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: oauthRedirectUrl('/auth/callback'),
    });
    if (error) {
      setLoading(false);
      toast({ variant: 'destructive', title: provider === 'apple' ? 'Apple-Anmeldung fehlgeschlagen' : 'Google-Anmeldung fehlgeschlagen', description: error.message });
    }
  };


  return (
    <div className="screen-safe relative flex min-h-screen flex-col items-center justify-center bg-background p-4">
      {!isNativeApp() && (
        <Button
          variant="outline"
          size="sm"
          data-testid="auth-back"
          aria-label="Zurück zur Startseite"
          // Back to where the visitor came from on feyrn.de; direct visits go to the start page.
          onClick={() => ((window.history.state?.idx ?? 0) > 0 ? goBack(navigate) : navigate('/'))}
          className="absolute left-4 top-4 z-20 gap-1.5 border-border/60 bg-background/40 text-xs text-foreground hover:bg-muted/40 sm:left-6 sm:top-6 sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4" /> Zurück
        </Button>
      )}
      {!isNativeApp() && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate('/business')}
          className="absolute right-4 top-4 z-20 border-primary/35 bg-primary/10 text-xs text-foreground hover:border-primary hover:bg-primary/20 sm:right-6 sm:top-6 sm:text-sm"
        >
          feyrn for Business
        </Button>
      )}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-80 w-80 rounded-full bg-primary/20 blur-[100px]" />
        <div className="absolute -bottom-40 -right-40 h-80 w-80 rounded-full bg-accent/20 blur-[100px]" />
      </div>

      <div className="relative z-10 mb-8 text-center">
        {new URLSearchParams(location.search).get('redirect')?.startsWith('/business') && (
          <Button variant="link" onClick={() => navigate('/auth', { replace: true })}>
            Zur Feyrn-App
          </Button>
        )}
        <div className="mb-4 flex items-center justify-center gap-2">
          <FeyrnLogo size="lg" asLink={false} />
        </div>
        <p className="mt-2 text-sm text-muted-foreground">Entdecke, was gerade abgeht</p>
      </div>

      <Card className="relative z-10 w-full max-w-md border-border/50 bg-card/80 backdrop-blur-xl">
        {role && (
          <span
            className="pointer-events-none absolute right-3 top-3 z-20 rounded-full border border-border/50 bg-background/60 px-2 py-0.5 text-[10px] font-medium text-muted-foreground backdrop-blur"
          >
            {role === 'venue_owner' ? 'Als Venue anmelden' : 'Als Gast anmelden'}
          </span>
        )}
        <Tabs defaultValue={searchParams.get('tab') === 'register' ? 'register' : 'login'} className="w-full">
          <CardHeader>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Anmelden</TabsTrigger>
              <TabsTrigger value="register">Registrieren</TabsTrigger>
            </TabsList>
          </CardHeader>
          <CardContent>
            <button
              type="button"
              onClick={() => handleSocial('google')}
              disabled={loading}
              className="mb-4 flex w-full items-center justify-center gap-3 rounded-xl border border-border/60 bg-background/60 px-4 py-3 text-sm font-semibold text-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 18 18">
                <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 01-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
                <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 009 18z" fill="#34A853"/>
                <path d="M3.964 10.71A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
                <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 00.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
              </svg>
              Mit Google fortfahren
            </button>
            <button
              type="button"
              onClick={() => handleSocial('apple')}
              disabled={loading}
              className="mb-4 flex w-full items-center justify-center gap-3 rounded-xl border border-border/60 bg-foreground px-4 py-3 text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <svg aria-hidden="true" width="16" height="18" viewBox="0 0 16 18" fill="currentColor">
                <path d="M13.1 9.5c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.7-1.3-.1-2.5.8-3.2.8-.6 0-1.6-.7-2.7-.7-1.4 0-2.6.8-3.4 2-1.4 2.5-.4 6.2 1 8.2.7 1 1.5 2.1 2.5 2 1-.04 1.4-.7 2.6-.7 1.2 0 1.6.7 2.6.7 1.1 0 1.8-1 2.5-2 .8-1.1 1.1-2.2 1.1-2.3 0 0-2.1-.8-2.1-3.1h.3zM11 3.3c.5-.7.9-1.6.8-2.5-.8 0-1.7.5-2.3 1.2-.5.6-.9 1.5-.8 2.4.9.1 1.7-.5 2.3-1.1z" />
              </svg>
              Mit Apple fortfahren
            </button>
            <div className="mb-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-border/60" />
              <span className="text-xs text-muted-foreground">oder</span>
              <div className="h-px flex-1 bg-border/60" />
            </div>
            <TabsContent value="login" className="mt-0">
              <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-email">E-Mail</Label>
                  <Input id="login-email" type="email" placeholder="deine@email.de" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="login-password">Passwort</Label>
                  <Input id="login-password" type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
                  {errors.password && <p className="text-sm text-destructive">{errors.password}</p>}
                </div>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={loading}
                  className="w-full text-right text-xs text-muted-foreground transition-colors hover:text-primary disabled:opacity-50"
                >
                  Passwort vergessen?
                </button>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? 'Wird angemeldet...' : 'Anmelden'}
                </Button>
              </form>
            </TabsContent>
            <TabsContent value="register" className="mt-0">
              <form onSubmit={handleSignUp} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="register-email">E-Mail</Label>
                  <Input id="register-email" type="email" placeholder="deine@email.de" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="register-username">Username</Label>
                  <Input id="register-username" type="text" placeholder="party_master" value={username} onChange={(e) => setUsername(e.target.value)} />
                  {errors.username && <p className="text-sm text-destructive">{errors.username}</p>}
                  <p className="text-xs text-muted-foreground">Wird auch als Anzeigename verwendet.</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="register-password">Passwort</Label>
                  <Input id="register-password" type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
                  {errors.password && <p className="text-sm text-destructive">{errors.password}</p>}
                </div>
                <EulaConsent checked={acceptedTerms} onChange={setAcceptedTerms} />
                <Button type="submit" className="w-full" disabled={loading || !acceptedTerms}>
                  {loading ? 'Wird erstellt...' : (
                    <span className="flex items-center gap-2">
                      <Confetti weight="thin" className="h-4 w-4" />
                      Account erstellen
                    </span>
                  )}
                </Button>
              </form>
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      <div className="relative z-10 mt-8 flex gap-6 text-center text-sm text-muted-foreground">
        <div className="flex items-center gap-2">
          <Sparkle weight="thin" className="h-4 w-4" />
          <span>Live Events</span>
        </div>
        <div className="flex items-center gap-2">
          <Confetti weight="thin" className="h-4 w-4" />
          <span>Echte Momente</span>
        </div>
      </div>
    </div>
  );
}
