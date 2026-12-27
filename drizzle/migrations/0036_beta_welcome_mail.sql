-- Welcome mail for every NEW beta sign-up (feyrn.de/beta). join_beta() inserts only new e-mails
-- (ON CONFLICT DO NOTHING), so a repeated sign-up never sends a second mail. The trigger only queues an
-- outbox event; process-outbox builds the mail (supabase/functions/_shared/betaWelcome.ts) and hands it to
-- the existing Lovable e-mail queue (enqueue_email → transactional_emails → process-email-queue).

ALTER TABLE public.beta_signups ADD COLUMN IF NOT EXISTS welcome_sent_at timestamptz;

CREATE OR REPLACE FUNCTION public.queue_beta_welcome()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.outbox_events (event_type, payload)
  VALUES ('beta_welcome', jsonb_build_object('signup_id', NEW.id));
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_queue_beta_welcome ON public.beta_signups;
CREATE TRIGGER trg_queue_beta_welcome AFTER INSERT ON public.beta_signups
  FOR EACH ROW EXECUTE FUNCTION public.queue_beta_welcome();

REVOKE ALL ON FUNCTION public.queue_beta_welcome() FROM PUBLIC, anon, authenticated;
