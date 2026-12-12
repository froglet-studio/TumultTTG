'use strict';
/* Canon from play (2.20): answers and corrections written while playing become proposed canon records,
   plain data kept apart from any run. They never touch rules, dice or a mission. */
const test = require('node:test');
const assert = require('node:assert/strict');
const loadTumult = require('../tools/load');

const T = loadTumult();
const AT = '2026-11-13T23:00:00.000Z';

/** A localStorage for Node, so the keeping functions can be tested. */
function withStorage(fn) {
  const store = {};
  global.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => (store[k] = String(v)),
    removeItem: (k) => delete store[k],
  };
  try {
    return fn(store);
  } finally {
    delete global.localStorage;
  }
}

test('canon: every place, foe, event, patron and threat the game shows is a subject a record can name', () => {
  const subjects = ['world']
    .concat(T.ATLAS.map((p) => 'place:' + p.id))
    .concat(Object.keys(T.ENEMIES).map((k) => 'foe:' + k))
    .concat(T.EVENTS.map((e) => 'event:' + e.id))
    .concat(T.PATRONS.map((p) => 'patron:' + p.id))
    .concat(T.THREATS.map((t) => 'threat:' + t.id))
    .concat(T.PREBUILTS.map((h) => 'hero:' + h.id))
    .concat(['pilot:ANVIL', 'pilot:SPARE01']);
  for (const s of subjects) assert.ok(T.isCanonSubject(s), s);
  for (const s of ['', 'world:x', 'place:', 'nonsense:x', 'place:a b', 'place:<b>', null])
    assert.ok(!T.isCanonSubject(s), String(s));
});

test('canon: a record is plain data, starts proposed and private, and its id depends only on what it says', () => {
  const o = {
    subject: 'place:quarry',
    kind: 'wrong',
    claim: '  Uphill quarries move crystal on sledges,\n not ramps. ',
    shown: 'Dealers in heavy crystal bring boulders up the ramp by hand.',
    where: 'atlas:notes:2',
    context: { build: '2.20.0', page: 'quarry', players: 1, empty: '', none: null },
    at: AT,
  };
  const r = T.canonRecord(o);
  assert.ok(r.ok, r.why);
  assert.equal(r.rec.status, 'proposed');
  assert.equal(r.rec.public, false);
  assert.equal(r.rec.claim, 'Uphill quarries move crystal on sledges, not ramps.');
  assert.deepEqual(r.rec.context, { build: '2.20.0', page: 'quarry', players: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(r.rec)), r.rec, 'survives JSON unchanged');
  assert.equal(T.canonRecord(o).rec.id, r.rec.id, 'same input, same id');
  assert.notEqual(T.canonRecord(Object.assign({}, o, { claim: 'Other.' })).rec.id, r.rec.id);
  assert.match(r.rec.id, /^c_[0-9a-z]+$/);
});

test('canon: a record needs a known subject and kind, a time, and words unless it is a "love this"', () => {
  const base = { subject: 'foe:mite', kind: 'detail', claim: 'They nest in spoil heaps.', at: AT };
  assert.ok(T.canonRecord(base).ok);
  assert.ok(!T.canonRecord(Object.assign({}, base, { subject: 'mite' })).ok);
  assert.ok(!T.canonRecord(Object.assign({}, base, { kind: 'rewrite' })).ok);
  assert.ok(!T.canonRecord(Object.assign({}, base, { at: '' })).ok);
  assert.ok(!T.canonRecord(Object.assign({}, base, { claim: '   ' })).ok);
  assert.ok(T.canonRecord(Object.assign({}, base, { kind: 'love', claim: '' })).ok);
  assert.equal(T.canonRecord(Object.assign({}, base, { claim: 'x'.repeat(5000) })).rec.claim.length, 1000);
});

