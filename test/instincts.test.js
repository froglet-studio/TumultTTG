'use strict';
// Clade instincts (2.121): one always-on rule per clade, through the passive hooks gear uses.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('../tools/harness');

const H = createHarness();
const { T } = H;

test('instincts: every one names a known clade and a known passive hook, and human has none', () => {
  for (const [id, x] of Object.entries(T.INSTINCTS)) {
    assert.ok(T.SPECIES[id], `${id} is a clade`);
    assert.ok(T.BOON_HOOKS.includes(x.hook), `${id}: ${x.hook}`);
    assert.ok(x.txt && x.name);
  }
  assert.equal(T.INSTINCTS.human, undefined);
});

test('instincts: every pre-made pilot has one for each of its two animal clades', () => {
  for (const p of T.PREBUILTS) {
    const h = T.makeHero(p);
    assert.equal(T.instinctsOf(h).length, 2, p.name);
  }
});

test('instincts: Shell adds 1 to every Shield, Caustic Feet takes 1 off a hazard, Smasher adds to melee', () => {
  const h = T.makeHero({ id: 'z', name: 'Z', species: ['human', 'tortoise', 'mantis_shrimp'], cards: ['hum_grip'] });
  assert.equal(T.boonSum(h, 'shieldBonus'), 1);
  assert.equal(T.weaponBonus(h, 'melee'), 1);
  assert.equal(T.weaponBonus(h, 'los'), 0);
  const f = T.makeHero({ id: 'f', name: 'F', species: ['human', 'flamingo', 'owl'], cards: ['owl_talon'] });
  assert.equal(T.boonSum(f, 'hazardSoft'), 1);
  assert.equal(T.boonSum(f, 'keen'), 1);
});

test('instincts: Spines adds 1 to every Thorns its pilot gains', () => {
  const { m, h } = H.arena('heh_spines', { up: [1, 1] });
  h.species = ['human', 'owl', 'eel'];
  T.runEffects(m, h, [{ v: 'thorns', val: 2, dur: 1 }], { P: 0, E: 0 });
  assert.equal(h.states.Thorns.v, 2, 'without the hedgehog');
  delete h.states.Thorns;
  h.species = ['human', 'hedgehog', 'eel'];
  T.runEffects(m, h, [{ v: 'thorns', val: 2, dur: 1 }], { P: 0, E: 0 });
  assert.equal(h.states.Thorns.v, 3, 'with it');
});

test('instincts are seen when they act: a log line and a floating name over the pilot (2.150)', () => {
  const { m, h } = H.arena('heh_spines', { up: [1, 1] });
  h.species = ['human', 'hedgehog', 'eel'];
  m.fx = [];
  const before = m.log.length;
  T.runEffects(m, h, [{ v: 'thorns', val: 2, dur: 1 }], { P: 0, E: 0 });
  assert.ok(m.log.slice(before).some((l) => /✦ .*Spines: adds 1 to the Thorns/.test(l.text)));
  assert.ok(m.fx.some((f) => f.t === 'instinct' && f.ent === h.uid && f.name === 'Spines'));
  // a pilot without the instinct says nothing
  h.species = ['human', 'owl', 'eel'];
  const n = m.log.length;
  T.runEffects(m, h, [{ v: 'thorns', val: 2, dur: 1 }], { P: 0, E: 0 });
  assert.ok(!m.log.slice(n).some((l) => l.text.includes('✦')));
});

test('instincts: every one says what it does when it acts', () => {
  for (const [id, x] of Object.entries(T.INSTINCTS)) assert.ok(x.does && !/\.$/.test(x.does), id);
});

test('every clade but human has its own action and a passive (2.150)', () => {
  for (const sp of Object.keys(T.SPECIES)) {
    if (sp === 'human') continue;
    assert.ok(T.INSTINCTS[sp], `${sp} has a passive`);
    const b = T.cladeAction(sp);
    assert.ok(b && b.clade === sp && b.once, `${sp} has an action`);
    assert.ok(b.ap <= 2 && b.txt && b.n, sp);
  }
  const names = T.BASIC.filter((b) => b.clade).map((b) => b.clade + ':' + b.n);
  assert.equal(new Set(names).size, names.length);
});

test('a clade action is for pilots of that clade, once a round, and every one acts', () => {
  for (const b of T.BASIC.filter((x) => x.clade)) {
    const s = H.arena('hum_grip', { up: [1, 1] });
    const { m, h } = s;
    h.species = ['human', b.clade, b.clade === 'owl' ? 'eel' : 'owl'];
    m.enemies.forEach((e) => Object.assign(e, { hp: 40, maxHp: 40, intent: null }));
    if (s.ally && b.tgt.startsWith('ally')) {
      const nb = T.Board.walkNeighbors(m.board, h.pos).find((n) => !T.occupied(m, n));
      if (nb != null) s.ally.pos = nb;
      s.ally.hp = Math.max(1, s.ally.hp - 5);
    }
    h.held = ['AP', 'AP', 'AP', 'C', 'C'];
    h.pool = T.RULES.POOL - h.held.length;
    h.hp = h.maxHp - 4;
    const chk = T.canUseBasic(m, h, b.id);
    assert.ok(chk.ok, `${b.id}: ${chk.why}`);
    const ctx = {};
    if (chk.tg.need === 'foe') ctx.target = chk.tg.options[0];
    else if (chk.tg.need === 'node') ctx.node = chk.tg.options[0];
    const before = JSON.stringify(m);
    assert.ok(T.useBasic(m, h, b.id, ctx).ok, b.id);
    assert.notEqual(JSON.stringify(m), before, `${b.id} changes something`);
    assert.deepEqual(
      m.log.filter((l) => /Effect error|unimplemented/.test(l.text)),
      [],
      b.id,
    );
    assert.equal(T.canUseBasic(m, h, b.id).ok, false, `${b.id} once a round`);
    H.assertPlain(m);
    h.species = ['human', 'owl', 'eel'].filter((x) => x !== b.clade).concat(b.clade === 'owl' ? ['koi'] : []);
    if (b.clade !== 'owl' && b.clade !== 'eel') assert.equal(T.canUseBasic(m, h, b.id).why, 'not your clade');
  }
});

test('the new passive hooks: Strong Arms pushes further, Grace heals more, Spread wounds more, Sticky Toes climbs', () => {
  const s = H.arena('hum_grip', { up: [1, 1] });
  const { m, h, adj } = s;
  Object.assign(adj, { hp: 40, maxHp: 40 });
  h.species = ['human', 'orangutan', 'crane'];
  assert.equal(T.boonSum(h, 'forceBonus'), 1);
  assert.equal(T.boonSum(h, 'healBonus'), 1);
  h.species = ['human', 'cordyceps', 'gecko'];
  assert.equal(T.boonSum(h, 'woundBonus'), 1);
  T.runEffects(m, h, [{ v: 'wound', n: 2, kind: 'venom' }], { P: 0, E: 0, target: adj.uid });
  assert.ok(m.log.some((l) => /Spread/.test(l.text)));
  assert.equal(T.boonVals(h, 'climb').length, 1);
});
