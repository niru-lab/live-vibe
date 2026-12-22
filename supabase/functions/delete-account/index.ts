import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Nicht autorisiert' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const userClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: 'Session ungültig' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const adminClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const userId = user.id;
    const errors: string[] = [];

    // Delete the user's files, including sub-folders (event covers, post media, avatar).
    // Venue logos and deal images stay: the venue itself survives the account (owner is set to NULL)
    // and may still be run by its team — deleting them would break the venue's public page.
    const KEEP_FOLDERS = new Set(['venue-logos', 'deal-images']);
    const removeFolder = async (bucket: string, prefix: string) => {
      const paths: string[] = [];
      const walk = async (dir: string) => {
        for (let offset = 0; ; offset += 1000) {
          const { data, error } = await adminClient.storage.from(bucket).list(dir, { limit: 1000, offset });
          if (error) throw error;
          if (!data || data.length === 0) break;
          for (const f of data) {
            const path = `${dir}/${f.name}`;
            if (f.id === null) {
              // A folder (Supabase lists folders without an id).
              if (dir === prefix && KEEP_FOLDERS.has(f.name)) continue;
              await walk(path);
            } else {
              paths.push(path);
            }
          }
          if (data.length < 1000) break;
        }
      };
      await walk(prefix);
      for (let i = 0; i < paths.length; i += 500) {
        const { error } = await adminClient.storage.from(bucket).remove(paths.slice(i, i + 500));
        if (error) throw error;
      }
      return paths.length;
    };

    let filesRemoved = 0;
    for (const [bucket, prefix] of [['post-media', userId], ['post-media', `avatars/${userId}`], ['avatars', userId]] as const) {
      try { filesRemoved += await removeFolder(bucket, prefix); }
      catch (e) { errors.push(`${bucket}/${prefix}: ${e instanceof Error ? e.message : e}`); }
    }

    // Push tokens are keyed by profile; they also cascade with the profile, this just makes it explicit.
    try {
      const { data: prof } = await adminClient.from('profiles').select('id').eq('user_id', userId).maybeSingle();
      if (prof?.id) await adminClient.from('push_tokens').delete().eq('profile_id', prof.id);
    } catch (e) { errors.push(`push_tokens: ${e}`); }

    // Delete auth user — triggers all DB cascades
    const { error: deleteError } = await adminClient.auth.admin.deleteUser(userId);
    if (deleteError) {
      return new Response(
        JSON.stringify({ error: 'Löschung fehlgeschlagen', detail: deleteError.message }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, deleted: true, filesRemoved, storageErrors: errors.length > 0 ? errors : undefined }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    return new Response(
      JSON.stringify({ error: 'Interner Fehler', detail: String(error) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
