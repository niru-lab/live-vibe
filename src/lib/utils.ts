import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getEventStatus(startsAt: string | Date, endsAt?: string | Date | null) {
  const now = Date.now();
  const start = new Date(startsAt).getTime();
  const end = endsAt ? new Date(endsAt).getTime() : null;

  if (now < start) {
    return { label: 'In Planung', color: 'bg-blue-500', variant: 'blue' as const };
  }
  if (end) {
    if (now <= end) return { label: 'Aktiv', color: 'bg-green-500', variant: 'green' as const };
    return { label: 'Done', color: 'bg-neutral-500', variant: 'neutral' as const };
  }
  // No end time: active for 6 h after start (same window as the DB), so a party doesn't flip to "Done" at midnight
  if (now <= start + 6 * 3600 * 1000) return { label: 'Aktiv', color: 'bg-green-500', variant: 'green' as const };
  return { label: 'Done', color: 'bg-neutral-500', variant: 'neutral' as const };
}
