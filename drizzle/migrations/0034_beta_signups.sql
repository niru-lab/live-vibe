-- Beta / waitlist sign-ups from the public page feyrn.de/beta.
-- RPC-only: visitors can add themselves via join_beta(), nobody can read the list from the client
-- (no SELECT/INSERT policies). The founder exports it in the Supabase table view.

CREATE TABLE IF NOT EXISTS public.beta_signups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name text NOT NULL CHECK (char_length(first_name) BETWEEN 1 AND 60),
  last_name  text NOT NULL CHECK (char_length(last_name)  BETWEEN 1 AND 60),
  email      text NOT NULL CHECK (char_length(email) BETWEEN 5 AND 254),
  platform   text NOT NULL CHECK (platform IN ('ios', 'android')),
  source     text CHECK (source IS NULL OR char_length(source) <= 60),
  consent_at timestamptz NOT NULL DEFAULT now(),
  invited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS beta_signups_email_key ON public.beta_signups (lower(email));

ALTER TABLE public.beta_signups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.beta_signups FROM anon, authenticated;

-- Always answers 'ok' for a valid sign-up, also when the e-mail is already on the list
-- (so the form never reveals who signed up). Requires explicit consent.
CREATE OR REPLACE FUNCTION public.join_beta(
  _first_name text, _last_name text, _email text, _platform text, _consent boolean, _source text DEFAULT NULL
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_email text := lower(trim(coalesce(_email, '')));
  v_first text := trim(coalesce(_first_name, ''));
  v_last  text := trim(coalesce(_last_name, ''));
BEGIN
  IF _consent IS NOT TRUE THEN RETURN 'consent_required'; END IF;
  IF char_length(v_first) NOT BETWEEN 1 AND 60 OR char_length(v_last) NOT BETWEEN 1 AND 60 THEN RETURN 'invalid_name'; END IF;
  IF char_length(v_email) > 254 OR v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' THEN RETURN 'invalid_email'; END IF;
  IF _platform NOT IN ('ios', 'android') THEN RETURN 'invalid_platform'; END IF;

  INSERT INTO public.beta_signups (first_name, last_name, email, platform, source)
  VALUES (v_first, v_last, v_email, _platform, nullif(left(trim(coalesce(_source, '')), 60), ''))
  ON CONFLICT ((lower(email))) DO NOTHING;
  RETURN 'ok';
END $$;

REVOKE ALL ON FUNCTION public.join_beta(text, text, text, text, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_beta(text, text, text, text, boolean, text) TO anon, authenticated;
