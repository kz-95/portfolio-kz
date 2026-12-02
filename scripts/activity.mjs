#!/usr/bin/env node
/* activity.mjs - daily commit activity for the ZEN panel.

   Counts commits per day over the last `days` days across the personal
   account's repositories and the work organisation's repositories, and lists
   the most recently active projects named in activity.config.json.

   Privacy: only repositories named in the config appear by name. Every other
   repository (private personal ones, and all work repositories) only adds to
   the day counts. Commit messages, file names and authors are never read
   into the output.

   Tokens (all optional, read from the environment):
     GH_PUBLIC_TOKEN    any token; reads public repositories only
     GH_PERSONAL_TOKEN  read-only fine-grained token owned by the personal account
     GH_WORK_TOKEN      read-only fine-grained token for the work organisation
   Without the last two, only public personal repositories are counted.

   Usage: node scripts/activity.mjs [out.json]   (stdout when no path) */

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const API = 'https://api.github.com';

/* "YYYY-MM-DD" of an instant in the configured fixed offset (MYT has no DST) */
export function localDay(iso, offsetHours) {
  return new Date(Date.parse(iso) + offsetHours * 3600e3).toISOString().slice(0, 10);
}

export function makeClient(token, fetchImpl = fetch) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'portfolio-activity' };
  if (token) headers.Authorization = `Bearer ${token}`;
  /* all pages of a list endpoint; null when the resource is missing or empty */
  return async function list(route) {
    const out = [];
    for (let page = 1; page <= 30; page++) {
      const sep = route.includes('?') ? '&' : '?';
      const res = await fetchImpl(`${API}${route}${sep}per_page=100&page=${page}`, { headers });
      if (res.status === 404 || res.status === 409) return page === 1 ? null : out;
      if (!res.ok) throw new Error(`${res.status} ${route}`);
      const items = await res.json();
      out.push(...items);
      if (items.length < 100) break;
    }
    return out;
  };
}

export async function buildActivity({ config, now = new Date(), clients }) {
  const { days, timezoneOffsetHours: tz, personalOwner, workOrg } = config;
  const today = localDay(now.toISOString(), tz);
  const startMs = Date.parse(today + 'T00:00:00Z') - (days - 1) * 86400e3;
  const start = new Date(startMs).toISOString().slice(0, 10);
  const since = new Date(startMs - tz * 3600e3).toISOString();
  const counts = new Array(days).fill(0);
  const totals = { commits: 0, personal: 0, work: 0 };
  const perRepo = new Map();
  const warnings = [];

  /* which repositories each client can see */
  const sources = [];
  if (clients.personal) sources.push({ kind: 'personal', list: clients.personal, route: '/user/repos?affiliation=owner&visibility=all' });
  else if (clients.public) sources.push({ kind: 'personal', list: clients.public, route: `/users/${personalOwner}/repos?type=owner` });
  if (clients.work && workOrg) sources.push({ kind: 'work', list: clients.work, route: `/orgs/${workOrg}/repos?type=all` });

  for (const src of sources) {
    const repos = (await src.list(src.route)) || [];
    for (const repo of repos) {
      /* forks carry upstream history that is not this person's work */
      if (repo.fork || !repo.pushed_at || repo.pushed_at < since) continue;
      if (src.kind === 'personal' && repo.owner?.login?.toLowerCase() !== personalOwner.toLowerCase()) continue;
      let commits;
      try {
        commits = await src.list(`/repos/${repo.full_name}/commits?since=${encodeURIComponent(since)}`);
      } catch (err) {
        warnings.push(`${src.kind}: ${err.message.replace(/\/repos\/[^/]+\/[^/?]+/, '/repos/<repo>')}`);
        continue;
      }
      if (!commits) continue;
      const seen = new Set();
      let n = 0, last = null;
      for (const c of commits) {
        if (seen.has(c.sha)) continue;
        seen.add(c.sha);
        const when = c.commit?.author?.date || c.commit?.committer?.date;
        if (!when) continue;
        const day = localDay(when, tz);
        const i = Math.round((Date.parse(day + 'T00:00:00Z') - startMs) / 86400e3);
        if (i < 0 || i >= days) continue;
        counts[i]++;
        n++;
        if (!last || day > last) last = day;
      }
      if (!n) continue;
      totals.commits += n;
      totals[src.kind] += n;
      perRepo.set(repo.full_name, { kind: src.kind, n, last });
    }
  }

  /* named projects only, most recent first */
  const recent = [];
  for (const [full, meta] of Object.entries(config.projects || {})) {
    const hit = [...perRepo.entries()].find(([k]) => k.toLowerCase() === full.toLowerCase());
    if (!hit) continue;
    recent.push({ name: meta.name, short: meta.short, glyph: meta.glyph, last: hit[1].last, commits: hit[1].n });
  }
  recent.sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : b.commits - a.commits));

  let work = null;
  if (totals.work > 0) {
    const last = [...perRepo.values()].filter((r) => r.kind === 'work').map((r) => r.last).sort().pop();
    work = { name: config.work.name, short: config.work.short, last, commits: totals.work };
  }

  return {
    version: 1,
    generated: now.toISOString(),
    start,
    days,
    counts,
    totals,
    sources: { personal: clients.personal ? 'all' : 'public', work: !!clients.work },
    recent: recent.slice(0, 6),
    work,
    warnings,
  };
}

async function main() {
  const config = JSON.parse(await readFile(path.join(here, 'activity.config.json'), 'utf8'));
  const env = process.env;
  const clients = {
    public: makeClient(env.GH_PUBLIC_TOKEN || ''),
    personal: env.GH_PERSONAL_TOKEN ? makeClient(env.GH_PERSONAL_TOKEN) : null,
    work: env.GH_WORK_TOKEN ? makeClient(env.GH_WORK_TOKEN) : null,
  };
  const data = await buildActivity({ config, clients });
  const json = JSON.stringify(data, null, 1) + '\n';
  const out = process.argv[2];
  if (out) await writeFile(out, json);
  else process.stdout.write(json);
  console.error(`activity: ${data.totals.commits} commits (${data.totals.personal} personal, ${data.totals.work} work), ` +
    `sources ${JSON.stringify(data.sources)}, ${data.recent.length} named projects, ${data.warnings.length} warnings`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
