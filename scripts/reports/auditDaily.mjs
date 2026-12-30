#!/usr/bin/env node
// Feyrn Audit Daily – static check of algorithm thresholds, navigation dead ends and data blockers.
// No AI, no external APIs except GitHub issues (only with --publish + GITHUB_TOKEN).
//
//   node scripts/reports/auditDaily.mjs            → Markdown to stdout (dry run)
//   node scripts/reports/auditDaily.mjs --json     → JSON to stdout
//   node scripts/reports/auditDaily.mjs --publish  → creates/updates the daily issue (label audit-daily)
import { args, clip, git, github, lineOf, repoAt, todayBerlin } from './lib.mjs';

const LABEL = 'audit-daily';
const repo = repoAt(git('rev-parse', '--short', 'HEAD').trim());

// Lovable's timestamped migrations are older than the numbered drizzle ones → read them first.
const MIGRATIONS = [
  ...repo.files('supabase/migrations').filter((f) => f.endsWith('.sql')).sort(),
  ...repo.files('drizzle/migrations').filter((f) => f.endsWith('.sql')).sort(),
];
const SRC = repo.files('src').filter((f) => /\.(t|j)sx?$/.test(f) && !f.includes('__tests__') && !f.includes('integrations/supabase/types'));
const FUNCS = repo.files('supabase/functions').filter((f) => /\.(t|j)s$/.test(f));

/** Body of the newest definition of a SQL function across all migrations. */
function latestFunction(name) {
  let found = null;
  const re = new RegExp(`CREATE\\s+(?:OR\\s+REPLACE\\s+)?FUNCTION\\s+(?:public\\.)?${name}\\s*\\(`, 'gi');
  for (const f of MIGRATIONS) {
    const t = repo.read(f);
    for (const m of t.matchAll(re)) {
      const rest = t.slice(m.index);
      const end = rest.search(/\$(?:function)?\$\s*;/i);
      found = { file: f, line: lineOf(t, m.index), body: end > 0 ? rest.slice(0, end) : rest.slice(0, 20000) };
    }
  }
  return found;
}

const fromFile = (path, re) => {
  const t = repo.read(path);
  const m = t.match(re);
  return m ? { value: m.slice(1).join('/'), where: `${path}:${lineOf(t, m.index)}` } : null;
};
const fromFunction = (fn, re) => {
  const def = latestFunction(fn);
  const m = def?.body.match(re);
  return m ? { value: m.slice(1).join('/'), where: `${def.file}:${def.line} (${fn})` } : null;
};

// ── 1. Algorithms: documented thresholds vs. what the code says ───────────────────────
const CHECKS = [
  { name: 'Feed-Ad-Intervall (jeder n-te Post)', expected: '5', get: () => fromFile('src/lib/feedAds.ts', /AD_FEED_INTERVAL\s*=\s*(\d+)/) },
  { name: 'Ad-Scoring: Mindest-Score mit Einwilligung', expected: '40', get: () => fromFunction('ad_candidates', /t\.consent\s+AND\s+t\.total\s*>=\s*(\d+)/i) },
  { name: 'Ad-Scoring: ohne Einwilligung nur eigene Stadt', expected: 'ja', get: () => { const r = fromFunction('ad_candidates', /(NOT\s+t\.consent\s+AND\s+t\.same_city)/i); return r && { ...r, value: 'ja' }; } },
  { name: 'Venue-Dashboard: Mindestgruppe (Personen)', expected: '10', get: () => fromFunction('business_audience_dimension', /people_count\s*<\s*(\d+)/i) },
  { name: 'Venue-Bubble: Anwesenheit erst ab', expected: '3', get: () => fromFunction('event_heat', /coalesce\(n\.total,\s*0\)\s*>=\s*(\d+)/i) },
  { name: 'Hold-to-Redeem / Theken-QR: Radius (m)', expected: '150', get: () => fromFunction('on_site_problem', />\s*(\d+)\s*\+\s*least\(/i) },
  { name: 'Hold-to-Redeem Deal: Rate-Limit (Versuche/Minuten)', expected: '10/10', get: () => { const r = fromFunction('redeem_deal_by_hold', /interval\s*'(\d+)\s*minutes'\)\s*>=\s*(\d+)/i); return r && { ...r, value: r.value.split('/').reverse().join('/') }; } },
  { name: 'Hold-to-Redeem Prämie: Rate-Limit (Versuche/Minuten)', expected: '10/10', get: () => { const r = fromFunction('redeem_stamp_reward_by_hold', /interval\s*'(\d+)\s*minutes'\)\s*>=\s*(\d+)/i); return r && { ...r, value: r.value.split('/').reverse().join('/') }; } },
  { name: 'Theken-QR: Rate-Limit (Fehlversuche)', expected: '10', get: () => fromFunction('stamp_by_counter', /_misses\s*>=\s*(\d+)/i) },
  { name: 'Haltedauer Gedrückt-Halten (ms)', expected: '1500', get: () => fromFile('src/components/redeem/HoldToRedeem.tsx', /HOLD_MS\s*=\s*(\d+)/) },
  { name: 'Onboarding-Schritte', expected: '7', get: () => fromFile('src/lib/onboardingSteps.ts', /ONBOARDING_TOTAL\s*=\s*(\d+)/) },
];

