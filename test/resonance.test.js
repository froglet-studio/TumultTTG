'use strict';
// Resonance (2.118) was taken out in 2.150 (Garrett, 2026-12-12): no elements wait in the air.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('../tools/harness');

const H = createHarness();
const { T } = H;

test('an Ethereal face leaves nothing in the air', () => {
  const { m, h } = H.arena('hum_mind', { up: [1, 1] });
  m.enemies.forEach((e) => (e.intent = null));
  const foe = m.enemies.find((e) => e.alive);
  assert.ok(T.playFace(m, h, 'hum_mind', 'E', { target: foe.uid }).ok);
  assert.equal(m.air, undefined);
  H.assertPlain(m);
});

test('no face draws on the air', () => {
  for (const c of Object.values(T.CARD))
    for (const fk of ['P', 'E']) for (const f of (c[fk] && c[fk].fx) || []) assert.equal(f.ifAir, undefined, c.id);
});

for (const [file, v] of [
  ['save-2.149.json', 33],
  ['save-2.115.json', 31],
]) {
  test(`a ${file.slice(5, -5)} save mid-mission (version ${v}) loads with no air and plays on`, () => {
    const old = require('./fixtures/' + file);
    assert.equal(old.v, v);
    const run = T.deserializeRun(JSON.stringify(old));
    assert.equal(run.v, T.SAVE_VERSION);
    assert.equal(run.mission.air, undefined);
    H.playMission(run.mission, { player: 'weak' });
    assert.ok(run.mission.over);
  });
}
