/* ============================================================================
   TUMULT — THE STORY BOX'S MEMORY (engine, pure)
   Garrett, 2026-12-12: no screen waits on a story question any more. A story box
   stays on every screen; players may type into it, opt into a question, or
   ignore it. It notices what happens in play (a pilot on the brink, a fall, a
   rise, a play the world added to, a crowd felled at once, an elite brought
   down) and keeps what players answer. When a player asks for a question, it
   picks the most interesting and most personal one from what happened since and
   from their own earlier answers, so the more they answer, the more their
   answers shape what comes next.

   Everything here is pure and deterministic: a journal is plain data that the
   UI keeps on the device (src/ui/storybox.js, localStorage tumult_v2_story);
   these functions read missions and journals and return new values.
   ========================================================================== */
(function (T) {
  const MAX_BEATS = 120;
  const MAX_ANSWERS = 300;
  const MAX_FRAGMENT = 90;
  T.STORY_TEXT_MAX = 500;

  /** A new, empty journal. */
  T.newStoryJournal = () => ({ v: 1, beats: [], answers: [], skips: {}, follows: {}, seq: 0 });

  /** A journal as it came out of storage, made safe to read (anything missing is filled in). */
  T.storyJournal = function (j) {
    const n = T.newStoryJournal();
    if (!j || typeof j !== 'object') return n;
    return {
      v: 1,
      beats: Array.isArray(j.beats) ? j.beats.filter((b) => b && b.kind).slice(-MAX_BEATS) : [],
      answers: Array.isArray(j.answers) ? j.answers.filter((a) => a && a.text).slice(-MAX_ANSWERS) : [],
      skips: j.skips && typeof j.skips === 'object' ? j.skips : {},
      follows: j.follows && typeof j.follows === 'object' ? j.follows : {},
      seq: j.seq | 0,
    };
  };

  /* ───────────── noticing: what happened in play ───────────── */

  /** How interesting each kind of moment is, and what one is called. */
  T.STORY_BEATS = {
    bigkill: { score: 9, name: 'an elite brought down' },
    brink: { score: 8, name: 'a pilot on the brink' },
    clutch: { score: 8, name: 'a win by a thread' },
    down: { score: 7, name: 'a pilot down' },
    up: { score: 7, name: 'a pilot back on their feet' },
    multikill: { score: 7, name: 'a crowd felled at once' },
    combo: { score: 6, name: 'a play the world added to' },
    loss: { score: 6, name: 'a mission lost' },
    bighit: { score: 5, name: 'a huge blow' },
    flawless: { score: 4, name: 'a mission without a scratch' },
  };
  /** The lines the engine narrates that are only bookkeeping (as the mission screen's combo marks read them). */
  const ROUTINE = [/ strikes a .* for \d+\.$/, / collapses\.$/, / is destroyed\.$/, /^The (round|clock)/];
  const CATCH = [/holds fast/, /afterimage/, /outside time/, /fully blunted/];
  const brinkOf = (h) => Math.max(3, Math.floor(h.maxHp * 0.2));
  const BIG_HIT = 8;

  /** What the story box remembers of a mission between two looks at it. */
  T.storySnap = function (m) {
    return {
      id: String(m.seed) + '|' + (m.title || '') + '|' + (m.page || ''),
      round: m.round,
      phase: m.phase || '',
      logN: m.log.length,
      fxN: (m.fx || []).length,
      heroes: m.heroes.map((h) => (h ? { hp: h.hp, downed: !!h.downed } : null)),
      foes: m.enemies.filter((e) => e.alive).map((e) => e.uid),
      over: !!m.over,
    };
  };

  /**
   * The moments between two looks at a mission: [{ kind, hero, round, score, text, n, foe, hp }]. `before` is
   * a T.storySnap; `acting` is the hero who just moved, when the screen knows it. Pure.
   */
  T.storyBeats = function (before, m, acting) {
    if (!before || before.id !== T.storySnap(m).id) return [];
    const out = [];
    const add = (kind, hero, o) =>
      out.push(Object.assign({ kind, hero, round: m.round, score: T.STORY_BEATS[kind].score }, o || {}));
    // pilots: on the brink, down, up again
    m.heroes.forEach((h, i) => {
      const was = before.heroes[i];
      if (!h || !was) return;
      if (h.downed && !was.downed) add('down', i);
      else if (!h.downed && was.downed) add('up', i, { hp: h.hp });
      else if (!h.downed && h.hp <= brinkOf(h) && was.hp > brinkOf(h)) add('brink', i, { hp: h.hp });
    });
    // foes felled, big blows and the world's own lines: only for what a pilot did, not the foes' turn
    const pilotsTurn = before.round === m.round && !/enemy|end/.test(m.phase || '');
    const actor = acting != null && m.heroes[acting] ? acting : null;
    if (pilotsTurn && actor != null) {
      const fell = m.enemies.filter((e) => !e.alive && before.foes.includes(e.uid));
      const big = fell.find((e) => e.elite || e.boss);
      if (big) add('bigkill', actor, { foe: big.name });
      else if (fell.length >= 2) add('multikill', actor, { n: fell.length, foe: fell[0].name });
      const lines = m.log.slice(before.logN).filter((l) => l.who === 'dm' && !ROUTINE.some((re) => re.test(l.text)));
      const good = lines.filter((l) => !CATCH.some((re) => re.test(l.text)));
      if (good.length)
        add('combo', actor, {
          text: good[0].text,
          score: T.STORY_BEATS.combo.score + Math.min(2, good.length - 1) + (fell.length ? 1 : 0),
        });
      const hit = (m.fx || [])
        .slice(before.fxN)
        .filter((f) => f.t === 'dmg' && m.enemies.some((e) => e.uid === f.ent))
        .reduce((a, f) => Math.max(a, f.amount || 0), 0);
      if (hit >= BIG_HIT && !big) add('bighit', actor, { n: hit });
    }
    // the end of the mission
    if (m.over && !before.over) {
      if (!m.won) add('loss', m.heroes.findIndex((h) => h) || 0);
      else {
        const low = m.heroes
          .map((h, i) => [h, i])
          .filter(([h]) => h && !h.downed && h.hp <= brinkOf(h))
          .sort((a, b) => a[0].hp - b[0].hp)[0];
        if (low) add('clutch', low[1], { hp: low[0].hp });
        else if (m.heroes.every((h) => !h || h.hp >= h.maxHp)) add('flawless', 0);
      }
    }
    return out;
  };

  /**
   * Keep moments in the journal, each with the pilot's name, the place and when (`at`, an ISO time from the
   * screen). Returns the new journal; the oldest go past MAX_BEATS.
   */
  T.storyKeepBeats = function (journal, beats, where) {
    const j = T.storyJournal(journal);
    for (const b of beats) {
      j.seq++;
      j.beats.push(
        Object.assign({}, b, {
          id: 'b' + j.seq,
          name: (where.names && where.names[b.hero]) || 'The squad',
          place: where.place || 'the route',
          at: where.at || '',
          used: false,
        }),
      );
    }
    j.beats = j.beats.slice(-MAX_BEATS);
    return j;
  };

  /* ───────────── reading answers back ───────────── */

  /** The first sentence of an answer, short enough to quote back. */
  T.storyFragment = function (text) {
    let s = String(text || '')
      .replace(/\s+/g, ' ')
      .trim();
    const end = s.search(/[.!?](\s|$)/);
    if (end > 0) s = s.slice(0, end);
    if (s.length > MAX_FRAGMENT) s = s.slice(0, s.lastIndexOf(' ', MAX_FRAGMENT)).replace(/[,;:]$/, '') + '…';
    return s;
  };
  const STOP = new Set(
    'I The A An And But Then When Where What Who Why How They He She It We You Tumult Ark Heart Rally Shield Mark Field Link Wound Haste Blink Reveal Cleanse Anchor Thorns Heal Omni Mass Charge Space Time Yes No Not Never Always'.split(
      ' ',
    ),
  );
  /** Names an answer brings in (a capitalised word not at a sentence's start, and not a pilot of the squad). */
  T.storyNames = function (text, known) {
    const skip = new Set((known || []).map((k) => String(k).split(' ')[0]));
    const out = [];
    const re = /(^|[.!?]\s+|\S\s+)([A-Z][a-z]{2,})/g;
    let mo;
    while ((mo = re.exec(String(text || '')))) {
      const atStart = mo[1] === '' || /[.!?]/.test(mo[1]);
      const w = mo[2];
      if (atStart || STOP.has(w) || skip.has(w) || out.includes(w)) continue;
      out.push(w);
    }
    return out;
  };

  /* ───────────── asking: the most interesting, most personal question ───────────── */

  const pick = (list, k) => list[((k % list.length) + list.length) % list.length];
  const hashOf = (s) => {
    let h = 0;
    for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0;
    return Math.abs(h);
  };
  /** What happened, in a sentence (no question), for a moment. */
  function said(b) {
    const at = b.place ? ' on ' + b.place : '';
    switch (b.kind) {
      case 'brink':
        return `${b.name} was down to ${b.hp} vitality${at}`;
      case 'down':
        return `${b.name} went down${at}`;
      case 'up':
        return `${b.name} got back up${at}`;
      case 'combo':
        return `${b.name} pulled off a play the world itself remarked on${at}: “${b.text}”`;
      case 'multikill':
        return `${b.name} brought down ${b.n} foes in one go${at}`;
      case 'bigkill':
        return `${b.name} felled the ${b.foe}${at}`;
      case 'bighit':
        return `${b.name} landed a ${b.n}-point blow${at}`;
      case 'clutch':
        return `the squad won${at} with ${b.name} on ${b.hp} vitality`;
      case 'loss':
        return `${b.place || 'The mission'} was lost`;
      case 'flawless':
        return `the squad came through${at} without a scratch`;
      default:
        return `${b.name} was there${at}`;
    }
  }
  /** The questions a moment raises, by kind. */
  const ASK = {
    brink: ['What went through their head?', 'What kept them standing?', 'Who were they fighting to get back to?'],
    down: ['Who did they think of as they fell?', 'What did they lose there?', 'What will they do differently?'],
    up: ['Who pulled them up, and what was said?', 'What made them get up?', 'Do they owe someone for it now?'],
    combo: ['Where did they learn a move like that?', 'Was it planned, or luck?', 'Who taught them to see that?'],
    multikill: ['How do they feel about it afterwards?', 'Is this who they want to be?', 'Who saw it?'],
    bigkill: ['What will they tell people about it?', 'What did it cost them?', 'Was it personal?'],
    bighit: ['Where does that strength come from?', 'What were they angry about?', 'Did it frighten them?'],
    clutch: ['What do they do when it is over?', 'Who do they tell first?', 'How close was it, really?'],
    loss: ['Who do they blame?', 'What did the place take from them?', 'What will they carry from it?'],
    flawless: ['Too easy, or exactly as planned?', 'Who do they credit?', 'What are they not telling the others?'],
  };
  /** Questions that carry an earlier answer on, by how many times it has been carried. */
  const FOLLOW = [
    'What happened next?',
    'Who else knows this?',
    'When did that start?',
    'What would they never admit about it?',
    'How has it changed them since?',
  ];
  const SPARK = [
    'What does {name} carry that nobody else sees?',
    'What is the one thing {name} would never do?',
    'Who taught {name} to fly?',
    'What does {name} want from this expedition?',
  ];

  /**
   * The question to ask now, or null: the highest-scoring of
   *   – a moment since the last answer (the most dramatic, the newest, the pilot most answered about),
   *     carrying on an earlier answer about the same pilot when there is one;
   *   – a follow-up on an earlier answer (quoting it back; a name it brought in comes back as its own question);
   *   – a spark about a pilot of the squad, when nothing has happened yet.
   * `ctx` = { names: [the squad's pilots], place }. Returns { id, text, about, beat, from, kind, score }.
   */
  T.storyQuestion = function (journal, ctx) {
    const j = T.storyJournal(journal);
    const names = (ctx && ctx.names) || [];
    const cands = [];
    const answersAbout = (name) => j.answers.filter((a) => a.about === name);
    const skips = (id) => j.skips[id] || 0;
    const add = (c) => cands.push(Object.assign(c, { score: c.score - 4 * skips(c.id) }));
    // moments
    const open = j.beats.filter((b) => !b.used);
    open.forEach((b, k) => {
      const recency = Math.max(0, 3 - (open.length - 1 - k));
      const mine = answersAbout(b.name);
      const personal = Math.min(3, mine.length) + (names.includes(b.name) ? 1 : 0);
      const ask = pick(ASK[b.kind] || ASK.brink, hashOf(b.id) + skips('beat:' + b.id));
      const head = said(b);
      const last = mine[mine.length - 1];
      if (last) {
        add({
          id: 'beat:' + b.id,
          kind: 'moment+answer',
          about: b.name,
          beat: b.id,
          from: last.id,
          text: `You told us ${b.name}: “${T.storyFragment(last.text)}”. Now ${head.charAt(0).toLowerCase() + head.slice(1)}. ${ask}`,
          score: b.score + recency + personal + 3,
        });
      } else
        add({
          id: 'beat:' + b.id,
          kind: 'moment',
          about: b.name,
          beat: b.id,
          text: `${head.charAt(0).toUpperCase() + head.slice(1)}. ${ask}`,
          score: b.score + recency + personal,
        });
    });
    // follow-ups on earlier answers
    j.answers.forEach((a, k) => {
      const done = j.follows[a.id] || 0;
      if (done >= 3 || String(a.text).trim().length < 8) return;
      const frag = T.storyFragment(a.text);
      const newest = Math.max(0, 2 - (j.answers.length - 1 - k));
      const inSquad = names.includes(a.about) ? 1 : 0;
      for (const who of T.storyNames(a.text, names.concat(a.about ? [a.about] : []))) {
        if (j.answers.some((x) => x.from === a.id && x.qid === 'name:' + a.id + ':' + who)) continue;
        add({
          id: 'name:' + a.id + ':' + who,
          kind: 'name',
          about: a.about,
          from: a.id,
          text: `You mentioned ${who}${a.about ? ` when you told us about ${a.about}` : ''}. Who is ${who} to them, and where are they now?`,
          score: 6 + newest + inSquad - done,
        });
      }
      add({
        id: 'follow:' + a.id + ':' + done,
        kind: 'follow',
        about: a.about,
        from: a.id,
        text: `You said${a.about ? ` of ${a.about}` : ''}: “${frag}”. ${pick(FOLLOW, done + hashOf(a.id))}`,
        score: 4 + Math.min(3, Math.floor(String(a.text).length / 60)) + newest + inSquad - 2 * done,
      });
    });
    // a spark, when nothing else is waiting
    names.forEach((n, i) =>
      add({
        id: 'spark:' + n + ':' + answersAbout(n).length,
        kind: 'spark',
        about: n,
        text: pick(SPARK, answersAbout(n).length + i).replace('{name}', n),
        score: 1 - answersAbout(n).length * 0.1,
      }),
    );
    if (!cands.length) return null;
    cands.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
    return cands[0];
  };

  /**
   * Keep what a player typed: an answer to `q` (from T.storyQuestion), or, with no question, a free note.
   * `o` = { text, about, at, place }. The moment asked about is used; the answer it followed is carried
   * one step further. Returns the new journal.
   */
  T.storyAnswer = function (journal, q, o) {
    const j = T.storyJournal(journal);
    const text = String((o && o.text) || '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .trim()
      .slice(0, T.STORY_TEXT_MAX);
    if (!text) return j;
    j.seq++;
    const a = {
      id: 'a' + j.seq,
      text,
      about: (q && q.about) || (o && o.about) || '',
      at: (o && o.at) || '',
      place: (o && o.place) || '',
    };
    if (q) {
      a.qid = q.id;
      a.q = q.text;
      if (q.from) a.from = q.from;
      if (q.beat) {
        a.beat = q.beat;
        const b = j.beats.find((x) => x.id === q.beat);
        if (b) b.used = true;
      }
      if (q.from) j.follows[q.from] = (j.follows[q.from] || 0) + 1;
    }
    j.answers.push(a);
    j.answers = j.answers.slice(-MAX_ANSWERS);
    return j;
  };

  /** Pass on a question: it falls behind the others (asked again only if nothing better is waiting). */
  T.storySkip = function (journal, q) {
    const j = T.storyJournal(journal);
    if (q && q.id) j.skips[q.id] = (j.skips[q.id] || 0) + 1;
    return j;
  };
})(typeof window !== 'undefined' ? (window.T = window.T || {}) : (global.T = global.T || {}));
