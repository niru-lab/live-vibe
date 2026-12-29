import { useMyProfile } from '@/hooks/useProfile';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Eye, ChatCircle, MapPin, MagnifyingGlass, Users, Trash, Warning, CaretLeft } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { DELETE_CONFIRM_WORD, hasPasswordLogin, isDeleteSuccess, isDeleteWordConfirmed } from '@/lib/accountDeletion';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useLocationConsent } from '@/hooks/useLocationConsent';
import { AlwaysLocationRow } from './AlwaysLocationRow';

interface PrivacySettingsProps { open: boolean; onOpenChange: (open: boolean) => void; }

const DELETE_REASONS = [
  { value: 'not_useful', label: 'Ich nutze die App nicht mehr' },
  { value: 'too_much_time', label: 'Ich verbringe zu viel Zeit hier' },
  { value: 'privacy_concerns', label: 'Datenschutz-Bedenken' },
  { value: 'bad_experience', label: 'Negative Erfahrungen / Belästigung' },
  { value: 'missing_features', label: 'Fehlende Funktionen' },
  { value: 'switched_platform', label: 'Wechsel zu anderer Plattform' },
  { value: 'too_many_notifications', label: 'Zu viele Benachrichtigungen' },
  { value: 'content_quality', label: 'Inhaltsqualität nicht zufriedenstellend' },
  { value: 'other', label: 'Sonstiges' },
];

