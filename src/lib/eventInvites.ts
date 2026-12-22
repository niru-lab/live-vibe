/**
 * Event invitations are saved one row per guest: a single refused row (e.g. a block between host and guest)
 * must not take every other invitation down with it, which a bulk insert does. Returns honest counts.
 */
export type InviteInsert = (row: { event_id: string; user_id: string; status: 'invited' }) => PromiseLike<{ error: unknown }>;

export async function sendEventInvites(eventId: string, profileIds: string[], insert: InviteInsert, batch = 10) {
  const ids = Array.from(new Set(profileIds));
  let sent = 0;
  for (let i = 0; i < ids.length; i += batch) {
    const results = await Promise.allSettled(
      ids.slice(i, i + batch).map((user_id) => insert({ event_id: eventId, user_id, status: 'invited' })),
    );
    sent += results.filter((r) => r.status === 'fulfilled' && !r.value.error).length;
  }
  return { sent, failed: ids.length - sent, total: ids.length };
}

export function inviteToastText(r: { sent: number; failed: number; total: number }) {
  if (r.total === 0) return 'Dein Event ist jetzt live.';
  if (r.failed === 0) return `Dein Event ist live. ${r.sent} ${r.sent === 1 ? 'Einladung' : 'Einladungen'} verschickt!`;
  if (r.sent === 0) return 'Dein Event ist live, aber die Einladungen konnten nicht verschickt werden. Teile den Link stattdessen.';
  return `Dein Event ist live. ${r.sent} von ${r.total} Einladungen verschickt – ${r.failed} ${r.failed === 1 ? 'Person konnte' : 'Personen konnten'} nicht eingeladen werden.`;
}
