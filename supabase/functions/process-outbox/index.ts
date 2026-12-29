import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { PUSH_TRIGGERS, sendPush } from '../_shared/push.ts';
import { z } from 'npm:zod@3.25.76';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const HIGH_FOLLOWER_THRESHOLD = 5000;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  try {
    // 1. Claim pending outbox events (batch of 50)
    const { data: events, error: fetchErr } = await supabase
      .from('outbox_events')
      .update({ status: 'processing', attempts: 1 })
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(50)
      .select();

    if (fetchErr) throw fetchErr;
    if (!events || events.length === 0) {
      return new Response(JSON.stringify({ processed: 0 }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let processed = 0;

    for (const evt of events) {
      try {
        switch (evt.event_type) {
          case 'post_created':
            await handlePostCreated(supabase, evt.payload);
            await handleBellPost(supabase, evt.payload);
            break;
          case 'offer_published':
            await handleBellDeal(supabase, evt.payload);
            break;
          case 'review_digest':
            await handleReviewDigest(supabase, evt.payload);
            break;
          case 'like_added':
            await handleLikeAdded(supabase, evt.payload);
            break;
          case 'comment_added':
            await handleCommentAdded(supabase, evt.payload);
            break;
          case 'follow_added':
            await handleFollowAdded(supabase, evt.payload);
            break;
          case 'rsvp_changed':
            await handleRsvpChanged(supabase, evt.payload);
            break;
          case 'personal_push':
            await handlePersonalPush(supabase, evt.payload);
            break;
          case 'beta_welcome':
            await handleBetaWelcome(supabase, evt.payload);
            break;
          case 'beta_invitation':
            await handleBetaInvitation(supabase, evt.payload, evt.id);
            break;
        }

        await supabase
          .from('outbox_events')
          .update({ status: 'done', processed_at: new Date().toISOString() })
          .eq('id', evt.id);

        processed++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown';
        const newAttempts = (evt.attempts || 0) + 1;
        await supabase
          .from('outbox_events')
          .update({
            status: newAttempts >= evt.max_attempts ? 'failed' : 'pending',
            attempts: newAttempts,
            error_message: msg,
          })
          .eq('id', evt.id);
      }
    }

    return new Response(JSON.stringify({ processed, total: events.length }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    console.error('Outbox processor error:', msg);
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});

// ── HANDLERS ──────────────────────────────────────────────

async function handlePostCreated(supabase: any, payload: any) {
  const { post_id, author_id } = payload;

  // Points: +10 for posting
  await supabase.rpc('add_points', {
    p_profile_id: author_id,
    p_delta: 10,
    p_reason: 'post_created',
    p_ref_type: 'post',
    p_ref_id: post_id,
  });

  // Fanout-on-write: get followers count first
  const { count } = await supabase
    .from('follows')
    .select('*', { count: 'exact', head: true })
    .eq('following_id', author_id);

  if ((count || 0) < HIGH_FOLLOWER_THRESHOLD) {
    // Standard fanout: insert timeline items for all followers
    const { data: followers } = await supabase
      .from('follows')
      .select('follower_id')
      .eq('following_id', author_id);

    if (followers && followers.length > 0) {
      // Calculate score
      const score = Date.now() / 1000; // Simple timestamp-based score

      const timelineRows = followers.map((f: any) => ({
        user_id: f.follower_id,
        post_id,
        score,
      }));

      // Batch insert (upsert to be idempotent)
      await supabase.from('timeline_items').upsert(timelineRows, {
        onConflict: 'user_id,post_id',
        ignoreDuplicates: true,
      });
    }

    // Also add to author's own timeline
    await supabase.from('timeline_items').upsert(
      { user_id: author_id, post_id, score: Date.now() / 1000 },
      { onConflict: 'user_id,post_id', ignoreDuplicates: true }
    );
  }
  // Discover heat comes from event_heat (RSVPs, posts, presence); hotspot_cells was never read and is no longer written.
}

async function handleLikeAdded(supabase: any, payload: any) {
  const { post_id, user_id } = payload;

  // Get post author
  const { data: post } = await supabase
    .from('posts')
    .select('author_id')
    .eq('id', post_id)
    .single();

  if (post && post.author_id !== user_id) {
    // Points: +1 to post author
    await supabase.rpc('add_points', {
      p_profile_id: post.author_id,
      p_delta: 1,
      p_reason: 'like_received',
      p_ref_type: 'post',
      p_ref_id: post_id,
    });

    // In-app notification comes from the database trigger (one per action, respects blocks).
  }
}

async function handleCommentAdded(supabase: any, payload: any) {
  const { post_id, user_id, comment_id } = payload;

  const { data: post } = await supabase
    .from('posts')
    .select('author_id')
    .eq('id', post_id)
    .single();

  if (post && post.author_id !== user_id) {
    await supabase.rpc('add_points', {
      p_profile_id: post.author_id,
      p_delta: 2,
      p_reason: 'comment_received',
      p_ref_type: 'post',
      p_ref_id: post_id,
    });

    // In-app notification comes from the database trigger (one per action, respects blocks).

    // Push: only for direct, personal engagement on your own content.
    if (PUSH_TRIGGERS.comment_on_your_post) {
      const { data: actor } = await supabase
        .from('profiles')
        .select('display_name, username')
        .eq('id', user_id)
        .maybeSingle();
      const actorName = actor?.display_name || actor?.username || 'Jemand';
      await sendPush(supabase, {
        profileId: post.author_id,
        category: 'social',
        triggerKey: 'comment_on_your_post',
        dedupeKey: `comment:${comment_id}`,
        title: `${actorName} hat deinen Post kommentiert`,
        url: `/feed?post=${post_id}`,
      });
    }
  }
}

async function handleFollowAdded(supabase: any, payload: any) {
  const { follower_id, following_id } = payload;

  await supabase.rpc('add_points', {
    p_profile_id: following_id,
    p_delta: 5,
    p_reason: 'new_follower',
    p_ref_type: 'profile',
    p_ref_id: follower_id,
  });

  // In-app notification comes from the notify_on_follow trigger (one per follow, respects blocks).
}

async function handleRsvpChanged(supabase: any, payload: any) {
  const { event_id, user_id, status } = payload;

  if (status === 'accepted') {
    await supabase.rpc('add_points', {
      p_profile_id: user_id,
      p_delta: 3,
      p_reason: 'event_rsvp',
      p_ref_type: 'event',
      p_ref_id: event_id,
    });
  }

  // Notify event creator
  const { data: event } = await supabase
    .from('events')
    .select('creator_id')
    .eq('id', event_id)
    .single();

  if (event) {
    await supabase.from('notifications').insert({
      recipient_id: event.creator_id,
      actor_id: user_id,
      type: 'event_invite',
      ref_type: 'event',
      ref_id: event_id,
      title: 'RSVP Update',
      body: `Jemand hat mit "${status}" geantwortet`,
    });
  }
}

// ── BELL (profile subscriptions) ──────────────────────────
// Recipients come from SQL (blocks, visibility and "only verified venues" are enforced there).
// No caps by product decision; dedupe keys include the recipient so retries never double-push.

const BELL_CONCURRENCY = 20;

async function inBatches<T>(items: T[], fn: (item: T) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += BELL_CONCURRENCY) {
    await Promise.all(items.slice(i, i + BELL_CONCURRENCY).map(fn));
  }
}

/**
 * In-app notifications for a bell event, written once even if the outbox retries the event.
 * `body` distinguishes two different deals of the same venue.
 */
async function insertBellNotificationsOnce(supabase: any, type: 'bell_post' | 'bell_deal', refId: string, rows: any[]) {
  if (rows.length === 0) return;
  let q = supabase.from('notifications').select('id', { count: 'exact', head: true })
    .eq('type', type).eq('ref_id', refId)
    .gte('created_at', new Date(Date.now() - 24 * 3600_000).toISOString());
  if (type === 'bell_deal') q = q.eq('body', rows[0].body);
  const { count } = await q;
  if ((count ?? 0) > 0) return;
  const { error } = await supabase.from('notifications').insert(rows);
  if (error) console.error('bell notifications insert failed', type, refId, error.message);
}

async function handleBellPost(supabase: any, payload: any) {
  if (!PUSH_TRIGGERS.bell_new_post) return;
  const { post_id } = payload;
  const { data: rows, error } = await supabase.rpc('bell_recipients_for_post', { _post_id: post_id });
  if (error) throw error;
  if (!rows || rows.length === 0) return;

  const first = rows[0];
  const what = first.is_story ? 'eine neue Story' : 'einen neuen Beitrag';
  const title = `${first.author_name} hat ${what} gepostet`;

  await insertBellNotificationsOnce(supabase, 'bell_post', post_id, rows.map((r: any) => ({
    recipient_id: r.subscriber_id,
    actor_id: r.author_id,
    type: 'bell_post',
    ref_type: 'post',
    ref_id: post_id,
    title,
  })));

  await inBatches(rows, (r: any) =>
    sendPush(supabase, {
      profileId: r.subscriber_id,
      category: 'subscription',
      triggerKey: 'bell_new_post',
      dedupeKey: `bell:post:${post_id}:${r.subscriber_id}`,
      title,
      body: 'Jetzt ansehen 👀',
      url: `/feed?post=${post_id}`,
    }),
  );
}

async function handleBellDeal(supabase: any, payload: any) {
  if (!PUSH_TRIGGERS.bell_new_deal) return;
  const { offer_id } = payload;
  const { data: rows, error } = await supabase.rpc('bell_recipients_for_offer', { _offer_id: offer_id });
  if (error) throw error;
  if (!rows || rows.length === 0) return;

  const first = rows[0];
  const title = `🔥 Live-Deal bei ${first.venue_name}`;
  const body = first.display_text ? `${first.display_text} · ${first.offer_title}` : first.offer_title;

  await insertBellNotificationsOnce(supabase, 'bell_deal', first.venue_id, rows.map((r: any) => ({
    recipient_id: r.subscriber_id,
    type: 'bell_deal',
    ref_type: 'venue',
    ref_id: r.venue_id,
    title,
    body,
  })));

  await inBatches(rows, (r: any) =>
    sendPush(supabase, {
      profileId: r.subscriber_id,
      category: 'subscription',
      triggerKey: 'bell_new_deal',
      dedupeKey: `bell:deal:${offer_id}:${r.subscriber_id}`,
      title,
      body,
      url: `/venues/${r.venue_id}`,
    }),
  );
}

// ── REVIEWS ───────────────────────────────────────────────
// One bundled push per person (the digest job already groups all open venues of a night).
async function handleReviewDigest(supabase: any, payload: any) {
  if (!PUSH_TRIGGERS.review_digest) return;
  const { profile_id, count, is_reminder } = payload;
  const n = Number(count) || 1;
  const title = is_reminder
    ? `Noch ${n} Bewertung${n === 1 ? '' : 'en'} offen ⭐`
    : n === 1 ? 'Wie war dein Abend? 🌙' : `Du warst in ${n} Spots 🌙 Wie war's?`;
  await sendPush(supabase, {
    profileId: profile_id,
    category: 'lifecycle',
    triggerKey: 'review_digest',
    dedupeKey: `review-digest:${profile_id}:${new Date().toISOString().slice(0, 10)}:${is_reminder ? 'r' : 'n'}`,
    title,
    body: `Bewerte deine Spots und hol dir bis zu ${n * 8 + 5} Punkte.`,
    url: '/reviews',
  });
}

// ── PERSONAL PUSHES (migration 0032) ──────────────────────
// Invitation, host decision on a request, deal near you. Built from the in-app notification (already
// block-checked), so bell and push always match. One push per notification (dedupe on its id).
const PERSONAL_PUSH: Record<string, { trigger: keyof typeof PUSH_TRIGGERS; url: (refId: string) => string }> = {
  event_invite: { trigger: 'event_invite', url: (id) => `/events/${id}` },
  event_accepted: { trigger: 'event_host_decision', url: (id) => `/events/${id}` },
  event_declined: { trigger: 'event_host_decision', url: (id) => `/events/${id}` },
  deal_nearby: { trigger: 'deal_nearby', url: (id) => `/venues/${id}` },
  // migration 0038: claimed deal ends within 3 h; card holder message set by the venue in FFB
  deal_expiring: { trigger: 'deal_expiring', url: () => '/deals' },
  stamp_message: { trigger: 'stamp_message', url: (id) => `/venues/${id}` },
};

async function handlePersonalPush(supabase: any, payload: any) {
  const { notification_id } = payload;
  const { data: n } = await supabase
    .from('notifications')
    .select('id, recipient_id, type, title, body, ref_id')
    .eq('id', notification_id)
    .maybeSingle();
  if (!n || !n.ref_id) return;
  const cfg = PERSONAL_PUSH[n.type];
  if (!cfg || !PUSH_TRIGGERS[cfg.trigger]) return;

  // Night-time matters: the host answers at 23:30, the deal is for right now. Those ignore quiet hours.
  // An invitation does too when the event starts within 12 h (tonight); later events wait for daytime.
  // Venue marketing (card holder messages) respects quiet hours; everything else here is time-critical.
  let urgent = n.type !== 'event_invite' && n.type !== 'stamp_message';
  if (n.type === 'event_invite') {
    const { data: ev } = await supabase.from('events').select('starts_at').eq('id', n.ref_id).maybeSingle();
    urgent = !!ev && new Date(ev.starts_at).getTime() - Date.now() < 12 * 3600_000;
  }

  await sendPush(supabase, {
    profileId: n.recipient_id,
    category: 'event',
    triggerKey: cfg.trigger,
    dedupeKey: `personal:${n.id}`,
    title: n.title,
    body: n.body ?? undefined,
    url: cfg.url(n.ref_id),
    skipCaps: true,
    urgent,
  });
}

// ── BETA WELCOME MAIL (migration 0036) ────────────────────
async function handleBetaInvitation(supabase: any, payload: unknown, eventId: string) {
  const invitation = z.object({ email: z.string().email(), firstName: z.string().max(80) }).parse(payload);
  const { data, error } = await supabase.functions.invoke('send-transactional-email', {
    headers: { Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!}` },
    body: {
      templateName: 'beta_invitation', recipientEmail: invitation.email,
      idempotencyKey: `beta_invitation:${eventId}`, templateData: invitation,
    },
  });
  if (error) {
    const detail = error.context instanceof Response ? await error.context.text() : error.message;
    throw new Error(`beta_invitation enqueue: ${detail}`);
  }
  if (!data?.success) throw new Error(`beta_invitation enqueue: ${data?.reason ?? 'unknown response'}`);
}

// One mail per new feyrn.de/beta sign-up, through the existing Lovable e-mail queue (same sender domain as
// the auth mails). From hello@ so replies reach the founder. Secret BETA_TESTFLIGHT_URL (public TestFlight
// link) is optional: with it iPhone users get instant access, without it the mail says we unlock them.

async function handleBetaWelcome(supabase: any, payload: any) {
  const { signup_id } = payload;
  const { data: s } = await supabase
    .from('beta_signups')
    .select('id, first_name, email, platform, welcome_sent_at')
    .eq('id', signup_id)
    .maybeSingle();
  if (!s || s.welcome_sent_at) return; // deleted (consent withdrawn) or already sent

  const { data: result, error } = await supabase.functions.invoke('send-transactional-email', {
    headers: { Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!}` },
    body: {
      templateName: 'beta_welcome',
      recipientEmail: s.email,
      idempotencyKey: `beta_welcome:v3:${s.id}`,
      templateData: {
        firstName: s.first_name,
        email: s.email,
        platform: s.platform,
        testflightUrl: Deno.env.get('BETA_TESTFLIGHT_URL') ?? null,
      },
    },
  });
  if (error) {
    const response = error.context;
    const detail = response instanceof Response ? await response.json().catch(() => ({})) : {};
    throw new Error(`beta_welcome enqueue: ${detail.error ?? error.message}`);
  }
  if (!result?.success) throw new Error(`beta_welcome enqueue: ${result?.reason ?? 'unknown response'}`);
  const { error: updateError } = await supabase.from('beta_signups')
    .update({ welcome_sent_at: new Date().toISOString() }).eq('id', s.id);
  if (updateError) throw updateError;
}
