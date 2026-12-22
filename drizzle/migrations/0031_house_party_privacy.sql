-- Hausparty: private address + host-only acceptance.
--
-- Flow: A creates a house party and enters the exact address → it is stored privately; the public event only
-- shows city + Stadtteil and the map a rough area. B requests to join (a house party is always request-only,
-- also when public). A accepts or declines. Only A (host) and accepted guests can read the exact address.
--
-- Before this migration a guest could save their own participation as "accepted"/host_accepted (INSERT policy
-- without status check, UPDATE policy not covering host_accepted), and the exact address was public in
-- events.address. Two acceptance markers existed (status = 'accepted' from "Teilnehmer", host_accepted from
-- "Gäste"); they are kept in sync from now on.

-- ── 1. Who may set what on event_attendees ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.guard_event_attendee()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _actor uuid := public.current_profile_id();
  _creator uuid;
  _cat text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF; -- server jobs / migrations
  SELECT e.creator_id, e.category::text INTO _creator, _cat FROM public.events e WHERE e.id = NEW.event_id;

  IF _actor IS NOT NULL AND _actor = _creator THEN
    -- Host: both acceptance markers always say the same.
    IF TG_OP = 'INSERT' THEN
      IF NEW.status = 'accepted' THEN NEW.host_accepted := true; END IF;
    ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('accepted', 'declined') THEN
      NEW.host_accepted := (NEW.status = 'accepted');
      NEW.host_responded_at := coalesce(NEW.host_responded_at, now());
    ELSIF NEW.host_accepted IS DISTINCT FROM OLD.host_accepted AND NEW.host_accepted IS NOT NULL THEN
      NEW.status := CASE WHEN NEW.host_accepted THEN 'accepted' ELSE 'declined' END;
      NEW.host_responded_at := coalesce(NEW.host_responded_at, now());
    END IF;
    RETURN NEW;
  END IF;

  -- Guest on their own row (RLS guarantees it is their own): never touches the host's decision.
  IF TG_OP = 'INSERT' THEN
    NEW.host_accepted := NULL; NEW.host_message := NULL; NEW.host_responded_at := NULL;
    IF NEW.status NOT IN ('interested', 'going', 'requested', 'declined') THEN
      RAISE EXCEPTION 'participation status not allowed';
    END IF;
    IF _cat = 'house_party' AND NEW.status = 'going' THEN NEW.status := 'requested'; END IF;
    RETURN NEW;
  END IF;

  NEW.host_accepted := OLD.host_accepted;
  NEW.host_message := OLD.host_message;
  NEW.host_responded_at := OLD.host_responded_at;
  NEW.event_id := OLD.event_id;
  NEW.user_id := OLD.user_id;

  IF OLD.status = 'invited' AND NEW.status IN ('going', 'accepted') THEN
    -- The host invited this guest: saying yes to an invitation counts as accepted.
    NEW.status := 'accepted';
    NEW.host_accepted := true;
  ELSIF OLD.host_accepted = false THEN
    -- A host's "no" can't be turned into a new request.
    NEW.status := OLD.status;
  ELSIF OLD.status = 'accepted' THEN
    -- Accepted guests can only cancel; then they lose access to the private details.
    IF NEW.status = 'declined' THEN NEW.host_accepted := NULL; ELSE NEW.status := OLD.status; END IF;
  ELSE
    IF NEW.status NOT IN ('interested', 'going', 'requested', 'declined') THEN
      RAISE EXCEPTION 'participation status not allowed';
    END IF;
    IF _cat = 'house_party' AND NEW.status = 'going' THEN NEW.status := 'requested'; END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_event_attendee ON public.event_attendees;
CREATE TRIGGER trg_guard_event_attendee BEFORE INSERT OR UPDATE ON public.event_attendees
  FOR EACH ROW EXECUTE FUNCTION public.guard_event_attendee();

-- Guests may now save 'requested' (it failed after "Gefällt mir") and 'accepted' only via an invitation (trigger).
DROP POLICY IF EXISTS "Users can update own RSVP" ON public.event_attendees;
CREATE POLICY "Users can update own RSVP" ON public.event_attendees FOR UPDATE TO authenticated
  USING (user_id = public.current_profile_id())
  WITH CHECK (user_id = public.current_profile_id() AND status IN ('going', 'interested', 'declined', 'requested', 'accepted'));

