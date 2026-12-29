import type { NavigateFunction } from 'react-router-dom';

/**
 * "Zurück" that always does something: one step back if the app has its own history,
 * otherwise (opened directly, cold start from a link/push) to `fallback`.
 */
export function goBack(navigate: NavigateFunction, fallback = '/'): void {
  const idx = (window.history.state as { idx?: number } | null)?.idx;
  if (typeof idx === 'number' && idx > 0) navigate(-1);
  else navigate(fallback, { replace: true });
}