test('canon: records are kept on the device, newest last, and export as one JSON object per line', () => {
  withStorage(() => {
    assert.deepEqual(T.loadCanon(), []);
    const a = T.canonRecord({ subject: 'world', kind: 'detail', claim: 'A day lasts about an hour.', at: AT }).rec;
    const b = T.canonRecord({ subject: 'pilot:ANVIL', kind: 'answer', claim: 'A debt.', prompt: 'hook', at: AT }).rec;
    assert.ok(T.addCanon(a));
    assert.ok(T.addCanon(b));
    assert.ok(T.addCanon(a), 'the same record twice is kept once');
    const list = T.loadCanon();
    assert.deepEqual(
      list.map((r) => r.id),
      [b.id, a.id],
    );
    const lines = T.canonLines(list).split('\n');
    assert.equal(lines.length, 2);
    assert.deepEqual(JSON.parse(lines[0]), b);
    T.clearCanon();
    assert.deepEqual(T.loadCanon(), []);
  });
  assert.deepEqual(T.loadCanon(), [], 'no storage, no records, no throw');
});

test('canon: the device keeps at most the newest T.CANON_MAX_RECORDS', () => {
  withStorage(() => {
    for (let i = 0; i < T.CANON_MAX_RECORDS + 5; i++)
      T.addCanon(T.canonRecord({ subject: 'world', kind: 'detail', claim: 'Note ' + i, at: AT }).rec);
    const list = T.loadCanon();
    assert.equal(list.length, T.CANON_MAX_RECORDS);
    assert.equal(list[list.length - 1].claim, 'Note ' + (T.CANON_MAX_RECORDS + 4));
  });
});

test('canon: every question gives a detail, asks about it, and offers three openings', () => {
  const ids = new Set();
  for (const p of T.CANON_PROMPTS) {
    assert.ok(!ids.has(p.id), 'unique id ' + p.id);
    ids.add(p.id);
    assert.ok(p.subject === 'pilot' || T.isCanonSubject(p.subject), p.id);
    assert.ok(p.detail.length > 20 && p.ask.endsWith('?'), p.id);
    assert.equal(p.angles.length, 3, p.id);
  }
  for (const page of T.ATLAS) {
    const n = T.CANON_PROMPTS.filter((p) => p.subject === 'place:' + page.id).length;
    assert.ok(n >= 3, `${page.id} has ${n} questions`);
  }
});

