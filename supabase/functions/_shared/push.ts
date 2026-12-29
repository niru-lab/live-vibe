// Shared push delivery guardrails (MVP).
// Every push goes through `sendPush()` — never insert into push_sends directly.
// All caps live here so they are easy to audit and tune.
import { fcmConfigured, sendFcm } from './fcm.ts';
import { apnsConfigured, sendApns } from './apns.ts';

export type PushCategory = 'social' | 'event' | 'lifecycle' | 'subscription';

/**
 * 'subscription' = the user rang the bell on an account (posts, stories, deals).
 * It is an explicit per-account opt-in, so it skips caps and quiet hours by product decision;
 * the master switch, dedupe and the bell itself still apply.
 */
const UNCAPPED: PushCategory[] = ['subscription'];


/** Conservative defaults. Tune here — no other file hardcodes limits. */
export const PUSH_CAPS = {
  global: { hour: 1, day: 3, week: 8 },
  perCategory: {
    social: { day: 2, week: 6 },
    event: { day: 1, week: 4 },
    lifecycle: { day: 1, week: 1 },
  },
} as const;

/** Which triggers are live. Flip to false to disable a trigger without a code change elsewhere. */
export const PUSH_TRIGGERS = {
  comment_on_your_post: true,
  bell_new_post: true,
  review_digest: true,
  bell_new_deal: true,
  event_starts_soon: true,
  new_message: true,
  chat_request_accepted: true,
  event_gaining_traction: true,
  reengagement_inactive: true,
  event_invite: true,
  event_host_decision: true,
  deal_nearby: true,
  deal_expiring: true,
  stamp_message: true,
} as const;

export interface PushRequest {
  profileId: string;
  category: PushCategory;
  /** Stable trigger name for auditing, e.g. "comment_on_your_post". */
  triggerKey: string;
  /** Must be unique per logical event, e.g. `comment:<comment_id>`. */
  dedupeKey: string;
  title: string;
  body?: string;
  url?: string;
  /** Fine-grained user toggle that must also be on (push_preferences column). */
  prefKey?: 'event_reminders' | 'messages' | 'friends_going';
  /**
   * Personal, one-to-one pushes (an invitation to you, the host's answer to your request, a deal where you are
   * standing right now) are limited by their own server rules and must not be swallowed by the global caps.
   * Master switch, category switch, dedupe and quiet hours (unless urgent) still apply.
   */
  skipCaps?: boolean;
  /** Urgent pushes ignore quiet hours. Default false. */
  urgent?: boolean;
}

type PushStatus =
  | 'delivered'
  | 'skipped_duplicate'
  | 'skipped_opted_out'
  | 'skipped_quiet_hours'
  | 'skipped_cap'
  | 'skipped_no_token'
  | 'skipped_no_provider';

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

/** Local hour for a timezone, falling back to UTC on invalid tz strings. */
function localHour(timezone: string): number {
  try {
    return Number(
      new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: timezone })
        .format(new Date()),
    );
  } catch {
    return new Date().getUTCHours();
  }
}

