/* ============================================================================
   TUMULT — THE STORY BOX (browser only)
   Garrett, 2026-12-12: "remove all times where the game gates you behind
   superfluous story questions. still accept them all the time with a static
   story box for adding story. and have that box ask a question if players opt
   in." No screen waits on a question any more (the draft, the end of a mission
   and Make a pilot used to ask). Instead this box sits in the corner of every
   screen: type into it whenever you like, switch on "Ask me questions" to be
   asked one, or leave it folded and never look at it.

   It notices what happens in play (src/engine/storybox.js: a pilot on the
   brink, a fall, a play the world added to, an elite brought down…) and keeps
   what players write, on this device (localStorage tumult_v2_story). When a
   player asks for a question it picks the most interesting and most personal
   one from what happened since and from their earlier answers, so the more they
   answer, the more their answers shape what comes next. What is kept also goes
   to the canon notes (src/ui/canon.js) as before, and in a mission to the round's
   line of story (T.addNote), so the chronicle keeps telling it.
   Nothing here reads or writes a rule.
   ========================================================================== */
(function (T) {
  const U = (T.UI = T.UI || {});
  const esc = (s) => U.esc(s);
  const KEY = 'tumult_v2_story';

  /** The journal and the box's own state: { journal, ask, open, q, draft }. */
  const S = (U.story = (() => {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    } catch {
      saved = {};
    }
    return { journal: T.storyJournal(saved.journal), ask: saved.ask === true, open: saved.open === true, q: null };
  })());
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ journal: S.journal, ask: S.ask, open: S.open }));
    } catch {
      /* no storage: the story lasts for this page */
    }
  }

  /* ───────────── what the box is about now ───────────── */
  const mission = () => (U.screen === 'mission' && U.run && U.run.mission) || null;
  const squadNames = () => ((U.run && U.run.heroes) || []).filter(Boolean).map((h) => h.name);
  function placeName() {
    const m = U.run && U.run.mission;
    if (m && m.page && T.PAGE_BY && T.PAGE_BY[m.page]) return T.PAGE_BY[m.page].name;
    return (m && m.title) || '';
  }
  /** The pilot the player is looking at: the selected one in a mission, else the first of the squad. */
  function focusHero() {
    const m = mission();
    if (m && U.ms) {
      // as the player's own pilot: the selected one, or their first when they look at someone else's
      const own = (j) => !U.run || T.mayActFor(U.run, U.seats, j);
      const i = m.heroes[U.ms.heroIdx] && own(U.ms.heroIdx) ? U.ms.heroIdx : m.heroes.findIndex((x, j) => x && own(j));
      if (i >= 0) return { h: m.heroes[i], i };
    }
    const h = ((U.run && U.run.heroes) || []).find(Boolean);
    return h ? { h, i: U.run.heroes.indexOf(h) } : null;
  }
  /** The canon subject for a pilot of the squad by name, or the world. */
  function subjectOf(name) {
    const h = ((U.run && U.run.heroes) || []).find((x) => x && x.name === name);
    const a = h && U.pilotOf ? U.pilotOf(h) : null;
    if (a && a.key && T.isCanonSubject('pilot:' + a.key)) return 'pilot:' + a.key;
    if (h && h.id && T.isCanonSubject('hero:' + h.id)) return 'hero:' + h.id;
    return 'world';
  }

  /* ───────────── noticing ───────────── */
  let snap = null;
  /** Look at the mission again: keep the moments since the last look. */
  U.storyTick = function () {
    const m = U.run && U.run.mission;
    if (!m) {
      snap = null;
      return;
    }
    const now = T.storySnap(m);
    if (snap && snap.id === now.id) {
      const beats = T.storyBeats(snap, m, U.ms ? U.ms.heroIdx : null);
      if (beats.length) {
        S.journal = T.storyKeepBeats(S.journal, beats, {
          names: m.heroes.map((h) => (h ? h.name : '')),
          place: placeName(),
          at: new Date().toISOString(),
        });
        save();
        if (S.ask && !S.q) refresh();
        else paintCount();
      }
    }
    snap = now;
  };
  // the mission screen redraws after every play: look then
  const upd = U.updateMission;
  if (upd)
    U.updateMission = function () {
      const r = upd.apply(this, arguments);
      U.storyTick();
      return r;
    };

  /* ───────────── the box ───────────── */
  function dock() {
    let el = document.getElementById('storydock');
    if (el) return el;
    el = document.createElement('aside');
    el.id = 'storydock';
    el.className = 'sdock';
    el.setAttribute('aria-label', 'Story');
    el.innerHTML = `<div class="sd-bar"><button class="sd-pill" data-act="storyOpen" aria-expanded="false"><span class="sd-ic" aria-hidden="true">✎</span><span class="sd-lab">Add to the story</span><span class="sd-n"></span></button></div>
      <div class="sd-panel" hidden>
        <div class="sd-head"><b>Story</b><span class="sd-about dim small"></span><label class="sd-ask small"><input type="checkbox" data-act="storyAsk"> Ask me questions</label><button class="ghost sm sd-x" data-act="storyClose" aria-label="Fold the story box">▾</button></div>
        <div class="sd-q" hidden><p class="sd-qt"></p><button class="linkish small" data-act="storyAnother">Another question</button></div>
        <textarea id="storyText" class="sd-text" rows="3" maxlength="${T.STORY_TEXT_MAX}" placeholder="Anything about your pilots, this place, what just happened… (optional)"></textarea>
        <div class="sd-foot"><span class="dim small sd-kept"></span><button class="primary sm" data-act="storyKeep">Keep</button></div>
      </div>`;
    document.body.appendChild(el);
    return el;
  }
  function paintCount() {
    const el = document.getElementById('storydock');
    if (!el) return;
    const waiting = S.journal.beats.filter((b) => !b.used).length;
    const n = el.querySelector('.sd-n');
    n.textContent = S.ask && waiting ? String(waiting) : '';
    n.title = waiting ? `${waiting} moment${waiting === 1 ? '' : 's'} to ask about` : '';
    el.querySelector('.sd-kept').textContent = S.journal.answers.length
      ? `${S.journal.answers.length} kept${waiting ? ` · ${waiting} moment${waiting === 1 ? '' : 's'} noticed` : ''}`
      : waiting
        ? `${waiting} moment${waiting === 1 ? '' : 's'} noticed`
        : 'Nothing kept yet';
  }
  /** Draw the box as it stands (it is built once and kept, so what is typed survives every redraw). */
  function refresh() {
    if (typeof document === 'undefined') return;
    const el = dock();
    el.classList.toggle('open', S.open);
    el.classList.toggle('in-mission', !!mission());
    el.querySelector('.sd-panel').hidden = !S.open;
    el.querySelector('.sd-pill').setAttribute('aria-expanded', String(S.open));
    el.querySelector('[data-act="storyAsk"]').checked = S.ask;
    if (S.ask && S.open && !S.q) S.q = T.storyQuestion(S.journal, { names: squadNames(), place: placeName() });
    const qb = el.querySelector('.sd-q');
    qb.hidden = !(S.ask && S.q);
    el.querySelector('.sd-qt').textContent = S.ask && S.q ? S.q.text : '';
    const f = focusHero();
    el.querySelector('.sd-about').textContent = f ? `about ${f.h.name}` : '';
    paintCount();
  }
  U.storyRefresh = refresh;
  /** Switch the questions on or off (the box's own switch, Settings and the Canon page all use this). */
  U.storySetAsk = function (on) {
    S.ask = !!on;
    S.q = null;
    save();
    refresh();
  };

  /** Keep what is typed: an answer to the question shown, or a note of its own. */
  function keep() {
    const box = document.getElementById('storyText');
    const text = box ? box.value.trim() : '';
    if (!text) return U.toast && U.toast('Write something first, or leave it.');
    const q = S.ask ? S.q : null;
    const f = focusHero();
    const about = (q && q.about) || (f && f.h.name) || '';
    S.journal = T.storyAnswer(S.journal, q, { text, about, at: new Date().toISOString(), place: placeName() });
    // the canon notes, as the questions used to send them
    if (U.canonKeep)
      U.canonKeep({
        subject: subjectOf(about),
        kind: q ? 'answer' : 'detail',
        claim: text,
        shown: q ? q.text : '',
        where: 'story:box',
        prompt: q ? String(q.id).slice(0, 40) : '',
        context: { about },
      });
    // in a mission, the round's line of story too, so the chronicle tells it
    const m = mission();
    if (m && !m.over && f && U.exec && (!U.run || T.mayActFor(U.run, U.seats, f.i)))
      U.exec({ op: 'note', hero: f.i, text: text.slice(0, T.NOTE_MAX) });
    box.value = '';
    S.q = null;
    save();
    refresh();
    if (U.toast) U.toast('Kept in the story.');
  }

  (U.ACTS = U.ACTS || []).push(function storyAct(act) {
    switch (act) {
      case 'storyOpen':
        S.open = !S.open;
        save();
        refresh();
        if (S.open) {
          const box = document.getElementById('storyText');
          if (box) box.focus();
        }
        return true;
      case 'storyClose':
        S.open = false;
        save();
        refresh();
        return true;
      case 'storyAsk':
        U.storySetAsk(!S.ask);
        return true;
      case 'storyAnother':
        if (S.q) S.journal = T.storySkip(S.journal, S.q);
        S.q = null;
        save();
        refresh();
        return true;
      case 'storyKeep':
        keep();
        return true;
    }
    return false;
  });
  if (typeof document !== 'undefined')
    document.addEventListener('keydown', (e) => {
      if (e.target && e.target.id === 'storyText' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        keep();
      }
    });

  // every screen draws the box (it lives outside the screen, so it is never redrawn away)
  const render = U.render;
  if (render)
    U.render = function () {
      const r = render.apply(this, arguments);
      refresh();
      return r;
    };
})(typeof window !== 'undefined' ? (window.T = window.T || {}) : (global.T = global.T || {}));
