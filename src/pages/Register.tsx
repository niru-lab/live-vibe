import { useState } from 'react';
import { otpErrorMessage } from '@/lib/otpErrors';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { oauthRedirectUrl } from '@/lib/appUrl';
import { motion } from 'framer-motion';
import { ArrowLeft } from '@phosphor-icons/react';
import { EulaConsent } from '@/components/legal/EulaConsent';
import { z } from 'zod';
import { goBack } from '@/lib/goBack';

const emailSchema = z.string().email('Bitte gib eine gültige E-Mail ein');

export default function Register() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<'login' | 'register'>(searchParams.get('mode') === 'register' ? 'register' : 'login');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const consentMissing = mode === 'register' && !acceptedTerms;

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'register' && !acceptedTerms) {
      setError('Bitte akzeptiere AGB, Datenschutz und Community-Regeln.');
      return;
    }
    const result = emailSchema.safeParse(email);
    if (!result.success) {
      setError(result.error.errors[0].message);
      return;
    }

    setLoading(true);
    const { error: authError } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: oauthRedirectUrl('/verify'),
        shouldCreateUser: mode === 'register',
      },
    });
    setLoading(false);
    if (authError) {
      setError(otpErrorMessage(authError.message, 'email', mode));
    } else {
      navigate('/verify', { state: { method: 'email', contact: email, mode } });
    }
  };

  const inputStyle: React.CSSProperties = {
    background: '#111120',
    border: '0.5px solid #2a2a3a',
    borderRadius: 10,
    color: '#fff',
    padding: '12px 14px',
    fontSize: 16,
    width: '100%',
    minWidth: 0,
    outline: 'none',
  };

  return (
    <div className="flex min-h-[100dvh] flex-col overflow-x-hidden px-6" style={{ background: '#08080f', paddingTop: 'calc(env(safe-area-inset-top) + 16px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
      <motion.div
        initial={{ opacity: 0, x: -10 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.15 }}
      >
        <button
          onClick={() => goBack(navigate)}
          className="-ml-2 mb-4 flex h-11 w-11 items-center justify-center rounded-full text-sm"
          style={{ color: '#bbb' }}
          aria-label="Zurück"
        >
          <ArrowLeft size={18} weight="bold" />
        </button>

        <h1 className="mb-2 text-xl font-bold text-white">{mode === 'login' ? 'Einloggen' : 'Konto erstellen'}</h1>
        <p className="mb-6 text-sm" style={{ color: '#888' }}>
          {mode === 'login'
            ? 'Wir schicken dir einen Login-Code — kein Passwort nötig.'
            : 'Registriere dich mit deiner E-Mail — wir schicken dir einen Code.'}
        </p>

        <div
          className="mb-3 flex rounded-xl p-1"
          style={{ background: '#111120', border: '0.5px solid #2a2a3a' }}
        >
          {(['login', 'register'] as const).map((m) => (
            <button
              key={m}
              onClick={() => { setMode(m); setError(''); }}
              className="flex-1 rounded-lg py-2 text-sm font-medium transition-all"
              style={{
                background: mode === m ? '#7F77DD' : 'transparent',
                color: mode === m ? '#fff' : '#888',
              }}
            >
              {m === 'login' ? 'Anmelden' : 'Registrieren'}
            </button>
          ))}
        </div>

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <input
              type="email"
              placeholder="deine@email.de"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={inputStyle}
              onFocus={(e) => (e.target.style.borderColor = '#7F77DD')}
              onBlur={(e) => (e.target.style.borderColor = '#2a2a3a')}
            />
            {mode === 'register' && (
              <EulaConsent id="eula-email" checked={acceptedTerms} onChange={setAcceptedTerms} />
            )}
            {error && <p className="text-xs" style={{ color: '#ff6b6b' }}>{error}</p>}
            <button
              type="submit"
              disabled={loading || !email || consentMissing}
              className="w-full rounded-xl py-3.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
              style={{ background: '#7F77DD' }}
            >
              {loading ? (
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : (
                mode === 'login' ? 'Login-Code senden →' : 'Registrierungscode senden →'
              )}
            </button>
          </form>

        <p className="mt-4 text-center text-xs" style={{ color: '#555' }}>
          Code per Mail. Eintippen — fertig.
        </p>
        {mode === 'login' && (
          <button
            type="button"
            onClick={() => navigate('/auth')}
            className="mx-auto mt-5 block text-sm font-medium"
            style={{ color: '#9d97e8' }}
          >
            Lieber mit Passwort anmelden
          </button>
        )}
      </motion.div>
    </div>
  );
}
