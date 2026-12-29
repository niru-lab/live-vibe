// User onboarding (7 steps, multi-select everywhere). Pure helpers, unit-tested.
import { z } from 'zod';

export const ONBOARDING_TOTAL = 7;

export interface OnboardingAnswers {
  birthdate: string;
  cities: string[];
  venueTypes: string[];
  genres: string[];
  weekendTypes: string[];
  drinks: string[];
  frequency: string[];
  days: string[];
  budget: string[];
}

const atLeastOne = z.array(z.string()).min(1);

/** Required answers per step (every multi-select needs at least one pick). */
export const stepSchema: Record<number, z.ZodTypeAny> = {
  2: z.object({ cities: atLeastOne, venueTypes: atLeastOne }),
  3: z.object({ genres: atLeastOne }),
  4: z.object({ weekendTypes: atLeastOne, drinks: atLeastOne }),
  5: z.object({ frequency: atLeastOne, days: atLeastOne }),
  6: z.object({ budget: atLeastOne }),
};

export function isAgeValid(birthdate: string) {
  const n = parseInt(birthdate, 10);
  return !isNaN(n) && n >= 1 && n <= 99;
}

export function canProceedStep(step: number, d: OnboardingAnswers, usernameValid: boolean): boolean {
  if (step === 1) return isAgeValid(d.birthdate) && usernameValid;
  if (step === ONBOARDING_TOTAL) return true; // invite is optional
  const schema = stepSchema[step];
  return schema ? schema.safeParse(d).success : false;
}

/** Multi-select answers stored in text columns. */
export const joinAnswers = (v: string[]): string | null => {
  const clean = v.map((x) => x.trim()).filter(Boolean);
  return clean.length ? clean.join(', ') : null;
};
export const splitAnswers = (v: string | null | undefined): string[] =>
  (v ?? '').split(', ').map((x) => x.trim()).filter(Boolean);

/**
 * Where a started onboarding continues. `saved` = profiles.onboarding_step (last completed step).
 * Values above 7 come from the old 13-step flow and are mapped onto the new steps
 * (answers are reloaded, so a step shown again is already filled in).
 */
export function resumeStep(saved: number | null | undefined): number {
  const n = Math.max(0, Math.floor(saved ?? 0));
  if (n <= 6) return n + 1;
  const OLD_TO_NEW: Record<number, number> = { 7: 5, 8: 5, 9: 6, 10: 7, 11: 7, 12: 7 };
  return OLD_TO_NEW[n] ?? ONBOARDING_TOTAL;
}