-- Tell the guest about the host's decision (once per change).
CREATE OR REPLACE FUNCTION public.notify_attendee_decision()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _host uuid; _host_name text; _ev text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.status NOT IN ('accepted', 'declined') THEN RETURN NEW; END IF;
  IF OLD.status = 'invited' THEN RETURN NEW; END IF; -- guest said yes to an invitation, nothing to tell them
  SELECT e.creator_id, e.name INTO _host, _ev FROM public.events e WHERE e.id = NEW.event_id;
  IF _host IS NULL OR _host = NEW.user_id THEN RETURN NEW; END IF;
  SELECT coalesce(p.display_name, p.username) INTO _host_name FROM public.profiles p WHERE p.id = _host;
  IF NEW.status = 'accepted' THEN
    PERFORM public.create_notification(NEW.user_id, _host, 'event_accepted', 'Du bist dabei! 🎉',
      coalesce(_host_name, 'Der Host') || ' hat dich für „' || _ev || '“ akzeptiert – alle Infos stehen jetzt im Event.', 'event', NEW.event_id);
  ELSE
    PERFORM public.create_notification(NEW.user_id, _host, 'event_declined', 'Anfrage abgelehnt',
      coalesce(_host_name, 'Der Host') || ' hat deine Anfrage für „' || _ev || '“ abgelehnt.', 'event', NEW.event_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_notify_attendee_decision ON public.event_attendees;
CREATE TRIGGER trg_notify_attendee_decision AFTER UPDATE OF status ON public.event_attendees
  FOR EACH ROW EXECUTE FUNCTION public.notify_attendee_decision();

-- ── 2. Exact address, readable only by host + accepted guests ───────────────────────
CREATE TABLE IF NOT EXISTS public.event_private_locations (
  event_id uuid PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE,
  address text NOT NULL CHECK (char_length(btrim(address)) BETWEEN 3 AND 300),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.event_private_locations TO service_role;
ALTER TABLE public.event_private_locations ENABLE ROW LEVEL SECURITY; -- RPC access only

CREATE OR REPLACE FUNCTION public.can_see_event_private(_event_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.events e
    WHERE e.id = _event_id
      AND (
        e.creator_id = public.current_profile_id()
        OR EXISTS (
          SELECT 1 FROM public.event_attendees a
          WHERE a.event_id = e.id AND a.user_id = public.current_profile_id()
            AND (a.status = 'accepted' OR a.host_accepted IS TRUE)
            AND NOT public.is_blocked(a.user_id, e.creator_id)
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.set_event_private_address(_event_id uuid, _address text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.events e WHERE e.id = _event_id AND e.creator_id = public.current_profile_id()) THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  IF nullif(btrim(coalesce(_address, '')), '') IS NULL THEN
    DELETE FROM public.event_private_locations WHERE event_id = _event_id;
    RETURN;
  END IF;
  INSERT INTO public.event_private_locations (event_id, address) VALUES (_event_id, btrim(_address))
  ON CONFLICT (event_id) DO UPDATE SET address = EXCLUDED.address, updated_at = now();
END $$;

-- NULL for everyone who isn't the host or an accepted guest.
CREATE OR REPLACE FUNCTION public.event_private_address(_event_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT l.address FROM public.event_private_locations l
  WHERE l.event_id = _event_id AND public.can_see_event_private(_event_id);
$$;

REVOKE ALL ON FUNCTION public.can_see_event_private(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_see_event_private(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.set_event_private_address(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_event_private_address(uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.event_private_address(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.event_private_address(uuid) TO authenticated;

-- ── 3. House parties never carry exact public coordinates ───────────────────────────
-- (Parties at a venue keep the venue's public position.) The map places them roughly from city/Stadtteil.
CREATE OR REPLACE FUNCTION public.strip_house_party_coords()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.category::text = 'house_party' AND NEW.venue_id IS NULL THEN
    NEW.latitude := NULL;
    NEW.longitude := NULL;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_strip_house_party_coords ON public.events;
CREATE TRIGGER trg_strip_house_party_coords BEFORE INSERT OR UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.strip_house_party_coords();

-- ── 4. Existing house parties: move the public address into the private place ───────
-- We can't tell a street address from a Stadtteil, so all of it moves; the public event then shows the city.
INSERT INTO public.event_private_locations (event_id, address)
SELECT e.id, btrim(e.address) FROM public.events e
WHERE e.category::text = 'house_party' AND e.venue_id IS NULL AND char_length(btrim(coalesce(e.address, ''))) >= 3
ON CONFLICT (event_id) DO NOTHING;

UPDATE public.events e SET address = '', latitude = NULL, longitude = NULL
WHERE e.category::text = 'house_party' AND e.venue_id IS NULL
  AND (btrim(coalesce(e.address, '')) <> '' OR e.latitude IS NOT NULL OR e.longitude IS NOT NULL);
