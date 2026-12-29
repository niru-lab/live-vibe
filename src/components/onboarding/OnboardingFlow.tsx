import { useState, useCallback, useEffect } from 'react';
import { CaretLeft } from '@phosphor-icons/react';
import { supabase } from '@/integrations/supabase/client';
import ProgressBar from './ProgressBar';
import StepTransition from './StepTransition';
import StepAge from './steps/StepAge';
import StepUsername from './steps/StepUsername';
import StepGenres from './steps/StepGenres';
import StepArtist from './steps/StepArtist';
import StepWeekend from './steps/StepWeekend';
import StepDrink from './steps/StepDrink';
import StepCity from './steps/StepCity';
import StepInvite from './steps/StepInvite';
import StepChoice, { StepConsents } from './steps/StepChoice';
import { VENUE_TYPES } from '@/lib/onboardingChoices';
import {
  ONBOARDING_TOTAL, canProceedStep, joinAnswers, splitAnswers, type OnboardingAnswers,
} from '@/lib/onboardingSteps';

interface Props {
  profileId: string;
  userId: string;
  initialUsername: string;
  initialStep?: number;
  onComplete: () => void;
}

interface Data extends OnboardingAnswers {
  username: string;
  artist: string;
  analytics: boolean;
  marketing: boolean;
}

const TOTAL = ONBOARDING_TOTAL;

const FREQUENCY = ['Selten', '1–2× im Monat', 'Jedes Wochenende', 'Mehrmals pro Woche'];
const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const BUDGET = ['bis 20 €', '20–50 €', '50–100 €', '100 €+'];

const TITLES: Record<number, { title: string; sub: string }> = {
  1: { title: 'Wer bist du?', sub: 'Alter und Name – einmal kurz, dann geht’s los.' },
  2: { title: 'Wo & wie gehst du raus?', sub: 'Mehrfachauswahl – wähl alles, was passt.' },
  3: { title: 'Welcher Sound läuft bei dir?', sub: 'Wähl alles, was du feierst.' },
  4: { title: 'Dein perfekter Abend?', sub: 'Keine falsche Antwort – mehrere gehen auch.' },
  5: { title: 'Wann bist du unterwegs?', sub: 'Ehrlich ist am besten.' },
  6: { title: 'Was gibst du pro Abend aus?', sub: 'Nur damit wir passende Spots zeigen.' },
  7: { title: 'Wen nimmst du mit?', sub: 'Optional – du kannst das auch überspringen.' },
};

/** Small heading between two pickers on one step. */
const Section = ({ label, children, first }: { label: string; children: React.ReactNode; first?: boolean }) => (
  <div style={{ marginTop: first ? 0 : 22 }}>
    <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: 600, marginBottom: 10 }}>{label}</p>
    {children}
  </div>
);

