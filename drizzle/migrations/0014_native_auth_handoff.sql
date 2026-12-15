-- Google / Apple sign-in for the native iOS app.
-- The OAuth flow (Lovable-managed) runs on the published website inside the system Safari sheet.
-- The website then hands the session to the app WITHOUT putting tokens into the URL:
--   1. App creates a random verifier and sends only its SHA-256 challenge to the website.
--   2. Website (now signed in) stores its refresh token under that challenge.
--   3. Website opens de.feyrn.app://login-callback (no secrets in it).
--   4. App claims the refresh token with the verifier — once, within 5 minutes.
-- An app that hijacks the URL scheme gets nothing: it never knows the verifier.

CREATE TABLE IF NOT EXISTS public.native_auth_handoffs (
  challenge text PRIMARY KEY CHECK (challenge ~ '^[A-Za-z0-9_-]{43}$'),
  refresh_token text NOT NULL CHECK (char_length(refresh_token) BETWEEN 8 AND 2048),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.native_auth_handoffs ENABLE ROW LEVEL SECURITY;
-- No policies: only the two SECURITY DEFINER functions below touch this table.
REVOKE ALL ON public.native_auth_handoffs FROM PUBLIC, anon, authenticated;

-- Called by the signed-in website.
CREATE OR REPLACE FUNCTION public.create_native_auth_handoff(_challenge text, _refresh_token text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF _challenge IS NULL OR _challenge !~ '^[A-Za-z0-9_-]{43}$' THEN RAISE EXCEPTION 'invalid_challenge'; END IF;
  DELETE FROM public.native_auth_handoffs WHERE created_at < now() - interval '5 minutes';
  INSERT INTO public.native_auth_handoffs (challenge, refresh_token)
  VALUES (_challenge, _refresh_token)
  ON CONFLICT (challenge) DO NOTHING; -- first writer wins; a challenge is never overwritten
END $$;

-- Called by the app (not signed in yet). Returns the refresh token once, then deletes it.
CREATE OR REPLACE FUNCTION public.claim_native_auth_handoff(_verifier text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _challenge text; _token text;
BEGIN
  IF _verifier IS NULL OR _verifier !~ '^[A-Za-z0-9_-]{43,128}$' THEN RETURN NULL; END IF;
  _challenge := rtrim(translate(encode(sha256(convert_to(_verifier, 'UTF8')), 'base64'), '+/', '-_'), '=');
  DELETE FROM public.native_auth_handoffs
  WHERE challenge = _challenge AND created_at >= now() - interval '5 minutes'
  RETURNING refresh_token INTO _token;
  RETURN _token;
END $$;

REVOKE ALL ON FUNCTION public.create_native_auth_handoff(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_native_auth_handoff(text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.claim_native_auth_handoff(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_native_auth_handoff(text) TO anon, authenticated;