function algorithmChecks() {
  return CHECKS.map((c) => {
    const r = c.get();
    const status = !r ? 'nicht gefunden' : r.value === c.expected ? 'ok' : 'abweichend';
    return { name: c.name, expected: c.expected, found: r?.value ?? null, where: r?.where ?? null, status };
  });
}

// ── 2. Dead ends & web/native breaks ──────────────────────────────────────────────────
function routes() {
  const t = repo.read('src/App.tsx');
  return [...new Set([...t.matchAll(/<Route\s+[^>]*path=["']([^"']+)["']/g)].map((m) => m[1]))];
}

const normalize = (p) => {
  let s = p.split(/[?#]/)[0].replace(/\$\{[^}]*\}/g, ':x');
  if (s.length > 1) s = s.replace(/\/+$/, '');
  return s || '/';
};

function matches(target, route) {
  if (route === '*') return false;
  const a = target.split('/').filter(Boolean);
  const b = route.split('/').filter(Boolean);
  if (b[b.length - 1] === '*') return a.length >= b.length - 1 && b.slice(0, -1).every((seg, i) => seg.startsWith(':') || a[i] === seg || a[i] === ':x');
  if (a.length !== b.length) return false;
  return b.every((seg, i) => seg.startsWith(':') || a[i] === seg || a[i] === ':x');
}

function navigation() {
  const all = routes();
  const targets = [];
  const patterns = [
    /navigate\(\s*(['"`])(\/[^'"`]*)\1/g,
    /goBack\(\s*navigate\s*,\s*(['"`])(\/[^'"`]*)\1/g,
    /\bto=(["'])(\/[^"']*)\1/g,
    /\bto=\{\s*(['"`])(\/[^'"`]*)\1\s*\}/g,
    /\bhref=(["'])(\/(?!\/)[^"']*)\1/g,
    /<Navigate\s+[^>]*to=(["'`])(\/[^"'`]*)\1/g,
    /\b(?:to|href|path|url):\s*(['"`])(\/[^'"`]*)\1/g,
  ];
  for (const f of SRC) {
    const t = repo.read(f);
    for (const re of patterns) {
      for (const m of t.matchAll(re)) {
        const raw = m[2];
        if (/^\/(assets|fonts|images|icons)\//.test(raw) || /\.(png|jpe?g|svg|pdf|webmanifest|ico)$/.test(raw)) continue;
        targets.push({ target: normalize(raw), raw, where: `${f}:${lineOf(t, m.index)}` });
      }
    }
  }
  const broken = targets.filter((x) => !x.target.startsWith('/:x') && !all.some((r) => matches(x.target, r)));
  const used = new Set();
  for (const x of targets) for (const r of all) if (matches(x.target, r)) used.add(r);
  const orphans = all.filter((r) => r !== '*' && r !== '/' && !used.has(r));

  // Web vs. native
  const bl = repo.read('src/lib/businessLaunch.ts');
  const open = [...(bl.match(/ALWAYS_OPEN_PATHS\s*=\s*\[([\s\S]*?)\]/)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const openWithoutRoute = open.filter((p) => !all.some((r) => r === p || r.startsWith(`${p}/`)));
  const nativeBranches = SRC.filter((f) => /isNativeApp\(\)/.test(repo.read(f)) && !f.endsWith('nativeSocialSignIn.ts'));
  const webOnly = ['/business', '/unternehmen', '/blog'];
  const webLinksInApp = targets.filter((x) =>
    webOnly.some((w) => x.target === w || x.target.startsWith(`${w}/`)) &&
    !/src\/(pages\/(business|site)|components\/(business|site))\//.test(x.where) &&
    !/isNativeApp\(\)/.test(repo.read(x.where.split(':')[0])));
  return { routes: all.length, links: targets.length, broken, orphans, open, openWithoutRoute, nativeBranches, webLinksInApp };
}

// ── 3. Data blockers: RLS without SELECT policy, RPCs without wiring ──────────────────
function dataBlockers() {
  const rls = new Set();
  const policies = new Map(); // table -> Map(policyName -> cmd)
  const defs = new Map(); // fn -> { file, trigger }
  const revoked = new Map(); // fn -> true/false (current state for authenticated)
  const sqlRefs = new Map(); // fn -> count of references in other SQL
  const tableName = (s) => s.replace(/^public\./i, '').replace(/"/g, '').toLowerCase();

  // One pass per file in statement order (a file often drops a policy and re-creates it).
  const STMT = new RegExp([
    String.raw`ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(?<rlsOn>[\w."]+)\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY`,
    String.raw`ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?<rlsOff>[\w."]+)\s+DISABLE\s+ROW\s+LEVEL\s+SECURITY`,
    String.raw`CREATE\s+POLICY\s+(?<polName>"[^"]+"|\w+)\s+ON\s+(?<polTable>[\w."]+)(?<polRest>[^;]*);`,
    String.raw`DROP\s+POLICY\s+(?:IF\s+EXISTS\s+)?(?<dropName>"[^"]+"|\w+)\s+ON\s+(?<dropTable>[\w."]+)`,
    String.raw`CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?(?<fn>\w+)\s*\(`,
    String.raw`REVOKE\s+(?:ALL|EXECUTE)\s+ON\s+FUNCTION\s+(?:public\.)?(?<revFn>\w+)[^;]*FROM\s+(?<revWho>[^;]+);`,
    String.raw`GRANT\s+(?:ALL|EXECUTE)\s+ON\s+FUNCTION\s+(?:public\.)?(?<grFn>\w+)[^;]*TO\s+(?<grWho>[^;]+);`,
  ].join('|'), 'gi');
  for (const f of MIGRATIONS) {
    const t = repo.read(f);
    for (const m of t.matchAll(STMT)) {
      const g = m.groups;
      if (g.rlsOn) rls.add(tableName(g.rlsOn));
      else if (g.rlsOff) rls.delete(tableName(g.rlsOff));
      else if (g.polName) {
        const table = tableName(g.polTable);
        const cmd = (g.polRest.match(/\bFOR\s+(ALL|SELECT|INSERT|UPDATE|DELETE)\b/i)?.[1] ?? 'ALL').toUpperCase();
        if (!policies.has(table)) policies.set(table, new Map());
        policies.get(table).set(g.polName.replace(/"/g, ''), cmd);
      } else if (g.dropName) policies.get(tableName(g.dropTable))?.delete(g.dropName.replace(/"/g, ''));
      else if (g.fn) {
        const head = t.slice(m.index, m.index + 1500);
        defs.set(g.fn.toLowerCase(), { file: f, trigger: /RETURNS\s+(event_)?trigger\b/i.test(head.slice(0, head.search(/\bAS\s+\$|\$\$|\bLANGUAGE\b/i) + 1 || 1500)) });
      } else if (g.revFn) {
        if (/\b(authenticated|public)\b/i.test(g.revWho)) revoked.set(g.revFn.toLowerCase(), true);
      } else if (g.grFn) {
        if (/\b(authenticated|anon|public)\b/i.test(g.grWho)) revoked.set(g.grFn.toLowerCase(), false);
      }
    }
  }
  // SQL references (other functions, triggers, cron) – count mentions outside the function's own definition/grants.
  // Lines that define, grant or revoke a function don't count as a use; everything else does
  // (other functions, policies, triggers, cron jobs). SQL comments are ignored.
  const useLines = MIGRATIONS.flatMap((f) => repo.read(f).split('\n'))
    .map((l) => l.replace(/--.*$/, ''))
    .filter((l) => l.trim() && !/\bFUNCTION\b/i.test(l));
  const useText = useLines.join('\n');
  for (const fn of defs.keys()) sqlRefs.set(fn, (useText.match(new RegExp(`\\b${fn}\\s*\\(`, 'gi')) || []).length);

  const clientRpc = new Map();
  for (const f of [...SRC, ...FUNCS]) {
    const t = repo.read(f);
    // .rpc('x' …) and casted forms like (supabase.rpc as any)('x' …)
    for (const m of t.matchAll(/\.rpc(?:\s+as\s+[^)]*\))?\(\s*['"`](\w+)['"`]/g)) {
      const fn = m[1].toLowerCase();
      if (!clientRpc.has(fn)) clientRpc.set(fn, []);
      clientRpc.get(fn).push(`${f}:${lineOf(t, m.index)}`);
    }
  }

  // Files that call RPCs through casts/wrappers: any string literal naming a known function counts as a use.
  for (const f of [...SRC, ...FUNCS]) {
    const t = repo.read(f);
    if (!/\.rpc\b/.test(t)) continue;
    for (const m of t.matchAll(/['"`](\w+)['"`]/g)) {
      const fn = m[1].toLowerCase();
      if (defs.has(fn) && !clientRpc.has(fn)) clientRpc.set(fn, [`${f}:${lineOf(t, m.index)}`]);
    }
  }

  const readable = (table) => [...(policies.get(table)?.values() ?? [])].some((c) => c === 'SELECT' || c === 'ALL');
  const rpcOnlyTables = [...rls].filter((t) => !readable(t)).sort();
  const calledButMissing = [...clientRpc.entries()].filter(([fn]) => !defs.has(fn)).map(([fn, w]) => ({ fn, where: w[0] }));
  const calledButRevoked = [...clientRpc.entries()]
    .filter(([fn, w]) => revoked.get(fn) === true && w.some((x) => x.startsWith('src/')))
    .map(([fn, w]) => ({ fn, where: w.find((x) => x.startsWith('src/')) }));
  const unwired = [...defs.entries()]
    .filter(([fn, d]) => !d.trigger && !clientRpc.has(fn) && (sqlRefs.get(fn) ?? 0) === 0)
    .map(([fn, d]) => ({ fn, file: d.file })).sort((a, b) => a.fn.localeCompare(b.fn));
  return { rlsTables: rls.size, rpcOnlyTables, functions: defs.size, clientRpcs: clientRpc.size, calledButMissing, calledButRevoked, unwired };
}

// ── Report ─────────────────────────────────────────────────────────────────────────────
function build() {
  return { date: todayBerlin(), head: repo.rev, algorithms: algorithmChecks(), navigation: navigation(), data: dataBlockers() };
}

const list = (items, fmt, max = 25) =>
  items.length ? `${items.slice(0, max).map((x) => `- ${fmt(x)}`).join('\n')}${items.length > max ? `\n- … und ${items.length - max} weitere` : ''}` : '- keine';

function markdown(r) {
  const a = r.algorithms;
  const bad = a.filter((x) => x.status !== 'ok').length;
  const n = r.navigation;
  const d = r.data;
  const icon = (s) => (s === 'ok' ? '✅' : s === 'abweichend' ? '⚠️' : '❓');
  return [
    `Stand ${r.date} · HEAD \`${r.head}\``,
    '',
    `**Kurzfassung:** ${bad ? `⚠️ ${bad} Algorithmus-Wert(e) prüfen` : '✅ Algorithmen wie dokumentiert'} · ${n.broken.length ? `⚠️ ${n.broken.length} kaputte Link-Ziele` : '✅ keine kaputten Links'} · ${d.calledButMissing.length + d.calledButRevoked.length ? `⚠️ ${d.calledButMissing.length + d.calledButRevoked.length} RPC-Blocker` : '✅ keine RPC-Blocker'}`,
    '',
    '## 1. Algorithmen & Schwellwerte',
    '| Regel | Soll | Ist | Status | Quelle |', '|---|---|---|---|---|',
    ...a.map((x) => `| ${x.name} | ${x.expected} | ${x.found ?? '–'} | ${icon(x.status)} ${x.status} | ${x.where ? `\`${x.where}\`` : '–'} |`),
    '',
    '## 2. Dead Ends & Medienbrüche',
    `${n.routes} Routen, ${n.links} interne Links/Navigationen geprüft.`,
    '',
    `**Kaputte Ziele (keine passende Route → landet auf 404):** ${n.broken.length}`,
    list(n.broken, (x) => `\`${x.raw}\` in \`${x.where}\``),
    '',
    `**Routen ohne Link in der App** (nur per Push, Deep Link oder Tippen der URL erreichbar – oft gewollt): ${n.orphans.length}`,
    list(n.orphans, (x) => `\`${x}\``, 40),
    '',
    `**Web ↔ App:** ${n.nativeBranches.length} Dateien verzweigen mit \`isNativeApp()\`; immer offene Web-Pfade: ${n.open.map((p) => `\`${p}\``).join(', ')}`,
    n.openWithoutRoute.length ? `⚠️ Offene Pfade ohne Route: ${n.openWithoutRoute.join(', ')}` : '✅ Alle offenen Pfade haben eine Route.',
    `**Links auf Website-/Business-Seiten außerhalb von Website/FFB** (in der iOS-App Apple 3.1.3 prüfen): ${n.webLinksInApp.length}`,
    list(n.webLinksInApp, (x) => `\`${x.raw}\` in \`${x.where}\``),
    '',
    '## 3. Daten-Blocker (RLS / Blind Spots)',
    `${d.rlsTables} Tabellen mit RLS, ${d.functions} SQL-Funktionen, ${d.clientRpcs} RPCs aus App/Edge Functions aufgerufen.`,
    '',
    `**RLS ohne SELECT-Policy** – nur per RPC/Service-Role lesbar. Für Agents/Analytics ein Blind Spot, meist gewollt (Datenschutz): ${d.rpcOnlyTables.length}`,
    list(d.rpcOnlyTables, (x) => `\`${x}\``, 60),
    '',
    `**RPC aufgerufen, aber in keiner Migration im Repo definiert** (nur in Lovable angelegt oder Tippfehler): ${d.calledButMissing.length}`,
    list(d.calledButMissing, (x) => `\`${x.fn}\` – \`${x.where}\``),
    '',
    `**RPC aus der App aufgerufen, aber EXECUTE für Nutzer entzogen:** ${d.calledButRevoked.length}`,
    list(d.calledButRevoked, (x) => `\`${x.fn}\` – \`${x.where}\``),
    '',
    `<details><summary>Funktionen ohne Aufrufer (kein RPC aus App/Edge Function, kein Trigger, nirgends in SQL benutzt): ${d.unwired.length}</summary>\n`,
    list(d.unwired, (x) => `\`${x.fn}\` (${x.file})`, 80),
    '\n</details>',
    '',
    '_Statische Analyse des Repos – keine Datenbank-Abfrage. Werte, die Lovable direkt in der Datenbank geändert hat, erscheinen hier nicht._',
  ].join('\n');
}

async function publish(r) {
  const gh = github();
  if (!gh) { console.error('Kein GITHUB_TOKEN/GITHUB_REPOSITORY – nur Ausgabe.'); return; }
  await gh.ensureLabel(LABEL, '7c3aed', 'Täglicher Audit: Algorithmen, Flows, Daten-Blocker (automatisch)');
  const title = `[Audit Daily] Algorithmen, Flows & Daten-Blocker – ${r.date}`;
  const open = await gh.openIssues(LABEL);
  const existing = open.find((i) => i.title === title);
  const body = clip(markdown(r));
  if (existing) await gh.updateIssue(existing.number, { body });
  else await gh.createIssue(title, body, [LABEL]);
  for (const i of open) if (i.title !== title) await gh.updateIssue(i.number, { state: 'closed', state_reason: 'completed' });
  console.error(`Issue ${existing ? 'aktualisiert' : 'erstellt'}: ${title}`);
}

const report = build();
console.log(args.json ? JSON.stringify(report, null, 2) : markdown(report));
if (args.publish) await publish(report);