export default function OnboardingFlow({ profileId, userId, initialUsername, initialStep = 1, onComplete }: Props) {
  const [step, setStep] = useState(Math.min(Math.max(1, initialStep), TOTAL));
  const [direction, setDirection] = useState<1 | -1>(1);
  const [saving, setSaving] = useState(false);
  const [usernameValid, setUsernameValid] = useState(false);

  const [data, setData] = useState<Data>({
    birthdate: '',
    username: initialUsername || '',
    genres: [],
    artist: '',
    weekendTypes: [],
    drinks: [],
    cities: [],
    frequency: [],
    days: [],
    budget: [],
    venueTypes: [],
    analytics: false,
    marketing: false,
  });

  // Resume: load previously saved answers so nothing is overwritten with blanks.
  useEffect(() => {
    (async () => {
      const [{ data: p }, { data: pr }] = await Promise.all([
        supabase.from('profiles').select('age, username, music_genres, favorite_artist, perfect_evening, favorite_drink, cities').eq('id', profileId).maybeSingle(),
        supabase.from('user_preferences').select('*').eq('user_id', userId).maybeSingle(),
      ]);
      setData((d) => {
        const weekendTypes = splitAnswers(p?.perfect_evening);
        const drinks = splitAnswers(p?.favorite_drink);
        const frequency = splitAnswers(pr?.frequency);
        const budget = splitAnswers(pr?.budget_range);
        return {
          ...d,
          birthdate: p?.age ? String(p.age) : d.birthdate,
          username: p?.username || d.username,
          genres: p?.music_genres?.length ? p.music_genres : d.genres,
          artist: p?.favorite_artist || d.artist,
          weekendTypes: weekendTypes.length ? weekendTypes : d.weekendTypes,
          drinks: drinks.length ? drinks : d.drinks,
          cities: p?.cities?.length ? p.cities : d.cities,
          frequency: frequency.length ? frequency : d.frequency,
          days: pr?.preferred_days?.length ? pr.preferred_days : d.days,
          budget: budget.length ? budget : d.budget,
          venueTypes: pr?.venue_types?.length ? pr.venue_types : d.venueTypes,
        };
      });
    })();
  }, [profileId, userId]);

  const update = <K extends keyof Data>(k: K, v: Data[K]) =>
    setData(d => ({ ...d, [k]: v }));

  const handleUsernameValidity = useCallback((v: boolean) => setUsernameValid(v), []);

  const canProceed = canProceedStep(step, data, usernameValid);

  const ageNum = parseInt(data.birthdate, 10);
  const age = isNaN(ageNum) ? null : ageNum;

  const profilePatch = () => ({
    ...(usernameValid || step > 1 ? { username: data.username } : {}),
    age,
    music_genres: data.genres,
    vibes: data.genres.slice(0, 3),
    favorite_artist: data.artist.trim() || null,
    perfect_evening: joinAnswers(data.weekendTypes),
    favorite_drink: joinAnswers(data.drinks),
    city: data.cities[0] || null,
    cities: data.cities,
  });

  /** Save after every step so an interrupted onboarding resumes where it stopped. */
  const persist = async (completedStep: number) => {
    await supabase.from('profiles').update({ ...profilePatch(), onboarding_step: completedStep } as any).eq('id', profileId);
    if (completedStep === 1) {
      const locked = age !== null && age < 16;
      await supabase.from('user_consents').insert([
        { user_id: userId, consent_type: 'analytics', granted: !locked && data.analytics, version: 'v1' },
        { user_id: userId, consent_type: 'marketing', granted: !locked && data.marketing, version: 'v1' },
      ]);
    }
    if (completedStep >= 2) {
      await supabase.from('user_preferences').upsert({
        user_id: userId,
        genres: data.genres,
        frequency: joinAnswers(data.frequency),
        preferred_days: data.days,
        budget_range: joinAnswers(data.budget),
        venue_types: data.venueTypes,
        updated_at: new Date().toISOString(),
      });
    }
  };

  const goNext = async () => {
    if (step === TOTAL) { handleFinish(); return; }
    setSaving(true);
    await persist(step);
    setSaving(false);
    setDirection(1);
    setStep(s => s + 1);
  };
  const goBack = () => { setDirection(-1); setStep(s => Math.max(1, s - 1)); };
  const skip = async () => {
    if (step === TOTAL) { handleFinish(); return; }
    await persist(step);
    setDirection(1);
    setStep(s => s + 1);
  };

  const handleFinish = async () => {
    setSaving(true);
    await persist(TOTAL - 1);
    await supabase.from('profiles').update({
      ...profilePatch(),
      city: data.cities[0] || 'Stuttgart',
      onboarding_step: TOTAL,
      onboarding_complete: true,
    } as any).eq('id', profileId);
    setSaving(false);
    onComplete();
  };

  const isFinal = step === TOTAL;
  const ctaLabel = isFinal ? 'Feyrn starten 🔥' : 'Weiter';

  return (
    <div
      className="flex min-h-[100dvh] flex-col"
      style={{ background: '#0A0A0F', fontFamily: 'Inter, system-ui, sans-serif' }}
    >
      {/* Top bar: back + progress */}
      <div className="sticky top-0 z-10" style={{ background: '#0A0A0F', paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="flex items-center justify-between px-2 pt-3">
          <button
            onClick={goBack}
            disabled={step === 1}
            aria-label="Zurück"
            style={{
              width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'transparent', border: 'none', cursor: step === 1 ? 'default' : 'pointer',
              opacity: step === 1 ? 0 : 1, transition: 'opacity 200ms',
            }}
          >
            <CaretLeft size={24} weight="thin" color="rgba(255,255,255,0.6)" />
          </button>
          <div style={{ width: 40 }} />
        </div>
        <ProgressBar step={step} total={TOTAL} />
      </div>

      {/* Step content */}
      <div className="flex-1 px-5 pt-8 pb-32">
        <StepTransition stepKey={step} direction={direction}>
          <div>
            <h1 style={{ color: '#fff', fontSize: 26, fontWeight: 700, lineHeight: 1.25, letterSpacing: '-0.01em' }}>
              {TITLES[step].title}
            </h1>
            <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 15, marginTop: 8, marginBottom: 28 }}>
              {TITLES[step].sub}
            </p>

            <div
              style={{
                background: '#12121A',
                border: '0.5px solid rgba(255,255,255,0.08)',
                borderRadius: 20,
                padding: 18,
                backdropFilter: 'blur(12px)',
              }}
            >
              {step === 1 && (
                <>
                  <Section label="Wie alt bist du?" first>
                    <StepAge birthdate={data.birthdate} onChange={v => update('birthdate', v)} />
                  </Section>
                  <Section label="Dein Name">
                    <StepUsername
                      username={data.username}
                      userId={userId}
                      onChange={v => update('username', v)}
                      onValidityChange={handleUsernameValidity}
                    />
                  </Section>
                  <Section label="Einwilligungen (freiwillig)">
                    <StepConsents
                      age={age}
                      analytics={data.analytics}
                      marketing={data.marketing}
                      onChange={v => setData(d => ({ ...d, ...v }))}
                    />
                  </Section>
                </>
              )}
              {step === 2 && (
                <>
                  <Section label="Deine Städte" first>
                    <StepCity selected={data.cities} onChange={v => update('cities', v)} />
                  </Section>
                  <Section label="Wo fühlst du dich wohl?">
                    <StepChoice multi options={VENUE_TYPES} selected={data.venueTypes} onChange={v => update('venueTypes', v)} />
                  </Section>
                </>
              )}
              {step === 3 && (
                <>
                  <Section label="Genres" first>
                    <StepGenres selected={data.genres} onChange={v => update('genres', v)} />
                  </Section>
                  <Section label="Lieblings-Artists (optional)">
                    <StepArtist artist={data.artist} onChange={v => update('artist', v)} />
                  </Section>
                </>
              )}
              {step === 4 && (
                <>
                  <Section label="Wie sieht dein Freitag aus?" first>
                    <StepWeekend value={data.weekendTypes} onChange={v => update('weekendTypes', v)} />
                  </Section>
                  <Section label="Was trinkst du so? 🤫">
                    <StepDrink value={data.drinks} onChange={v => update('drinks', v)} />
                  </Section>
                </>
              )}
              {step === 5 && (
                <>
                  <Section label="Wie oft?" first>
                    <StepChoice multi options={FREQUENCY} selected={data.frequency} onChange={v => update('frequency', v)} />
                  </Section>
                  <Section label="An welchen Tagen?">
                    <StepChoice multi options={DAYS} selected={data.days} onChange={v => update('days', v)} />
                  </Section>
                </>
              )}
              {step === 6 && <StepChoice multi options={BUDGET} selected={data.budget} onChange={v => update('budget', v)} />}
              {step === 7 && <StepInvite />}
            </div>
          </div>
        </StepTransition>
      </div>

      {/* Sticky CTA */}
      <div
        className="fixed bottom-0 left-0 right-0 px-5 pt-4"
        style={{
          paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)',
          background: 'linear-gradient(180deg, rgba(10,10,15,0) 0%, rgba(10,10,15,0.95) 30%, #0A0A0F 100%)',
        }}
      >
        <button
          onClick={goNext}
          disabled={!canProceed || saving}
          style={{
            width: '100%',
            padding: isFinal ? '18px 24px' : '16px 24px',
            borderRadius: 9999,
            background: 'linear-gradient(90deg, #7C3AED 0%, #EC4899 100%)',
            color: '#fff',
            fontSize: isFinal ? 17 : 16,
            fontWeight: 600,
            border: 'none',
            cursor: !canProceed || saving ? 'not-allowed' : 'pointer',
            opacity: !canProceed || saving ? 0.4 : 1,
            transition: 'opacity 200ms, transform 100ms',
            boxShadow: isFinal ? '0 8px 32px rgba(236, 72, 153, 0.35)' : '0 4px 16px rgba(124, 58, 237, 0.25)',
            animation: isFinal && canProceed ? 'feyrnPulse 2.2s ease-in-out infinite' : undefined,
          }}
          onMouseDown={e => { if (canProceed && !saving) (e.currentTarget as HTMLButtonElement).style.transform = 'scale(0.96)'; }}
          onMouseUp={e => { (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1)'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1)'; }}
        >
          {saving ? '...' : ctaLabel}
        </button>
        {step === TOTAL && (
          <button
            onClick={skip}
            disabled={saving}
            style={{
              width: '100%',
              marginTop: 12,
              padding: '10px',
              background: 'transparent',
              border: 'none',
              color: 'rgba(255,255,255,0.5)',
              fontSize: 14,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Überspringen
          </button>
        )}
      </div>

      <style>{`
        @keyframes feyrnPulse {
          0%, 100% { box-shadow: 0 8px 32px rgba(236, 72, 153, 0.35); }
          50% { box-shadow: 0 8px 40px rgba(236, 72, 153, 0.6), 0 0 0 4px rgba(236, 72, 153, 0.08); }
        }
        input[type="date"]::-webkit-calendar-picker-indicator {
          filter: invert(1) opacity(0.5);
          cursor: pointer;
        }
      `}</style>
    </div>
  );
}
