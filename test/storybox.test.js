'use strict';
/**
 * The story box's memory (2.150; Garrett, 2026-12-12): it notices moments in play and keeps answers, and picks
 * the most interesting, most personal question from what happened since and from earlier answers.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../tools/load')();

function scene(seed = 3) {
  const run = T.quickMission({ seed, type: 'swarm', tier: 1 });
  return { run, m: run.mission };
}
const where = (m) => ({ names: m.heroes.map((h) => h.name), place: 'Kelp Lagoon', at: '2026-12-12T00:00:00Z' });

test('a pilot on the brink, down and back up are noticed, each once', () => {
  const { m } = scene();
  const h = m.heroes[0];
  let s = T.storySnap(m);
  h.hp = 2;
  let b = T.storyBeats(s, m, 0);
  assert.deepEqual(
    b.map((x) => [x.kind, x.hero, x.hp]),
    [['brink', 0, 2]],
  );
  s = T.storySnap(m);
  assert.deepEqual(T.storyBeats(s, m, 0), [], 'nothing new, nothing noticed');
  T.damage(m, null, h, 99, { kind: 'true', trueDmg: true });
  b = T.storyBeats(s, m, 0);
  assert.equal(b[0].kind, 'down');
  s = T.storySnap(m);
  T.healUnit(m, h, 5);
  assert.equal(T.storyBeats(s, m, 1)[0].kind, 'up');
});

test('a play the world adds to is noticed as a combo, with the line the world said', () => {
  const { m } = scene();
  const h = m.heroes[0];
  const foe = T.liveEnemies(m)[0];
  const s = T.storySnap(m);
  m.log.push({ r: m.round, who: 'dm', text: 'The Biter is driven into the spores.' });
  m.log.push({ r: m.round, who: 'dm', text: 'The hero strikes a Biter for 3.' }); // bookkeeping, not a combo
  foe.alive = false;
  const b = T.storyBeats(s, m, 0);
  const c = b.find((x) => x.kind === 'combo');
  assert.ok(c, 'a combo');
  assert.equal(c.text, 'The Biter is driven into the spores.');
  assert.equal(c.score, T.STORY_BEATS.combo.score + 1, 'a felled foe makes it better');
  assert.equal(h.name.length > 0, true);
});

test('the foes’ turn is not the pilots’ combo, and a snap of another mission notices nothing', () => {
  const { m } = scene();
  const s = T.storySnap(m);
  m.phase = 'enemy';
  m.log.push({ r: m.round, who: 'dm', text: 'The Brute is driven into the hazard.' });
  assert.ok(!T.storyBeats(s, m, 0).some((x) => x.kind === 'combo'));
  const other = scene(9).m;
  assert.deepEqual(T.storyBeats(s, other, 0), []);
});

test('a real mission played to its end can be watched without changing it', () => {
  const H = require('../tools/harness').createHarness(T);
  const { m } = scene(5);
  const before = JSON.stringify(m);
  const s = T.storySnap(m);
  T.storyBeats(s, m, 0);
  assert.equal(JSON.stringify(m), before, 'looking changes nothing');
  H.playMission(m);
  const end = T.storyBeats(s, m, null);
  assert.ok(
    end.every((b) => T.STORY_BEATS[b.kind] && b.score > 0),
    'only known moments',
  );
  if (!m.won)
    assert.ok(
      end.some((b) => b.kind === 'loss'),
      'a lost mission is a moment',
    );
});

test('the most dramatic, newest moment is asked about first; a skip lets the next come up', () => {
  const { m } = scene();
  let j = T.storyKeepBeats(
    T.newStoryJournal(),
    [
      { kind: 'bighit', hero: 0, n: 9, score: 5 },
      { kind: 'down', hero: 1, score: 7 },
    ],
    where(m),
  );
  const q = T.storyQuestion(j, { names: where(m).names });
  assert.equal(q.kind, 'moment');
  assert.match(q.text, new RegExp(m.heroes[1].name + ' went down on Kelp Lagoon'));
  j = T.storySkip(j, q);
  const q2 = T.storyQuestion(j, { names: where(m).names });
  assert.notEqual(q2.id, q.id);
  assert.deepEqual(T.storyQuestion(j, { names: where(m).names }), q2, 'the same journal, the same question');
});

test('answers matter: a later moment about the same pilot quotes the answer back, and names come back', () => {
  const { m } = scene();
  const name = m.heroes[0].name;
  let j = T.storyKeepBeats(T.newStoryJournal(), [{ kind: 'brink', hero: 0, hp: 2, score: 8 }], where(m));
  let q = T.storyQuestion(j, { names: where(m).names });
  j = T.storyAnswer(j, q, { text: 'She thought of Imra, who taught her to land in a gale. Then she got up.' });
  assert.equal(j.beats[0].used, true, 'the moment is answered');
  // with nothing new, the answer is carried on: the name it brought in first
  q = T.storyQuestion(j, { names: where(m).names });
  assert.equal(q.kind, 'name');
  assert.match(q.text, /Who is Imra to them/);
  // a new moment about the same pilot comes with the answer quoted back
  j = T.storyKeepBeats(
    j,
    [{ kind: 'combo', hero: 0, text: 'The Biter is driven into the spores.', score: 6 }],
    where(m),
  );
  q = T.storyQuestion(j, { names: where(m).names });
  assert.equal(q.kind, 'moment+answer');
  assert.match(q.text, new RegExp(`You told us ${name}: “She thought of Imra, who taught her to land in a gale”`));
  assert.match(q.text, /The Biter is driven into the spores/);
});

test('with nothing to go on, a spark about a pilot of the squad; with no squad, nothing', () => {
  const { m } = scene();
  const q = T.storyQuestion(T.newStoryJournal(), { names: where(m).names });
  assert.equal(q.kind, 'spark');
  assert.ok(q.text.includes(m.heroes[0].name) || q.text.includes(m.heroes[1].name));
  assert.equal(T.storyQuestion(T.newStoryJournal(), { names: [] }), null);
});

test('a free note is kept without a question; empty words are not kept; the journal stays small and plain', () => {
  let j = T.storyAnswer(T.newStoryJournal(), null, { text: '  Rosh hums.  ', about: 'Rosh' });
  assert.deepEqual(
    j.answers.map((a) => [a.text, a.about, a.qid]),
    [['Rosh hums.', 'Rosh', undefined]],
  );
  assert.equal(T.storyAnswer(j, null, { text: '   ' }).answers.length, 1);
  for (let k = 0; k < 400; k++) j = T.storyAnswer(j, null, { text: 'note ' + k });
  assert.equal(j.answers.length, 300);
  assert.equal(JSON.stringify(T.storyJournal(JSON.parse(JSON.stringify(j)))), JSON.stringify(j));
  assert.deepEqual(T.storyJournal('garbage'), T.newStoryJournal());
});

test('a fragment is the first sentence, short enough to quote', () => {
  assert.equal(T.storyFragment('She never looks back. Not once.'), 'She never looks back');
  const long = 'word '.repeat(40);
  assert.ok(T.storyFragment(long).length <= 91);
  assert.ok(T.storyFragment(long).endsWith('…'));
  assert.deepEqual(T.storyNames('She owes Imra and the Ark. Then Tamsa left.', ['Rosh']), ['Imra']);
});
