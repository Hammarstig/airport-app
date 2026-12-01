// Runda 2 (docs/SECURITY-REVIEW.md): försök att kringgå åtgärderna från runda 1 och nya fynd
// (SEC-34 - SEC-40). Samma konvention som övriga filer: öppna fynd har { todo: 'SEC-xx' }.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, daysAgo, PASSWORD } from './helpers.mjs';

const JPG = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'gps.jpg'));
const mediaCookie = (r) => (r.headers.getSetCookie().find((c) => c.startsWith('gl_media=')) ?? '').split(';')[0];

describe('R2 åtgärder som ska hålla mot kringgåenden', () => {
  let s; const events = [];
  before(async () => { s = await startServer({ securityLogSink: (e) => events.push(e) }); });
  after(() => s.close());

  test('SEC-09: privat foto kräver giltig gl_media för en session som får se check-in:en', async () => {
    const a = await s.api('POST', '/api/auth/register', { body: { username: 'r2_mown', password: PASSWORD, privacy: { publishDelayHours: 0 } } });
    const b = await s.api('POST', '/api/auth/register', { body: { username: 'r2_moth', password: PASSWORD } });
    assert.match(a.headers.getSetCookie().find((c) => c.startsWith('gl_media=')), /HttpOnly.*Secure.*SameSite=Strict|Path=\/uploads/);
    const c = await s.api('POST', '/api/checkins', { token: a.body.token, body: { iata: 'GOT', visitedOn: daysAgo(1), kind: 'departure', visibility: 'private' } });
    const fd = new FormData(); fd.append('photo', new Blob([JPG], { type: 'image/jpeg' }), 'a.jpg');
    const url = (await s.api('POST', `/api/checkins/${c.body.id}/photos`, { token: a.body.token, body: fd })).body.url;
    const get = async (cookie) => s.api('GET', url, { cookie, raw: true });
    const own = await get(mediaCookie(a));
    assert.equal(own.status, 200);
    assert.match(own.headers.get('cache-control'), /private/);
    assert.equal((await get(mediaCookie(b))).status, 404, 'annan användares cookie');
    assert.equal((await get(undefined)).status, 404, 'utloggad');
    assert.equal((await get(mediaCookie(a).replace(/.$/, (x) => (x === 'A' ? 'B' : 'A')))).status, 404, 'förfalskad signatur');
    await s.api('POST', '/api/auth/logout', { token: a.body.token });
    assert.equal((await get(mediaCookie(a))).status, 404, 'cookie från utloggad session');
  });

  test('SEC-11: Idempotency-Key gäller bara den egna användaren och kan inte läsa andras check-ins', async () => {
    const a = await s.user('r2ida', { privacy: { publishDelayHours: 0 } });
    const b = await s.user('r2idb');
    const key = 'delad-nyckel-123';
    const h1 = await s.api('POST', '/api/checkins', { token: a.token, headers: { 'Idempotency-Key': key }, body: { iata: 'ARN', visitedOn: daysAgo(1), kind: 'departure', visibility: 'private', comment: 'hemlis' } });
    assert.equal(h1.status, 201);
    const h2 = await s.api('POST', '/api/checkins', { token: b.token, headers: { 'Idempotency-Key': key }, body: { iata: 'CPH', visitedOn: daysAgo(1), kind: 'departure' } });
    assert.equal(h2.status, 201);
    assert.equal(h2.body.airport.iata, 'CPH');
    assert.notEqual(h2.body.comment, 'hemlis');
    const replay = await s.api('POST', '/api/checkins', { token: a.token, headers: { 'Idempotency-Key': key }, body: { iata: 'OSL', visitedOn: daysAgo(1), kind: 'departure' } });
    assert.equal(replay.status, 200);
    assert.equal(replay.body.id, h1.body.id);
    assert.equal((await s.api('POST', '/api/checkins', { token: a.token, headers: { 'Idempotency-Key': 'x' }, body: {} })).status, 400);
  });

  test('SEC-06: push-vitlistan går inte att lura med suffix, port, inloggningsdata eller avslutande punkt', async () => {
    const u = await s.user('r2push');
    const keys = { p256dh: 'BOrpKz0aa1aaaaaaaaaaaaaaaa', auth: 'aaaaaaaaaaaaaaaa' };
    for (const e of ['https://fcm.googleapis.com.evil.example/x', 'https://evilfcm.googleapis.com/x', 'https://a.notify.windows.com.evil.com/x',
      'https://fcm.googleapis.com:8443/x', 'https://u:p@fcm.googleapis.com/x', 'https://fcm.googleapis.com./x', 'http://fcm.googleapis.com/x',
      'https://notify.windows.com/x']) {
      assert.equal((await s.api('POST', '/api/push/subscriptions', { token: u.token, body: { endpoint: e, keys } })).status, 400, e);
    }
  });

  test('SEC-03: raderat användarnamn kan inte tas direkt och reserverade namn avvisas', async () => {
    const d = await s.api('POST', '/api/auth/register', { body: { username: 'r2_leaver', password: PASSWORD } });
    await s.api('DELETE', '/api/me', { token: d.body.token, body: { password: PASSWORD } });
    assert.equal((await s.api('POST', '/api/auth/register', { body: { username: 'r2_leaver', password: PASSWORD } })).status, 409);
    for (const n of ['support_team', 'gatelog_x', 'moderator1', 'admin']) {
      assert.equal((await s.api('POST', '/api/auth/register', { body: { username: n, password: PASSWORD } })).status, 400, n);
    }
  });

  test('SEC-14: säkerhetsloggen innehåller händelser men aldrig lösenord eller okända användarnamn', async () => {
    const u = await s.user('r2log');
    await s.api('POST', '/api/auth/login', { body: { username: u.username, password: 'Fel-losen-123' } });
    await s.api('POST', '/api/auth/login', { body: { username: 'finns_ej_r2', password: 'Fel-losen-123' } });
    const all = JSON.stringify(events);
    assert.ok(events.some((e) => e.type === 'login_fail' && e.userId === u.id));
    assert.ok(!all.includes('Fel-losen-123') && !all.includes(PASSWORD), 'lösenord i loggen');
    assert.ok(!all.includes('finns_ej_r2'), 'okänt användarnamn i loggen');
    assert.ok(events.every((e) => !/^\d+\.\d+\.\d+\.\d+$/.test(e.ip ?? '')), 'klartext-IP i loggen');
  });
});

