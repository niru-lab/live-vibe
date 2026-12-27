import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';

export default function Unsubscribe() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [done, setDone] = useState(false);
  const validation = useQuery({
    queryKey: ['email-unsubscribe', token], retry: false, enabled: !!token,
    queryFn: async () => {
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/handle-email-unsubscribe?token=${encodeURIComponent(token!)}`, {
        headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
      });
      if (!response.ok) throw new Error('Dieser Link ist ungültig oder abgelaufen.');
      return response.json() as Promise<{ valid: boolean; reason?: string }>;
    },
  });
  const unsubscribe = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('handle-email-unsubscribe', { body: { token } });
      if (error || (!data?.success && data?.reason !== 'already_unsubscribed')) throw new Error('Die Abmeldung hat nicht geklappt. Bitte versuche es erneut.');
    },
    onSuccess: () => setDone(true),
  });
  const alreadyDone = done || validation.data?.reason === 'already_unsubscribed';
  return <main className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
    <section className="w-full max-w-md rounded-2xl border border-border bg-card p-8 space-y-5">
      <p className="text-2xl font-bold text-primary">feyrn</p>
      <h1 className="text-xl font-semibold">E-Mails abbestellen</h1>
      {alreadyDone ? <p>Du bist abgemeldet und bekommst keine weiteren App-E-Mails. Anmelde- und Passwort-E-Mails bleiben möglich.</p>
        : !token || validation.isError ? <p>Dieser Link ist ungültig oder abgelaufen.</p>
        : validation.isLoading ? <p>Dein Link wird geprüft …</p>
        : validation.data?.valid ? <><p>Möchtest du keine weiteren App-E-Mails von Feyrn erhalten?</p>
          <Button onClick={() => unsubscribe.mutate()} disabled={unsubscribe.isPending}>E-Mails abbestellen</Button>
          {unsubscribe.isError && <p role="alert">{unsubscribe.error.message}</p>}
        </> : <p>Dieser Link ist ungültig oder abgelaufen.</p>}
    </section>
  </main>;
}