/** Handles wrap-around windows like 23 → 9. */
export function inQuietHours(hour: number, start: number, end: number): boolean {
  if (start === end) return false;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

async function countSince(supabase: any, profileId: string, since: string, category?: string) {
  let q = supabase
    .from('push_sends')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', profileId)
    .eq('status', 'delivered')
    .gte('created_at', since);
  // Bell pushes are opt-in per account and never eat into the caps of other pushes.
  q = category ? q.eq('category', category) : q.neq('category', 'subscription');
  const { count } = await q;
  return count ?? 0;
}

/**
 * Evaluates prefs, quiet hours, dedupe and frequency caps, then delivers.
 * Always records the outcome in push_sends so decisions stay auditable.
 * Never throws — a failed push must not break the calling trigger.
 */
export async function sendPush(supabase: any, req: PushRequest): Promise<PushStatus> {
  const record = async (status: PushStatus) => {
    await supabase.from('push_sends').insert({
      profile_id: req.profileId,
      category: req.category,
      trigger_key: req.triggerKey,
      dedupe_key: req.dedupeKey,
      title: req.title,
      body: req.body ?? null,
      url: req.url ?? null,
      status,
    });
    return status;
  };

  try {
    // 1. Dedupe — same logical event never pushes twice.
    const { data: existing } = await supabase
      .from('push_sends')
      .select('id')
      .eq('dedupe_key', req.dedupeKey)
      .maybeSingle();
    if (existing) return 'skipped_duplicate';

    // 2. Preferences / opt-out.
    const { data: prefs } = await supabase
      .from('push_preferences')
      .select('*')
      .eq('profile_id', req.profileId)
      .maybeSingle();
    const p = prefs ?? {
      enabled: true, social_enabled: true, event_enabled: true, lifecycle_enabled: true,
      quiet_hours_start: 23, quiet_hours_end: 9, timezone: 'Europe/Berlin',
    };
    const categoryEnabled =
      req.category === 'subscription' ? true
        : req.category === 'social' ? p.social_enabled
          : req.category === 'event' ? p.event_enabled
            : p.lifecycle_enabled;
    const uncapped = UNCAPPED.includes(req.category);
    const fineEnabled = req.prefKey ? ((p as any)[req.prefKey] ?? true) : true;
    if (!p.enabled || !categoryEnabled || !fineEnabled) return await record('skipped_opted_out');

    // 3. Quiet hours (non-urgent only) — skip rather than queue noise for later.
    if (!req.urgent && !uncapped && inQuietHours(localHour(p.timezone), p.quiet_hours_start, p.quiet_hours_end)) {
      return await record('skipped_quiet_hours');
    }

    // 4. Layered frequency caps: hour → day → week, then per category (bell pushes are uncapped).
    if (!uncapped && !req.skipCaps) {
      const [h, d, w, cd, cw] = await Promise.all([
        countSince(supabase, req.profileId, hoursAgo(1)),
        countSince(supabase, req.profileId, hoursAgo(24)),
        countSince(supabase, req.profileId, hoursAgo(24 * 7)),
        countSince(supabase, req.profileId, hoursAgo(24), req.category),
        countSince(supabase, req.profileId, hoursAgo(24 * 7), req.category),
      ]);
      const cat = PUSH_CAPS.perCategory[req.category as Exclude<PushCategory, 'subscription'>];
      if (
        h >= PUSH_CAPS.global.hour || d >= PUSH_CAPS.global.day || w >= PUSH_CAPS.global.week ||
        cd >= cat.day || cw >= cat.week
      ) {
        return await record('skipped_cap');
      }
    }

    // 5. Device tokens.
    const { data: tokens } = await supabase
      .from('push_tokens')
      .select('token, platform')
      .eq('profile_id', req.profileId);
    if (!tokens || tokens.length === 0) return await record('skipped_no_token');

    // 6. Delivery: iOS tokens are raw APNs tokens (Capacitor) → straight to Apple; Android → FCM HTTP v1.
    //    Without a provider for a platform we record the decision honestly instead of pretending.
    const sendable = tokens.filter((t: any) => (t.platform === 'ios' ? apnsConfigured() : fcmConfigured()));
    if (sendable.length === 0) return await record('skipped_no_provider');

    const data = { url: req.url ?? '/', category: req.category, trigger: req.triggerKey };
    const results = await Promise.all(
      sendable.map((t: any) =>
        (t.platform === 'ios'
          ? sendApns({ token: t.token, title: req.title, body: req.body, data })
          : sendFcm({ token: t.token, title: req.title, body: req.body, data })
        ).then((r) => ({ token: t.token, r })),
      ),
    );

    // Prune dead tokens so caps and counts stay honest.
    const dead = results.filter((x) => !x.r.ok && (x.r as any).unregistered).map((x) => x.token);
    if (dead.length > 0) {
      await supabase.from('push_tokens').delete().in('token', dead);
    }

    const delivered = results.some((x) => x.r.ok);
    return await record(delivered ? 'delivered' : 'skipped_no_token');

  } catch (err) {
    console.error('sendPush failed', req.triggerKey, err);
    return 'skipped_no_provider';
  }
}