test('canon: a finished mission names its defining moments, most dramatic first, from the mission alone', () => {
  const hero = (uid, hp, downed) => ({ uid, hp, maxHp: 26, downed: !!downed });
  const kinds = (m) => T.canonMoments(m).map((x) => x.kind + x.hero);
  // down at the end beats a close call
  assert.deepEqual(kinds({ won: false, heroes: [hero(1, 2), hero(2, 0, true)], fx: [{ t: 'down', ent: 2 }] }), [
    'fell1',
  ]);
  // went down, got up: rallied; got up without going down (a seeded return): spared
  const m = {
    won: true,
    heroes: [hero(1, 9), hero(2, 14)],
    fx: [
      { t: 'dmg', ent: 1 },
      { t: 'down', ent: 1 },
      { t: 'revive', ent: 1 },
      { t: 'dmg', ent: 2 },
      { t: 'revive', ent: 2 },
    ],
  };
  assert.deepEqual(kinds(m), ['rallied0', 'spared1']);
  // a win on 3 vitality or less is a close call; a win without a hit is untouched; neither on a loss
  assert.deepEqual(kinds({ won: true, heroes: [hero(1, 26), hero(2, 3)], fx: [{ t: 'dmg', ent: 2 }] }), [
    'clutch1',
    'untouched0',
  ]);
  assert.deepEqual(kinds({ won: false, heroes: [hero(1, 26)], fx: [] }), []);
  assert.deepEqual(kinds({ won: true, heroes: [hero(1, 12)], fx: [{ t: 'dmg', ent: 1 }] }), [], 'an ordinary day');
  // every kind has a question with a detail, a question and three openings, its tokens filled
  for (const k of T.CANON_MOMENTS) {
    const p = T.canonMomentPrompt(
      'pilot:ANVIL',
      { kind: k.kind, hp: 2 },
      { name: 'Anvil', other: 'Doe', place: 'the Quarry', a: 'ant' },
    );
    assert.equal(p.id, 'moment.' + k.kind + ':pilot:ANVIL');
    assert.ok(p.ask.endsWith('?') && p.angles.length === 3, k.kind);
    assert.doesNotMatch(p.detail + p.ask + p.angles.join(''), /\{/, k.kind);
  }
  assert.equal(T.canonMomentPrompt('nobody', { kind: 'fell' }, {}), null);
});

test('canon: a real mission played to its end can be read for moments without changing it', () => {
  const heroes = [T.makeHero(T.PREBUILTS[0]), T.makeHero(T.PREBUILTS[1])];
  const m = { won: true, heroes, fx: [] };
  heroes.forEach((h, i) => (h.uid = i + 1));
  const before = JSON.stringify(m);
  assert.deepEqual(
    T.canonMoments(m).map((x) => x.kind),
    ['untouched', 'untouched'],
  );
  assert.equal(JSON.stringify(m), before);
});

test('canon: a place question is not asked again on a device until its others are answered', () => {
  const first = T.canonPrompt('place:quarry', { turn: 0 });
  assert.equal(first.subject, 'place:quarry');
  const seen = new Set([first.id]);
  let answered = [first.id];
  for (let k = 0; k < 2; k++) {
    const p = T.canonPrompt('place:quarry', { turn: 0, answered });
    assert.ok(!seen.has(p.id), 'a new question');
    seen.add(p.id);
    answered = answered.concat(p.id);
  }
  assert.ok(T.canonPrompt('place:quarry', { answered }), 'all answered: ask again rather than nothing');
  assert.equal(T.canonPrompt('place:nowhere', {}), null);
});

test('canon: a pilot gets their own question first, then shared ones with their name and clades', () => {
  const who = { name: 'Brikon Copperwright', a: 'yak', b: 'beetle' };
  const own = T.canonPrompt('pilot:ANVIL', { who });
  assert.equal(own.id, 'pilot.ANVIL');
  const next = T.canonPrompt('pilot:ANVIL', { who, answered: ['pilot.ANVIL'], turn: 1 });
  assert.match(next.id, /^pilot\.[a-z]+:pilot:ANVIL$/);
  assert.ok(!/\{(name|a|b)\}/.test(next.detail + next.ask + next.angles.join('')), 'tokens filled');
  const other = T.canonPrompt('pilot:ZODIAC', { who: { name: 'Ivelia Starreach', a: 'ocelot', b: 'heron' } });
  assert.match(other.id, /:pilot:ZODIAC$/, 'a pilot with no page gets a shared question');
});

test("canon: a stand-in painting is never asked about the pilot's clades", () => {
  const who = { name: 'Jugger', a: 'orca', b: 'eagle' };
  for (let turn = 0; turn < 12; turn++) {
    const p = T.canonPrompt('pilot:ZODIAC', { who, turn, noClades: true });
    assert.ok(!/orca|eagle/.test(p.detail + p.ask + p.angles.join(' ')), `turn ${turn}: ${p.id}`);
  }
  const all = new Set();
  for (let turn = 0; turn < 12; turn++) all.add(T.canonPrompt('pilot:ZODIAC', { who, turn }).id);
  assert.ok(all.has('pilot.clades:pilot:ZODIAC'), 'an exact painting can still be asked about its clades');
});

/* ───────────── through the real page ───────────── */
const path = require('node:path');
const { pathToFileURL } = require('node:url');
let hasJsdom = true;
try {
  require.resolve('jsdom');
} catch {
  hasJsdom = false;
}
const skip = hasJsdom ? false : 'jsdom is not installed (run `npm install`)';

async function page() {
  const { build } = await import(pathToFileURL(path.join(__dirname, '..', 'tools', 'build.mjs')).href);
  const { until } = require('../tools/ui-drive');
  const { JSDOM } = require('jsdom');
  const errors = [];
  const dom = new JSDOM(build().html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'http://localhost/',
    beforeParse(w) {
      w.console.error = (...a) => errors.push(a.map(String).join(' '));
      w.addEventListener('error', (e) => errors.push((e.error && e.error.stack) || e.message));
    },
  });
  const w = dom.window;
  const d = w.document;
  await until(() => d.getElementById('app') && d.getElementById('app').innerHTML, 'the first render');
  const click = (sel) => {
    const el = d.querySelector(sel);
    assert.ok(el, 'nothing to click: ' + sel);
    el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  };
  return { w, d, click, errors, records: () => JSON.parse(w.localStorage.getItem('tumult_v2_canon') || '[]') };
}