describe('R2 nya fynd', () => {
  let s;
  before(async () => { s = await startServer(); });
  after(() => s.close());

  test('SEC-34: flygplats- och landsstatistik räknar inte dolda check-ins', { todo: 'SEC-34' }, async () => {
    const v = await s.user('r2agg', { privacy: { isPrivate: true, defaultVisibility: 'private', publishDelayHours: 168 } });
    const before = (await s.api('GET', '/api/airports/KRN')).body.stats;
    const cBefore = (await s.api('GET', '/api/countries/SE')).body.visitors;
    await s.checkin(v, { iata: 'KRN', visitedOn: daysAgo(0), rating: 1, airlineIata: 'SK', travelClass: 'first' });
    const afterS = (await s.api('GET', '/api/airports/KRN')).body.stats;
    assert.equal(afterS.checkins, before.checkins, 'checkins');
    assert.equal(afterS.visitors, before.visitors, 'visitors');
    assert.equal(afterS.ratingCount, before.ratingCount, 'ratingCount');
    assert.equal(afterS.classMix.first, before.classMix.first, 'classMix');
    assert.equal((await s.api('GET', '/api/countries/SE')).body.visitors, cBefore, 'land: visitors');
  });

  test('SEC-36: läsgränsen gäller oberoende av versaler och avslutande snedstreck', { todo: 'SEC-36' }, async () => {
    const t = await startServer({ limits: true });
    try {
      for (let i = 0; i < 301; i++) await t.api('GET', `/api/search?q=kaffe${i}`);
      for (const p of ['/api/Search?q=kaffe', '/api/users/?q=a', '/api/Rankings/users', '/api/LEADERBOARD']) {
        assert.equal((await t.api('GET', p)).status, 429, p);
      }
    } finally { t.close(); }
  });

  test('SEC-35: högst 100 lösenordsgissningar per konto och kvart, även från många IPv6-adresser i samma /64', { todo: 'SEC-35' }, async () => {
    const t = await startServer({ limits: true, env: { TRUST_PROXY: '1' } });
    try {
      const u = await t.user('r2bf');
      const reqs = [];
      let k = 0;
      for (let ip = 1; ip <= 25; ip++) {
        for (let i = 0; i < 9; i++) {
          reqs.push(t.api('POST', '/api/auth/login', { headers: { 'X-Forwarded-For': `2001:db8:1:1::${ip}` }, body: { username: u.username, password: `gissning-${k++}` } }));
        }
      }
      const tried = (await Promise.all(reqs)).filter((r) => r.status === 401).length;
      assert.ok(tried <= 100, `${tried} lösenord prövades mot samma konto`);
    } finally { t.close(); }
  });

  test('SEC-38: pseudonymisering vid radering rör inte andra användares poster i modereringsloggen', { todo: 'SEC-38' }, async () => {
    s.db.prepare(`INSERT INTO moderation_log (moderator_id, report_id, action, target_type, target_id, detail, created_at)
      VALUES (NULL, NULL, 'remove_content', 'comment', 99999, ?, ?)`).run(JSON.stringify({ id: 99999, body: 'x', author: 'axb_1' }), new Date().toISOString());
    const d = await s.api('POST', '/api/auth/register', { body: { username: 'a_b_1', password: PASSWORD } });
    await s.api('DELETE', '/api/me', { token: d.body.token, body: { password: PASSWORD } });
    assert.notEqual(s.db.prepare('SELECT detail FROM moderation_log WHERE target_id = 99999').get().detail, null,
      "'_' i LIKE matchade ett annat användarnamn (axb_1)");
  });

  test('SEC-39: märkesdatum avslöjar inte när en privat resa gjordes', { todo: 'SEC-39' }, async () => {
    const u = await s.user('r2bdg', { privacy: { publishDelayHours: 0 } });
    // Privata resor ger märket "Nordisk resenär" (3 länder) först...
    for (const iata of ['OSL', 'CPH', 'HEL']) await s.checkin(u, { iata, visitedOn: '2026-01-10', visibility: 'private' });
    s.db.prepare("UPDATE user_badges SET earned_at = '2026-01-10T12:00:00.000Z' WHERE user_id = ?").run(u.id);
    // ...senare publika resor gör nivån synlig för andra.
    for (const iata of ['GOT', 'BGO', 'AAL']) await s.checkin(u, { iata, visitedOn: daysAgo(1), visibility: 'public' });
    const viewer = await s.user('r2bdv');
    const nordic = (await s.api('GET', `/api/users/${u.username}/badges`, { token: viewer.token })).body.find((b) => b.id === 'nordic');
    const shown = (nordic.tiers ?? []).map((x) => x.earnedAt).filter(Boolean);
    assert.ok(shown.every((d) => d >= daysAgo(1)), `andra ser earnedAt ${shown.join(', ')} (datum för privat resa)`);
  });

  test('SEC-12/SEC-30: lösenordsstammar och förväxlingsbara tecken (rest)', { todo: 'SEC-12, SEC-30' }, async () => {
    for (const pw of ['Sverige2026', 'abcdefgh', '12341234', '2026Summer']) {
      assert.equal((await s.api('POST', '/api/auth/register', { body: { username: `r2p${Math.random().toString(36).slice(2, 8)}`, password: pw } })).status, 400, pw);
    }
    const u = await s.user('r2dn');
    assert.equal((await s.api('PATCH', '/api/me', { token: u.token, body: { displayName: 'Ԍatelog Team' } })).status, 400, 'kyrilliskt Ԍ (U+050C)');
  });
});
