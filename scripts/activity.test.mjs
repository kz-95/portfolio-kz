/* node --test scripts/activity.test.mjs : checks activity.mjs against a fake GitHub API */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildActivity, makeClient, localDay } from './activity.mjs';

const config = {
  days: 7,
  timezoneOffsetHours: 8,
  personalOwner: 'kz-95',
  workOrg: 'work-org',
  work: { name: 'Business systems', short: 'SYSTEMS' },
  projects: {
    'kz-95/public-app': { name: 'Public App', short: 'PUBLIC', glyph: 'PA' },
    'kz-95/named-private': { name: 'Named Private', short: 'NAMED', glyph: 'NP' },
  },
};
const now = new Date('2026-12-02T10:00:00Z'); /* 18:00 in MYT, so "today" is 2026-12-02 */

/* fake fetch: route -> array; pages of 100 */
function fakeFetch(routes) {
  const calls = [];
  const impl = async (url) => {
    const u = new URL(url);
    const page = Number(u.searchParams.get('page'));
    u.searchParams.delete('page');
    u.searchParams.delete('per_page');
    const key = decodeURIComponent(u.pathname + (u.search ? u.search : ''));
    calls.push(key);
    const hit = Object.entries(routes).find(([k]) => key.startsWith(k));
    if (!hit) return { ok: false, status: 404, json: async () => ({}) };
    const [, val] = hit;
    if (typeof val === 'number') return { ok: false, status: val, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => val.slice((page - 1) * 100, page * 100) };
  };
  impl.calls = calls;
  return impl;
}
const commit = (sha, date) => ({ sha, commit: { author: { date } } });
const repo = (full, extra = {}) => ({ full_name: full, owner: { login: full.split('/')[0] }, fork: false, pushed_at: '2026-12-01T00:00:00Z', ...extra });

test('localDay uses the fixed offset', () => {
  assert.equal(localDay('2026-12-01T16:30:00Z', 8), '2026-12-02');
  assert.equal(localDay('2026-12-01T15:59:00Z', 8), '2026-12-01');
});

test('counts personal and work commits, names only configured repos', async () => {
  const many = Array.from({ length: 150 }, (_, i) => commit('p' + i, '2026-12-01T03:00:00Z'));
  const personal = makeClient('tok', fakeFetch({
    '/user/repos': [
      repo('kz-95/public-app'),
      repo('kz-95/named-private', { private: true }),
      repo('kz-95/secret-thing', { private: true }),
      repo('kz-95/a-fork', { fork: true }),
      repo('kz-95/stale', { pushed_at: '2026-01-01T00:00:00Z' }),
      repo('someone/collab'),
    ],
    '/repos/kz-95/public-app/commits': many,
    '/repos/kz-95/named-private/commits': [commit('n1', '2026-11-28T02:00:00Z'), commit('n1', '2026-11-28T02:00:00Z')],
    '/repos/kz-95/secret-thing/commits': [commit('s1', '2026-12-02T01:00:00Z')],
    '/repos/kz-95/a-fork/commits': [commit('f1', '2026-12-02T01:00:00Z')],
  }));
  const work = makeClient('tok', fakeFetch({
    '/orgs/work-org/repos': [repo('work-org/erp'), repo('work-org/empty')],
    '/repos/work-org/erp/commits': [commit('w1', '2026-12-02T09:00:00Z'), commit('w2', '2026-11-26T20:00:00Z')],
    '/repos/work-org/empty/commits': 409,
  }));
  const out = await buildActivity({ config, now, clients: { personal, work } });

  assert.equal(out.start, '2026-11-26');
  assert.equal(out.counts.length, 7);
  /* 150 on 12-01 (paged), 1 private on 12-02, 1 work on 12-02, 1 work at 11-27 04:00 MYT, 1 named on 11-28 (dup sha once) */
  assert.deepEqual(out.counts, [0, 1, 1, 0, 0, 150, 2]);
  assert.deepEqual(out.totals, { commits: 154, personal: 152, work: 2 });
  assert.deepEqual(out.recent.map((r) => r.name), ['Public App', 'Named Private']);
  assert.equal(out.recent[0].last, '2026-12-01');
  assert.deepEqual(out.work, { name: 'Business systems', short: 'SYSTEMS', last: '2026-12-02', commits: 2 });
  assert.deepEqual(out.sources, { personal: 'all', work: true });
  /* nothing private or work-side is named anywhere in the output */
  const json = JSON.stringify(out);
  for (const hidden of ['secret-thing', 'erp', 'work-org', 'a-fork', 'collab']) assert.ok(!json.includes(hidden), hidden);
});

test('public-only mode reads the public repo list and skips work', async () => {
  const pub = makeClient('', fakeFetch({
    '/users/kz-95/repos': [repo('kz-95/public-app')],
    '/repos/kz-95/public-app/commits': [commit('a', '2026-12-02T00:30:00Z')],
  }));
  const out = await buildActivity({ config, now, clients: { public: pub } });
  assert.deepEqual(out.sources, { personal: 'public', work: false });
  assert.equal(out.totals.commits, 1);
  assert.equal(out.work, null);
});

test('a repo that errors is skipped without leaking its name', async () => {
  const personal = makeClient('tok', fakeFetch({
    '/user/repos': [repo('kz-95/public-app'), repo('kz-95/broken-private')],
    '/repos/kz-95/public-app/commits': [commit('a', '2026-12-02T00:30:00Z')],
    '/repos/kz-95/broken-private/commits': 500,
  }));
  const out = await buildActivity({ config, now, clients: { personal } });
  assert.equal(out.totals.commits, 1);
  assert.equal(out.warnings.length, 1);
  assert.ok(!JSON.stringify(out).includes('broken-private'));
});
