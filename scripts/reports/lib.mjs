// Shared helpers for the daily report scripts (no dependencies, Node ≥ 20).
// Reads the repo through git so a script can scan HEAD and an older revision the same way.
import { execFileSync } from 'node:child_process';

export const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });

/** A view of the repo at a revision: list files under some folders and read them. */
export function repoAt(rev = 'HEAD') {
  const cache = new Map();
  return {
    rev,
    files(...dirs) {
      try {
        return git('ls-tree', '-r', '--name-only', rev, '--', ...dirs).split('\n').filter(Boolean);
      } catch {
        return [];
      }
    },
    read(path) {
      if (!cache.has(path)) {
        let text = '';
        try { text = git('show', `${rev}:${path}`); } catch { text = ''; }
        cache.set(path, text);
      }
      return cache.get(path);
    },
  };
}

/** Newest commit at least `hours` old (null if the history is shorter). */
export function revBefore(hours) {
  try {
    const rev = git('rev-list', '-1', `--before=${hours} hours ago`, 'HEAD').trim();
    return rev || null;
  } catch {
    return null;
  }
}

export function commitsSince(hours) {
  try {
    return git('log', `--since=${hours} hours ago`, '--pretty=format:%h\t%an\t%ad\t%s', '--date=format:%Y-%m-%d %H:%M')
      .split('\n').filter(Boolean)
      .map((l) => { const [sha, author, date, ...rest] = l.split('\t'); return { sha, author, date, subject: rest.join('\t') }; });
  } catch {
    return [];
  }
}

/** Line number (1-based) of a character offset. */
export const lineOf = (text, index) => text.slice(0, index).split('\n').length;

export const args = (() => {
  const out = {};
  for (const a of process.argv.slice(2)) {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    if (m) out[m[1]] = m[2] ?? true;
  }
  return out;
})();

export const todayBerlin = (d = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

// ── GitHub (only used with GITHUB_TOKEN; without it the scripts just print) ──────────────
export function github() {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) return null;
  const base = `${process.env.GITHUB_API_URL || 'https://api.github.com'}/repos/${repo}`;
  const call = async (method, path, body) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok && res.status !== 422) throw new Error(`GitHub ${method} ${path}: ${res.status} ${await res.text()}`);
    return res.status === 204 ? null : res.json().catch(() => null);
  };
  return {
    async ensureLabel(name, color, description) {
      await call('POST', '/labels', { name, color, description }); // 422 = exists
    },
    async openIssues(label) {
      return (await call('GET', `/issues?state=open&labels=${encodeURIComponent(label)}&per_page=50`)) ?? [];
    },
    async createIssue(title, body, labels) {
      return call('POST', '/issues', { title, body, labels });
    },
    async updateIssue(number, patch) {
      return call('PATCH', `/issues/${number}`, patch);
    },
    async comment(number, body) {
      return call('POST', `/issues/${number}/comments`, { body });
    },
  };
}

/** GitHub caps issue bodies at 65 536 characters. */
export const clip = (md, max = 60000) => (md.length > max ? `${md.slice(0, max)}\n\n… (gekürzt)` : md);
