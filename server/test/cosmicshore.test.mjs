// Cosmic Shore's account in Tumult (auth/providers.js `cosmicshore`) and the pilots Cosmic Shore's server
// reads back (src/cosmicshore.js), against the real migrations in an in-memory SQLite, with Unity's
// Authentication answered by a fake fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { fakeD1 } from './d1.mjs';
import { engineModule, outPath } from '../../tools/build-server.mjs';

const text = engineModule();
if (!existsSync(outPath) || readFileSync(outPath, 'utf8') !== text) writeFileSync(outPath, text);
const { handleAuth } = await import('../src/auth/index.js');
const { handleCosmicShore, pilotsForShore } = await import('../src/cosmicshore.js');
const { T } = await import('../src/engine.gen.js');

const API = 'https://api.tumult.froglet.games';
const PROJECT = '0f3c9a2e-1b4d-4c6e-8f00-123456789abc';
const SECRET = 'x'.repeat(40);

function setup(extra = {}) {
  const env = {
    DB: fakeD1(['0001_store.sql', '0002_auth.sql', '0003_profile.sql']),
    AUTH_PEPPER: 'pp',
    UGS_PROJECT_ID: PROJECT,
    CS_SYNC_SECRET: SECRET,
    ...extra,
  };
  // an account may be in some environments only, with its own player id in each (ids: environment -> id)
  const accounts = {
    'pilot.ana': { password: 'Secret#123', id: 'ugs-ana' },
    'pilot.bo': { password: 'Secret#123', ids: { production: 'ugs-bo', development: 'ugs-bo-dev' } },
    'pilot.cy': { password: 'Secret#123', ids: { development: 'ugs-cy-dev' } },
  };
  const sent = [];
  globalThis.fetch = async (url, init = {}) => {
    assert.equal(String(url), 'https://player-auth.services.api.unity.com/v1/authentication/usernamepassword/sign-in');
    assert.equal(init.headers.ProjectId, PROJECT);
    const b = JSON.parse(init.body);
    sent.push(b);
    sent.at(-1).environment = init.headers.UnityEnvironment || '';
    const a = accounts[b.username];
    const id = a && (a.ids ? a.ids[init.headers.UnityEnvironment] : a.id);
    if (!a || !id || a.password !== b.password)
      return new Response(JSON.stringify({ title: 'INVALID_PASSWORD' }), { status: 401 });
    return new Response(
      JSON.stringify({ idToken: 'jwt', sessionToken: 's', expiresIn: 3600, userId: id, user: { id, username: b.username } }),
      { status: 200 },
    );
  };
  const call = async (method, path, { token, body } = {}) => {
    const headers = { Origin: 'https://tumult.froglet.games' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    const res = await handleAuth(new Request(API + path, { method, headers, body: body && JSON.stringify(body) }), env, {}, {});
    return { res, data: await res.json() };
  };
  const pilots = async (player, secret = SECRET) => {
    const headers = secret ? { Authorization: 'Bearer ' + secret } : {};
    const res = await handleCosmicShore(new Request(`${API}/api/cosmicshore/pilots?player=${player}`, { headers }), env);
    return { res, data: await res.json() };
  };
  return { env, call, pilots, sent };
}

/** A made pilot recipe, as the draft keeps it. */
function recipe(name, i) {
  const p = T.PREBUILTS[i % T.PREBUILTS.length];
  const h = T.makeHero({ id: 'x', name, species: p.species, cards: p.cards.slice() });
  Object.assign(h.up, p.up || {});
  return T.madeFrom(h, '2026-12-02T10:00:00Z');
}

test('Cosmic Shore sign-in: offered with a project id, a wrong password refused, the password never kept', async () => {
  const off = setup({ UGS_PROJECT_ID: '' });
  assert.equal((await off.call('GET', '/auth/providers')).data.cosmicshore, false);
  assert.equal((await off.call('POST', '/auth/cosmicshore', { body: { username: 'pilot.ana', password: 'Secret#123' } })).res.status, 404);
  const t = setup();
  assert.equal((await t.call('GET', '/auth/providers')).data.cosmicshore, true);

  const wrong = await t.call('POST', '/auth/cosmicshore', { body: { username: 'pilot.ana', password: 'Nope#1234' } });
  assert.equal(wrong.res.status, 401);
  assert.equal(wrong.data.error, 'wrong_login');
  const bad = await t.call('POST', '/auth/cosmicshore', { body: { username: 'x', password: 'short' } });
  assert.equal(bad.res.status, 400, 'a username Unity would refuse never leaves the Worker');
  assert.equal(t.sent.length, 1);

  const ok = await t.call('POST', '/auth/cosmicshore', { body: { username: 'Pilot.Ana', password: 'Secret#123' } });
  assert.equal(ok.res.status, 200);
  assert.ok(ok.data.token);
  assert.equal(ok.data.user.guest, false);
  assert.deepEqual(ok.data.user.links, ['cosmicshore']);
  assert.equal(t.sent.at(-1).username, 'pilot.ana', 'usernames are case-insensitive in Unity');
  const dump = JSON.stringify(t.env.DB.raw.prepare('SELECT * FROM identities').all());
  assert.ok(!dump.includes('Secret#123'), 'the password is not stored');
  assert.match(dump, /ugs-ana/);

  // signing in again finds the same account; a guest who signs in is folded into it
  const g = await t.call('POST', '/auth/guest', {});
  const again = await t.call('POST', '/auth/cosmicshore', {
    token: g.data.token,
    body: { username: 'pilot.ana', password: 'Secret#123' },
  });
  assert.equal(again.data.user.id, ok.data.user.id);
  assert.equal(again.data.merged, true);
});

test("Cosmic Shore's server reads a linked player's pilots: one callsign each, at most five, gone when deleted", async () => {
  const t = setup();
  assert.equal((await t.pilots('ugs-ana', '')).res.status, 401);
  assert.equal((await t.pilots('ugs-ana', 'y'.repeat(40))).res.status, 401);
  assert.equal((await t.pilots('bad id!')).res.status, 400);
  const quiet = setup({ CS_SYNC_SECRET: '' });
  assert.equal((await quiet.pilots('ugs-ana', '')).res.status, 404, 'with no secret the route is not there');
  assert.deepEqual((await t.pilots('ugs-ana')).data, { linked: false });

  const ok = await t.call('POST', '/auth/cosmicshore', { body: { username: 'pilot.ana', password: 'Secret#123' } });
  assert.deepEqual((await t.pilots('ugs-ana')).data.pilots, []);

  const list = ['Ada', 'Bex', 'Cal', 'Dru', 'Eko', 'Fen'].map(recipe);
  list[1].cs = { callsign: 'BANDIT', bio: 'Bex sees who comes for us.' };
  list[2].cs = { callsign: 'BANDIT' }; // the same callsign twice: the second takes its best free one
  t.env.DB.raw
    .prepare("INSERT INTO docs (path, parent, owner, data, updated_at) VALUES (?, 'heroes', ?, ?, 1)")
    .run('heroes/' + ok.data.user.id, ok.data.user.id, JSON.stringify({ list }));
  const got = (await t.pilots('ugs-ana')).data;
  assert.equal(got.linked, true);
  assert.equal(got.pilots.length, 5, 'Cosmic Shore takes at most five');
  const words = got.pilots.map((p) => p.callsign);
  assert.equal(new Set(words).size, 5, 'one pilot a callsign');
  words.forEach((w) => assert.ok(T.CS_CALLSIGNS[w], w));
  assert.equal(got.pilots[1].callsign, 'BANDIT');
  assert.equal(got.pilots[1].bio, 'Bex sees who comes for us.');
  assert.notEqual(got.pilots[2].callsign, 'BANDIT');
  assert.equal(got.pilots[0].clades.length, 2);
  got.pilots.forEach((p) => assert.equal(p.art, (T.artForPair(p.clades) || {}).key || '', 'the painting Tumult shows'));
  assert.ok(got.pilots.some((p) => p.art), 'a pilot with a fitting painting names it');
  got.pilots.forEach((p) => assert.match(p.bio, /^[\x20-\x7e]+$/, 'plain text for Cosmic Shore'));

  // a pilot deleted in Tumult is gone from the next answer
  t.env.DB.raw
    .prepare('UPDATE docs SET data = ? WHERE path = ?')
    .run(JSON.stringify({ list: list.slice(1, 3) }), 'heroes/' + ok.data.user.id);
  assert.deepEqual(
    (await t.pilots('ugs-ana')).data.pilots.map((p) => p.name),
    ['Bex', 'Cal'],
  );
  assert.deepEqual(pilotsForShore(null), []);
});

test('Cosmic Shore sign-in in several environments keeps every player id, so the editor and the game find the same pilots', async () => {
  const t = setup({ UGS_ENVIRONMENT: ' production, development ,production' });
  const check = await t.call('GET', '/auth/check');
  assert.deepEqual(check.data.cosmicshore.ugs_environments, ['production', 'development']);

  const bo = await t.call('POST', '/auth/cosmicshore', { body: { username: 'pilot.bo', password: 'Secret#123' } });
  assert.equal(bo.res.status, 200);
  assert.deepEqual(
    t.sent.map((s) => s.environment),
    ['production', 'development'],
  );
  assert.deepEqual(bo.data.user.links, ['cosmicshore'], 'one sign-in, however many environments');
  t.env.DB.raw
    .prepare("INSERT INTO docs (path, parent, owner, data, updated_at) VALUES (?, 'heroes', ?, ?, 1)")
    .run('heroes/' + bo.data.user.id, bo.data.user.id, JSON.stringify({ list: [recipe('Ada', 0)] }));
  const prod = (await t.pilots('ugs-bo')).data;
  const dev = (await t.pilots('ugs-bo-dev')).data;
  assert.equal(prod.linked, true);
  assert.deepEqual(dev, prod, 'both environments read the same pilots');

  // an account in one environment only still signs in
  const cy = await t.call('POST', '/auth/cosmicshore', { body: { username: 'pilot.cy', password: 'Secret#123' } });
  assert.equal(cy.res.status, 200);
  assert.equal((await t.pilots('ugs-cy-dev')).data.linked, true);
  const wrong = await t.call('POST', '/auth/cosmicshore', { body: { username: 'pilot.cy', password: 'Nope#1234' } });
  assert.equal(wrong.res.status, 401);

  // linked earlier in production alone: signing in again adds development to the same account
  const one = setup({ UGS_ENVIRONMENT: 'production' });
  const first = await one.call('POST', '/auth/cosmicshore', { body: { username: 'pilot.bo', password: 'Secret#123' } });
  assert.equal((await one.pilots('ugs-bo-dev')).data.linked, false);
  one.env.UGS_ENVIRONMENT = 'production,development';
  const g = await one.call('POST', '/auth/guest', {});
  const again = await one.call('POST', '/auth/cosmicshore', {
    token: g.data.token,
    body: { username: 'pilot.bo', password: 'Secret#123' },
  });
  assert.equal(again.data.user.id, first.data.user.id);
  assert.equal((await one.pilots('ugs-bo-dev')).data.linked, true);
});
