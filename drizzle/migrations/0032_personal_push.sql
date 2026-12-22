-- Personal pushes: event invitation, host decision (accepted / declined) and "deal near you".
-- Until now these only created an in-app notification (bell). Every such notification now also queues an
-- outbox event; the `process-outbox` edge function turns it into a real push via sendPush()
-- (master switch, event category switch, dedupe, dead-token pruning all apply there).
-- The in-app notification stays the source of truth: it has already passed the block check in
-- create_notification(), and the push is built from it, so push and bell always say the same thing.

CREATE OR REPLACE FUNCTION public.queue_personal_push()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.type::text NOT IN ('event_invite', 'event_accepted', 'event_declined', 'deal_nearby') THEN
    RETURN NEW;
  END IF;
  -- 'event_invite' is also (mis)used for "RSVP Update" rows written by process-outbox; only real invitations push.
  IF NEW.type::text = 'event_invite' AND NOT EXISTS (
    SELECT 1 FROM public.event_attendees a
    WHERE a.event_id = NEW.ref_id AND a.user_id = NEW.recipient_id AND a.status = 'invited'
  ) THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.outbox_events (event_type, payload)
  VALUES ('personal_push', jsonb_build_object('notification_id', NEW.id));
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_queue_personal_push ON public.notifications;
CREATE TRIGGER trg_queue_personal_push AFTER INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.queue_personal_push();

REVOKE ALL ON FUNCTION public.queue_personal_push() FROM PUBLIC, anon, authenticated;
