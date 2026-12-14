'use strict';
/**
 * Links into the game (src/ui/deeplink.js): #play=mission/<type>/<tier>/<seed> opens that mission, &watch=1 lets
 * the look-ahead player fly it on its own, and a visit never saves over the player's own run.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let hasJsdom = true;
try {
  require.resolve('jsdom');
} catch {
  hasJsdom = false;
}
const skip = hasJsdom ? false : 'jsdom is not installed (run `npm install`)';
const { until } = require('../tools/ui-drive');

async function boot(html, hash, before) {
  const { JSDOM } = require('jsdom');
  const errors = [];
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'http://localhost/' + hash,
    beforeParse(w) {
      w.addEventListener('error', (e) => errors.push((e.error && e.error.stack) || e.message));
      if (before) before(w);
    },
  });
  const w = dom.window;
  const d = w.document;
  await until(() => d.getElementById('app') && d.getElementById('app').innerHTML, 'the first render');
  return { w, d, T: w.T, U: w.T.UI, errors, close: () => w.close() };
}

let html = null;
async function page() {
  if (!html) {
    const { build } = await import(pathToFileURL(path.join(__dirname, '..', 'tools', 'build.mjs')).href);
    html = build().html;
  }
  return html;
}

test('a link is read strictly: a known mission, a tier 1-3, a seed; anything else is no link', { skip }, async () => {
  const p = await boot(await page(), '');
  const parse = p.U.parseDeepLink;
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        (({ kind, type, tier, seed, heroes, kit, watch }) => ({ kind, type, tier, seed, heroes, kit, watch }))(
          parse('#play=mission/vault/2/42&heroes=1,0&kit=tier&watch=1'),
        ),
      ),
    ),
    { kind: 'mission', type: 'vault', tier: 2, seed: 42, heroes: [1, 0], kit: 'tier', watch: true },
  );
  assert.equal(parse('#play=mission/boss/1/3').tier, 3, 'a boss is always tier 3');
  assert.equal(parse('#play=mission/nosuch/1/3'), null);
  assert.equal(parse('#play=screen/cards').screen, 'cards');
  assert.equal(parse('#play=screen/<script>'), null);
  assert.equal(parse('#tumult_session=x'), null);
  assert.equal(p.U.screen === 'mission', false, 'with no link the game opens as always');
  p.close();
});

test('#play=mission opens that mission, the same board for the same seed, and saves nothing', { skip }, async () => {
  const saved = [];
  const a = await boot(await page(), '#play=mission/vault/1/7', (w) => {
    w.localStorage.setItem('tumult_v2_run', '"mine"');
    saved.push(w);
  });
  assert.equal(a.U.screen, 'mission');
  assert.equal(a.U.run.mission.type || a.U.run.map.all[a.U.run.nodeId].type, 'vault');
  await until(() => a.d.getElementById('board'), 'the board');
  a.T.saveRun(a.U.run);
  assert.equal(a.w.localStorage.getItem('tumult_v2_run'), '"mine"', "the player's own run is untouched");
  const b = await boot(await page(), '#play=mission/vault/1/7');
  assert.equal(JSON.stringify(a.U.run.mission), JSON.stringify(b.U.run.mission), 'the same seed, the same mission');
  assert.deepEqual(a.errors, []);
  a.close();
  b.close();
});

test('&watch=1: the look-ahead player flies the mission on its own and the next seed follows', { skip }, async () => {
  const p = await boot(await page(), '#play=mission/swarm/1/5&watch=1');
  assert.ok(p.d.documentElement.classList.contains('wr-watch'));
  const m0 = p.U.run.mission;
  const round0 = m0.round;
  for (let i = 0; i < 400 && p.U.run.mission === m0 && !m0.over && m0.round < round0 + 3; i++) p.U.watchStep();
  assert.ok(m0.over || m0.round >= round0 + 3, 'rounds go by with nobody at the controls');
  if (m0.over) {
    p.U.watchStep();
    assert.notEqual(p.U.run.mission, m0, 'a finished mission makes way for the next seed');
  }
  assert.deepEqual(p.errors, []);
  p.close();
});