test(
  'canon UI: correcting a field note in the atlas keeps a proposed record of what was shown',
  { skip, timeout: 60_000 },
  async () => {
    const { d, click, errors, records } = await page();
    click('[data-act="tab"][data-arg="atlas"]');
    click('[data-act="atlasPage"][data-arg="quarry"]');
    const marks = d.querySelectorAll('.atlas-notes [data-act="canonMark"]');
    assert.equal(marks.length, T.PAGE_BY.quarry.notes.length + 1, 'a mark on the weather and on every note');
    click('.atlas-notes p:nth-of-type(2) [data-act="canonMark"]');
    assert.ok(d.querySelector('.canon-quote').textContent.includes(T.PAGE_BY.quarry.notes[0].t));
    click('[data-act="canonKind"][data-arg="detail"]');
    d.getElementById('canonText').value = 'The spoil heaps are sorted by colour.';
    click('[data-act="canonSave"]');
    const [r] = records();
    assert.equal(r.subject, 'place:quarry');
    assert.equal(r.kind, 'detail');
    assert.equal(r.where, 'atlas:notes:0');
    assert.equal(r.status, 'proposed');
    assert.equal(r.context.page, 'quarry');
    assert.ok(!d.querySelector('.modal'), 'the note closes once sent');
    assert.deepEqual(errors, []);
  },
);

test(
  'story UI: the draft asks nothing, and the story box sits on every screen (2.150)',
  { skip, timeout: 60_000 },
  async () => {
    const { w, d, click, errors, records } = await page();
    assert.ok(d.getElementById('storydock'), 'the box is there from the first screen');
    click('[data-act="newRun"]');
    click('[data-act="spotPilot"][data-arg="cavitt"]');
    click('[data-act="prebuilt"][data-arg="cavitt"]');
    assert.ok(!d.querySelector('.canon-ask'), 'the draft asks nothing');
    assert.ok(d.getElementById('storydock'), 'the box stays through the draft');
    assert.ok(d.querySelector('#storydock .sd-panel').hidden, 'folded until opened');
    // typed into, without any question: kept as a note about the pilot in view
    click('[data-act="storyOpen"]');
    assert.ok(!d.querySelector('#storydock .sd-panel').hidden);
    assert.ok(d.querySelector('#storydock .sd-q').hidden, 'no question unless asked for');
    d.getElementById('storyText').value = 'Cavitt hums when the wind turns.';
    click('[data-act="storyKeep"]');
    const [r] = records();
    assert.equal(r.where, 'story:box');
    assert.equal(r.kind, 'detail');
    assert.equal(r.claim, 'Cavitt hums when the wind turns.');
    assert.equal(d.getElementById('storyText').value, '', 'the box is empty again');
    const kept = JSON.parse(w.localStorage.getItem('tumult_v2_story'));
    assert.equal(kept.journal.answers.length, 1);
    assert.deepEqual(errors, []);
  },
);

test(
  'story UI: switched on, the box asks the most interesting question, and an answer shapes the next one',
  { skip, timeout: 60_000 },
  async () => {
    const { w, d, click, errors, records } = await page();
    const U = w.T.UI;
    const T = w.T;
    // a moment the box noticed: a pilot on the brink
    U.story.journal = T.storyKeepBeats(T.newStoryJournal(), [{ kind: 'brink', hero: 0, hp: 2, round: 3, score: 8 }], {
      names: ['Rosh'],
      place: 'Kelp Lagoon',
      at: '2026-12-12T00:00:00Z',
    });
    click('[data-act="storyOpen"]');
    click('[data-act="storyAsk"]');
    const q = d.querySelector('#storydock .sd-qt').textContent;
    assert.match(q, /Rosh was down to 2 vitality on Kelp Lagoon/);
    d.getElementById('storyText').value = 'She thought of Imra, who taught her to land in a gale.';
    click('[data-act="storyKeep"]');
    const [r] = records();
    assert.equal(r.kind, 'answer');
    assert.match(r.shown, /down to 2 vitality/);
    // the next question carries the answer on: the name it brought in, or the answer quoted back
    const next = d.querySelector('#storydock .sd-qt').textContent;
    assert.match(next, /Imra|taught her to land/);
    click('[data-act="storyAnother"]');
    assert.notEqual(d.querySelector('#storydock .sd-qt').textContent, next, 'Another question moves on');
    // the box's switch, Settings' and the Canon page's are one switch
    click('[data-act="storyAsk"]');
    assert.equal(U.canonAsks(), false);
    assert.ok(d.querySelector('#storydock .sd-q').hidden);
    assert.deepEqual(errors, []);
  },
);
