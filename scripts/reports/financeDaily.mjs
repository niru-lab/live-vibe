#!/usr/bin/env node
// Feyrn Finance Daily – static cost scan of the repo (no AI, no external APIs except GitHub issues).
//
//   node scripts/reports/financeDaily.mjs                 → Markdown to stdout (dry run)
//   node scripts/reports/financeDaily.mjs --json          → JSON to stdout (dry run)
//   node scripts/reports/financeDaily.mjs --slot=evening  → 23:00 report (issue create/update)
//   node scripts/reports/financeDaily.mjs --slot=morning  → 08:00 pro/contra comment
//   --publish  writes to GitHub (needs GITHUB_TOKEN + GITHUB_REPOSITORY), never changes code.
import { args, clip, commitsSince, git, github, lineOf, repoAt, revBefore, todayBerlin } from './lib.mjs';

const LABEL = 'finance-daily';
const KNOWN_HOSTS = /(supabase\.(co|in)|feyrn\.de|lovable\.(app|dev)|localhost|127\.0\.0\.1|example\.(com|org)|w3\.org|schema\.org|apple\.com\/(app|legal)|github\.com|googleapis\.com\/css|fonts\.(googleapis|gstatic)\.com)/i;

// ── 1. Scan one revision for cost drivers ─────────────────────────────────────────────
function scan(repo) {
  const code = repo.files('src', 'supabase/functions').filter((f) => /\.(t|j)sx?$/.test(f) && !f.includes('__tests__') && !f.includes('integrations/supabase/types'));
  const migrations = [...repo.files('drizzle/migrations'), ...repo.files('supabase/migrations')].filter((f) => f.endsWith('.sql'));
  const m = {
    mapboxMaps: [], mapboxApiCalls: [], edgeFunctions: [], stripeHooks: [], externalHosts: new Map(),
    polling: [], realtimeChannels: [], storageBuckets: new Map(), cronJobs: new Map(), migrations: migrations.length,
  };

  for (const f of code) {
    const t = repo.read(f);
    for (const x of t.matchAll(/new\s+mapboxgl\.Map\s*\(/g)) m.mapboxMaps.push(`${f}:${lineOf(t, x.index)}`);
    if (/from ['"]react-map-gl/.test(t)) for (const x of t.matchAll(/<Map\b/g)) m.mapboxMaps.push(`${f}:${lineOf(t, x.index)}`);
    for (const x of t.matchAll(/api\.mapbox\.com\/([a-z-]+)/g)) m.mapboxApiCalls.push(`${f}:${lineOf(t, x.index)} (${x[1]})`);
    if (/stripe/i.test(t) && f.startsWith('supabase/functions/')) {
      const n = (t.match(/stripe\.[a-zA-Z]+\.[a-zA-Z]+\(/g) || []).length + (t.match(/constructEvent(Async)?\(/g) || []).length;
      if (n) m.stripeHooks.push(`${f} (${n} Stripe-Aufrufe)`);
    }
    for (const x of t.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})(\/[^\s'"`)]*)?/gi)) {
      const host = x[1].toLowerCase();
      if (KNOWN_HOSTS.test(host + (x[2] || ''))) continue;
      if (!m.externalHosts.has(host)) m.externalHosts.set(host, []);
      m.externalHosts.get(host).push(`${f}:${lineOf(t, x.index)}`);
    }
    for (const x of t.matchAll(/refetchInterval\s*:\s*([0-9_]+(?:\s*\*\s*[0-9_]+)*)/g)) {
      // eslint-disable-next-line no-new-func
      const ms = Number(new Function(`return ${x[1].replace(/_/g, '')}`)());
      m.polling.push({ where: `${f}:${lineOf(t, x.index)}`, ms });
    }
    for (const x of t.matchAll(/\.channel\(\s*[`'"]([^`'"]+)/g)) m.realtimeChannels.push(`${f}:${lineOf(t, x.index)} (${x[1]})`);
    for (const x of t.matchAll(/storage\s*\.\s*from\(\s*['"`]([a-z0-9_-]+)['"`]/g)) m.storageBuckets.set(x[1], (m.storageBuckets.get(x[1]) || 0) + 1);
  }
  m.edgeFunctions = [...new Set(repo.files('supabase/functions').map((f) => f.split('/')[2]).filter((d) => d && !d.startsWith('_') && !d.includes('.')))];

  for (const f of migrations.sort()) {
    const t = repo.read(f);
    for (const x of t.matchAll(/cron\.schedule\(\s*'([^']+)'\s*,\s*'([^']+)'/g)) m.cronJobs.set(x[1], x[2]);
    for (const x of t.matchAll(/cron\.unschedule\(\s*'([^']+)'\s*\)/g)) if (!t.includes(`cron.schedule('${x[1]}'`)) m.cronJobs.delete(x[1]);
    for (const x of t.matchAll(/insert\s+into\s+storage\.buckets[^;]*?values\s*\(\s*'([^']+)'/gis)) m.storageBuckets.set(x[1], m.storageBuckets.get(x[1]) || 0);
  }

  return {
    mapboxMaps: m.mapboxMaps,
    mapboxApiCalls: m.mapboxApiCalls,
    edgeFunctions: m.edgeFunctions.sort(),
    stripeHooks: m.stripeHooks,
    externalHosts: Object.fromEntries([...m.externalHosts.entries()].sort()),
    polling: m.polling.sort((a, b) => a.ms - b.ms),
    realtimeChannels: m.realtimeChannels,
    storageBuckets: Object.fromEntries([...m.storageBuckets.entries()].sort()),
    cronJobs: Object.fromEntries([...m.cronJobs.entries()].sort()),
    migrations: m.migrations,
  };
}

// Rough cost weight per driver (relative, not euros): what grows the monthly bill when it grows.
const WEIGHTS = {
  mapboxMaps: 3, mapboxApiCalls: 2, edgeFunctions: 1, stripeHooks: 0.5, externalHosts: 2,
  pollingPerMinute: 0.5, realtimeChannels: 1, storageBuckets: 2, cronRunsPerHour: 0.05,
};

const cronRunsPerHour = (expr) => {
  const [min = '*', hour = '*'] = expr.trim().split(/\s+/);
  if (/^\d+\s*seconds?$/.test(expr)) return 3600 / parseInt(expr, 10);
  const perHourMin = min === '*' ? 60 : min.startsWith('*/') ? 60 / Number(min.slice(2)) : min.split(',').length;
  const hours = hour === '*' ? 24 : hour.startsWith('*/') ? 24 / Number(hour.slice(2)) : hour.split(',').length;
  return (perHourMin * hours) / 24;
};

function metrics(s) {
  const pollingPerMinute = s.polling.reduce((sum, p) => sum + (p.ms > 0 ? 60000 / p.ms : 0), 0);
  const cron = Object.values(s.cronJobs).reduce((sum, e) => sum + cronRunsPerHour(e), 0);
  const values = {
    mapboxMaps: s.mapboxMaps.length,
    mapboxApiCalls: s.mapboxApiCalls.length,
    edgeFunctions: s.edgeFunctions.length,
    stripeHooks: s.stripeHooks.length,
    externalHosts: Object.keys(s.externalHosts).length,
    pollingPerMinute: Math.round(pollingPerMinute * 10) / 10,
    realtimeChannels: s.realtimeChannels.length,
    storageBuckets: Object.keys(s.storageBuckets).length,
    cronRunsPerHour: Math.round(cron * 10) / 10,
    migrations: s.migrations,
  };
  const score = Object.entries(WEIGHTS).reduce((sum, [k, w]) => sum + (values[k] || 0) * w, 0);
  return { values, score: Math.round(score * 10) / 10 };
}

// ── 2. Efficiency suggestions (rule based, each with pro/contra) ──────────────────────
function suggestions(s, today, before) {
  const out = [];
  const fast = s.polling.filter((p) => p.ms > 0 && p.ms < 30000);
  if (fast.length) out.push({
    id: 'polling', title: `${fast.length}× Polling unter 30 s`, detail: fast.map((p) => `${p.where} (${p.ms / 1000} s)`).join(', '),
    action: 'Intervall auf ≥ 60 s setzen oder nur bei sichtbarem Tab pollen (refetchIntervalInBackground: false).',
    pro: 'Weniger Datenbank-Anfragen pro aktivem Nutzer → geringere Supabase-Last.', contra: 'Live-Daten (z. B. Wallet, Live-Screen) aktualisieren sich langsamer.',
  });
  const crons = Object.entries(s.cronJobs).filter(([, e]) => cronRunsPerHour(e) >= 4);
  if (crons.length) out.push({
    id: 'cron', title: `${crons.length} Cron-Jobs laufen ≥ 4×/Stunde`, detail: crons.map(([n, e]) => `${n} (${e})`).join(', '),
    action: 'Prüfen, ob jeder Job früh abbricht, wenn nichts zu tun ist (z. B. „only when pending work“), sonst Takt verringern.',
    pro: 'Weniger Datenbank-Zeit, auch nachts.', contra: 'Erinnerungen/Push gehen bis zu einige Minuten später raus.',
  });
  if (s.mapboxMaps.length > 2) out.push({
    id: 'mapbox', title: `${s.mapboxMaps.length} Stellen erzeugen eine Mapbox-Karte`, detail: s.mapboxMaps.join(', '),
    action: 'Karten nur laden, wenn sichtbar (lazy), und für kleine Vorschauen ein statisches Bild statt einer interaktiven Karte nutzen.',
    pro: 'Jede geladene Karte zählt als Map-Load bei Mapbox → weniger Loads, weniger Kosten über dem Freikontingent.', contra: 'Vorschauen sind nicht mehr interaktiv.',
  });
  const newHosts = Object.keys(s.externalHosts).filter((h) => !(before && before.externalHosts[h]));
  if (before && newHosts.length) out.push({
    id: 'hosts', title: `Neue externe Dienste: ${newHosts.join(', ')}`, detail: newHosts.map((h) => `${h}: ${s.externalHosts[h].slice(0, 3).join(', ')}`).join(' · '),
    action: 'Kosten/Freikontingent des Dienstes prüfen und im Datenschutz erwähnen, falls Nutzerdaten fließen.',
    pro: 'Keine Überraschung auf der Rechnung, DSGVO bleibt sauber.', contra: 'Kurzer Prüfaufwand.',
  });
  const addedFns = before ? s.edgeFunctions.filter((f) => !before.edgeFunctions.includes(f)) : [];
  if (addedFns.length) out.push({
    id: 'functions', title: `Neue Edge Functions: ${addedFns.join(', ')}`, detail: 'Edge Functions kosten pro Aufruf.',
    action: 'Prüfen, ob die Funktion per Cron/Trigger häufig läuft; Aufrufe bündeln.',
    pro: 'Planbare Function-Aufrufe.', contra: 'Bündeln kann Antworten verzögern.',
  });
  const testFns = s.edgeFunctions.filter((f) => /test|seed|preview/i.test(f));
  if (testFns.length) out.push({
    id: 'testfns', title: `Test-/Vorschau-Functions deployt: ${testFns.join(', ')}`, detail: 'Werden in Produktion selten gebraucht.',
    action: 'In Produktion nicht deployen oder per Secret absichern.',
    pro: 'Kleinere Angriffsfläche, keine unnötigen Aufrufe.', contra: 'Testdaten müssen anders erzeugt werden.',
  });
  if (today.values.realtimeChannels > 3) out.push({
    id: 'realtime', title: `${today.values.realtimeChannels} Realtime-Channels`, detail: s.realtimeChannels.join(', '),
    action: 'Channels nur auf den Screens öffnen, die sie brauchen, und beim Verlassen schließen.',
    pro: 'Weniger gleichzeitige Verbindungen (Supabase-Limit je Plan).', contra: 'Wechsel zwischen Screens lädt einmal neu.',
  });
  return out;
}

// ── 3. Report ─────────────────────────────────────────────────────────────────────────
const LABELS = {
  mapboxMaps: 'Mapbox-Karten (Instanzen)', mapboxApiCalls: 'Mapbox-API-Aufrufe im Code', edgeFunctions: 'Edge Functions',
  stripeHooks: 'Stripe-Functions', externalHosts: 'Externe Dienste (Hosts)', pollingPerMinute: 'Polling-Abfragen/Min. pro Nutzer',
  realtimeChannels: 'Realtime-Channels', storageBuckets: 'Storage-Buckets', cronRunsPerHour: 'Cron-Läufe/Stunde', migrations: 'Migrationen',
};

function build() {
  const head = repoAt(git('rev-parse', '--short', 'HEAD').trim());
  const baseRev = revBefore(24);
  const scanToday = scan(head);
  const scanBefore = baseRev ? scan(repoAt(baseRev)) : null;
  const today = metrics(scanToday);
  const before = scanBefore ? metrics(scanBefore) : null;
  const delta = before ? Math.round((today.score - before.score) * 10) / 10 : 0;
  const verdict = !before || delta === 0 ? 'KOSTEN BLEIBEN GLEICH' : delta > 0 ? 'KOSTEN STEIGEN' : 'KOSTEN SINKEN';
  const commits = commitsSince(24);
  const newMigrations = before ? today.values.migrations - before.values.migrations : 0;
  return {
    date: todayBerlin(), head: head.rev, baseline: baseRev, verdict, delta, commits, newMigrations,
    metrics: today.values, metricsBefore: before?.values ?? null, score: today.score, scoreBefore: before?.score ?? null,
    scan: scanToday, suggestions: suggestions(scanToday, today, scanBefore),
  };
}

const icon = (v) => (v === 'KOSTEN STEIGEN' ? '🔴' : v === 'KOSTEN SINKEN' ? '🟢' : '🟡');

function eveningMarkdown(r) {
  const rows = Object.keys(LABELS).map((k) => {
    const b = r.metricsBefore?.[k];
    const d = b == null ? '' : r.metrics[k] - b;
    return `| ${LABELS[k]} | ${b ?? '–'} | ${r.metrics[k]} | ${d === '' || d === 0 ? '±0' : d > 0 ? `+${Math.round(d * 10) / 10}` : Math.round(d * 10) / 10} |`;
  });
  return [
    `## ${icon(r.verdict)} ${r.verdict}`,
    `Stand ${r.date} · HEAD \`${r.head}\`${r.baseline ? ` · verglichen mit \`${r.baseline.slice(0, 7)}\` (vor 24 h)` : ' · kein Vergleichsstand'} · Kosten-Index ${r.scoreBefore ?? '–'} → ${r.score}`,
    '',
    `### Commits der letzten 24 h (${r.commits.length})`,
    r.commits.length ? r.commits.map((c) => `- \`${c.sha}\` ${c.subject} (${c.date})`).join('\n') : '- keine',
    r.newMigrations ? `\n**${r.newMigrations} neue Migrationsdatei(en)** (inkl. Lovable-Bestätigungen) – prüfen, ob alle eingespielt sind.` : '',
    '',
    '### Kostentreiber',
    '| Treiber | Vortag | Heute | Δ |', '|---|---|---|---|', ...rows,
    '',
    '<details><summary>Details</summary>\n',
    `- Edge Functions: ${r.scan.edgeFunctions.join(', ') || '–'}`,
    `- Externe Dienste: ${Object.keys(r.scan.externalHosts).join(', ') || '–'}`,
    `- Storage-Buckets: ${Object.keys(r.scan.storageBuckets).join(', ') || '–'}`,
    `- Cron-Jobs: ${Object.entries(r.scan.cronJobs).map(([n, e]) => `${n} (${e})`).join(', ') || '–'}`,
    `- Polling: ${r.scan.polling.map((p) => `${p.where} ${p.ms / 1000}s`).join(', ') || '–'}`,
    '\n</details>',
    '',
    '### Effizienzvorschläge',
    r.suggestions.length ? r.suggestions.map((s, i) => `${i + 1}. **${s.title}** – ${s.action}\n   <sub>${s.detail}</sub>`).join('\n') : '- Keine – alles im grünen Bereich.',
    '',
    '_Statische Code-Analyse (kein Zugriff auf echte Rechnungen). Der Index ist relativ: er zeigt die Richtung, nicht Euro._',
  ].join('\n');
}

function morningMarkdown(r) {
  return [
    `## 08:00 Bewertung · ${r.date}`,
    r.suggestions.length
      ? r.suggestions.map((s, i) => `**${i + 1}. ${s.title}**\n- Maßnahme: ${s.action}\n- ✅ Pro: ${s.pro}\n- ⚠️ Contra: ${s.contra}`).join('\n\n')
      : 'Keine offenen Vorschläge.',
    '',
    '> ⏸️ **Wartet auf Owner-OK – keine automatische Code-Änderung.** Antworte hier mit „OK 1, 3“, dann wird es umgesetzt.',
  ].join('\n');
}

async function publish(r, slot) {
  const gh = github();
  if (!gh) { console.error('Kein GITHUB_TOKEN/GITHUB_REPOSITORY – nur Ausgabe.'); return; }
  await gh.ensureLabel(LABEL, 'f59e0b', 'Täglicher Kosten-Report (automatisch)');
  const title = `[Finance 23:00] Tagesreport & Effizienzvorschläge – ${r.date}`;
  const open = await gh.openIssues(LABEL);
  if (slot === 'evening') {
    const existing = open.find((i) => i.title === title);
    const body = clip(eveningMarkdown(r));
    if (existing) await gh.updateIssue(existing.number, { body });
    else await gh.createIssue(title, body, [LABEL]);
    // Older daily reports are closed so only the current one stays open.
    for (const i of open) if (i.title !== title) await gh.updateIssue(i.number, { state: 'closed', state_reason: 'completed' });
    console.error(`Issue ${existing ? 'aktualisiert' : 'erstellt'}: ${title}`);
  } else {
    const target = open.sort((a, b) => b.number - a.number)[0];
    if (!target) { const created = await gh.createIssue(title, clip(eveningMarkdown(r)), [LABEL]); await gh.comment(created.number, morningMarkdown(r)); }
    else await gh.comment(target.number, morningMarkdown(r));
    console.error('08:00-Bewertung kommentiert.');
  }
}

const slot = args.slot === 'morning' || args.slot === 'evening' ? args.slot : new Date().getUTCHours() < 15 ? 'morning' : 'evening';
const report = build();
if (args.json) console.log(JSON.stringify({ slot, ...report }, null, 2));
else console.log(slot === 'morning' ? `${eveningMarkdown(report)}\n\n---\n\n${morningMarkdown(report)}` : eveningMarkdown(report));
if (args.publish) await publish(report, slot);