export const PrivacySettings = ({ open, onOpenChange }: PrivacySettingsProps) => {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [profileVisibility, setProfileVisibility] = useState('public');
  const [whoCanMessage, setWhoCanMessage] = useState('followers');
  const location = useLocationConsent();
  const [showInDiscover, setShowInDiscover] = useState(true);
  const [showOnlineStatus, setShowOnlineStatus] = useState(false);
  const { data: myProfile, update: updateMyProfile } = useMyProfile();
  const showEventsAttended = !!myProfile?.show_attendance;
  const setShowEventsAttended = (v: boolean) => updateMyProfile.mutate({ show_attendance: v });
  const [deleteStep, setDeleteStep] = useState<'closed' | 'reason' | 'confirm'>('closed');
  const [deleteReason, setDeleteReason] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  // null = still checking. Google/Apple accounts have no password → they confirm by typing LÖSCHEN.
  const [passwordAccount, setPasswordAccount] = useState<boolean | null>(null);
  useEffect(() => {
    if (deleteStep !== 'confirm') return;
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => { if (!cancelled) setPasswordAccount(hasPasswordLogin(data.user)); });
    return () => { cancelled = true; };
  }, [deleteStep]);
  const confirmReady = passwordAccount === null ? false : passwordAccount ? deletePassword.length > 0 : isDeleteWordConfirmed(deletePassword);
  const [deleting, setDeleting] = useState(false);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user?.email) throw new Error('no-user');

      // Re-authentication: password accounts re-enter their password; Google/Apple accounts typed the confirm word.
      if (hasPasswordLogin(user)) {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: user.email,
          password: deletePassword,
        });
        if (signInError) { toast.error('Falsches Passwort'); setDeleting(false); return; }
      }

      const { data, error } = await supabase.functions.invoke('delete-account', { body: { reason: deleteReason } });
      if (error || !isDeleteSuccess(data)) {
        toast.error('Löschen fehlgeschlagen. Bitte versuch es später erneut oder schreib an hello@feyrn.de.');
        setDeleting(false);
        return;
      }

      toast.success('Dein Konto und deine Daten wurden gelöscht.');
      // The user no longer exists on the server, so a server-side sign-out may fail — local sign-out must still happen.
      try { await signOut(); } catch { await supabase.auth.signOut({ scope: 'local' }).catch(() => {}); }
      setDeletePassword('');
      onOpenChange(false);
      setDeleteStep('closed');
      navigate('/auth', { replace: true });
    } catch {
      toast.error('Fehler beim Löschen des Kontos');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="w-full touch-pan-y sm:max-w-md overflow-y-auto p-0"
          onTouchStart={(e) => {
            swipeStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }}
          onTouchEnd={(e) => {
            if (!swipeStart.current) return;
            const deltaX = e.changedTouches[0].clientX - swipeStart.current.x;
            const deltaY = e.changedTouches[0].clientY - swipeStart.current.y;
            if (deltaX > 56 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25) onOpenChange(false);
            swipeStart.current = null;
          }}
        >
          <SheetHeader className="sticky top-0 z-10 bg-background/95 backdrop-blur-md border-b border-border/60 px-4 py-3">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-full -ml-1"
                onClick={() => onOpenChange(false)}
                aria-label="Zurück"
              >
                <CaretLeft weight="bold" className="h-5 w-5" />
              </Button>
              <SheetTitle className="text-left flex-1">Privacy</SheetTitle>
            </div>
          </SheetHeader>
          <div className="mt-2 space-y-6 px-4 pb-8">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><Eye weight="thin" className="h-4 w-4" />Profil-Sichtbarkeit</div>
              <Select value={profileVisibility} onValueChange={setProfileVisibility}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="public">🌍 Öffentlich</SelectItem>
                  <SelectItem value="private">🔒 Privat</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Wer kann dein Profil und deine Posts sehen</p>
            </div>
            <Separator />
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><ChatCircle weight="thin" className="h-4 w-4" />Nachrichten von</div>
              <Select value={whoCanMessage} onValueChange={setWhoCanMessage}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="everyone">Alle</SelectItem><SelectItem value="followers">Nur Follower</SelectItem><SelectItem value="nobody">Niemand</SelectItem></SelectContent>
              </Select>
            </div>
            <Separator />
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><MagnifyingGlass weight="thin" className="h-4 w-4" />Auffindbarkeit</div>
              <div className="flex items-center justify-between"><Label htmlFor="discover" className="flex items-center gap-2 cursor-pointer"><MagnifyingGlass weight="thin" className="h-4 w-4 text-muted-foreground" />In Discover anzeigen</Label><Switch id="discover" checked={showInDiscover} onCheckedChange={setShowInDiscover} /></div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label htmlFor="location" className="flex items-center gap-2 cursor-pointer"><MapPin weight="thin" className="h-4 w-4 text-muted-foreground" />Standort nutzen</Label>
                  <Switch
                    id="location"
                    data-testid="privacy-location-switch"
                    checked={location.enabled}
                    disabled={location.isLoading || location.saving}
                    onCheckedChange={(on) => { if (on) location.enable('privacy_settings'); else location.disable('privacy_settings'); }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">Für Live-Kreise auf der Karte, „Vor Ort“-Posts, Stempeln und Deals vor Ort. Anonym, nur wenn die App offen ist. Aus = sofort gelöscht.</p>
              </div>
              <AlwaysLocationRow locationOn={location.enabled} />
              <div className="flex items-center justify-between"><Label htmlFor="online" className="flex items-center gap-2 cursor-pointer"><Users weight="thin" className="h-4 w-4 text-muted-foreground" />Online-Status zeigen</Label><Switch id="online" checked={showOnlineStatus} onCheckedChange={setShowOnlineStatus} /></div>
              <div className="flex items-center justify-between"><Label htmlFor="events" className="flex items-center gap-2 cursor-pointer"><Users weight="thin" className="h-4 w-4 text-muted-foreground" />Zeigen, zu welchen Events ich gehe</Label><Switch id="events" checked={showEventsAttended} onCheckedChange={setShowEventsAttended} /></div>
            </div>
            <Separator />
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><Warning weight="thin" className="h-4 w-4" />Konto</div>
              <Button variant="outline" className="w-full justify-start gap-3 h-11 border-destructive/30 text-destructive hover:bg-destructive/10" onClick={() => setDeleteStep('reason')}>
                <Trash weight="thin" className="h-4 w-4" />
                <div className="text-left"><span className="block text-sm">Konto endgültig löschen</span><span className="block text-xs opacity-70">Alle Daten werden unwiderruflich entfernt</span></div>
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Radix closes the dialog after an Action click — only reset if we're still on this step, or "Weiter" never reaches 'confirm'. */}
      <AlertDialog open={deleteStep === 'reason'} onOpenChange={(o) => { if (!o) setDeleteStep((st) => (st === 'reason' ? 'closed' : st)); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive"><Trash weight="thin" className="h-5 w-5" />Warum möchtest du dein Konto löschen?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-left">
                <span className="block text-sm text-muted-foreground">Dein Feedback hilft uns, die App zu verbessern.</span>
                <Select value={deleteReason} onValueChange={setDeleteReason}>
                  <SelectTrigger><SelectValue placeholder="Grund auswählen..." /></SelectTrigger>
                  <SelectContent>{DELETE_REASONS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteStep('closed')}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={() => setDeleteStep('confirm')} disabled={!deleteReason} className="bg-destructive hover:bg-destructive/80 text-destructive-foreground">Weiter</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteStep === 'confirm'} onOpenChange={(o) => { if (!o && !deleting) { setDeleteStep('closed'); setDeletePassword(''); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive"><Warning weight="thin" className="h-5 w-5" />Endgültige Löschung bestätigen</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-4 text-left">
                <span className="block text-sm text-muted-foreground">Diese Aktion kann nicht rückgängig gemacht werden.</span>
                <div className="space-y-2">
                  {passwordAccount === false ? (
                    <>
                      <Label htmlFor="delete-password" className="text-sm font-medium text-foreground">Tippe <span className="font-bold">{DELETE_CONFIRM_WORD}</span> zur Bestätigung</Label>
                      <Input id="delete-password" data-testid="delete-confirm-word" autoCapitalize="characters" autoCorrect="off" autoComplete="off" placeholder={DELETE_CONFIRM_WORD} value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} />
                      <span className="block text-xs text-muted-foreground">Du bist mit Google oder Apple angemeldet und hast deshalb kein Feyrn-Passwort.</span>
                    </>
                  ) : (
                    <>
                      <Label htmlFor="delete-password" className="text-sm font-medium text-foreground">Passwort zur Bestätigung</Label>
                      <Input id="delete-password" data-testid="delete-password" type="password" placeholder="Dein Passwort eingeben" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} />
                    </>
                  )}
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { setDeleteStep('closed'); setDeletePassword(''); }}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); handleDelete(); }} disabled={!confirmReady || deleting} className="bg-destructive hover:bg-destructive/80 text-destructive-foreground">{deleting ? 'Wird gelöscht...' : 'Konto endgültig löschen'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
