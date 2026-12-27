import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { profileAuthDestination } from '@/lib/authDestination';

const ALLOWED_PREFIXES = [
  '/auth',
  '/welcome',
  '/role',
  '/register',
  '/verify',
  '/onboarding',
  '/onboarding-venue',
  '/impressum',
  '/support',
  '/beta',
  '/unternehmen',
  '/blog',
  '/unsubscribe',
  '/reset-password',
  '/datenschutz',
  '/agb',
  '/native-auth',
];

export const OnboardingGate = () => {
  const { user, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [checkedFor, setCheckedFor] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !user) return;
    if (ALLOWED_PREFIXES.some((p) => location.pathname.startsWith(p))) return;
    if (checkedFor === user.id && location.pathname !== '/') return;

    let cancelled = false;
    supabase
      .from('profiles')
      .select('onboarding_complete, role')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        setCheckedFor(user.id);
        const destination = profileAuthDestination(data);
        if (destination === '/role' || destination.startsWith('/onboarding') || location.pathname === '/') {
          navigate(destination, { replace: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, loading, location.pathname, navigate, checkedFor]);

  return null;
};
