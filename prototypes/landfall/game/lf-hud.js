/* ============================================================================
   TUMULT: LANDFALL — lf-hud.js (browser)
   LF.Hud: everything the player reads and clicks during a mission. DOM over the canvas.

     LF.Hud.mount(rootEl)      build the HUD inside rootEl (a div over the canvas) and load hud.css
     LF.Hud.unmount()          take it away again
     LF.Hud.frame(m, ui)       once an animation frame; touches the DOM only where something changed
     LF.Hud.events(list)       one sim tick's events: Terminal lines, floating numbers, the beat's flash
     LF.Hud.toggle(name, on)   open or shut a popover ('basic', 'shaper', 'track')
     LF.Hud.basics(on)         lf-main.js tells the HUD that B was pressed (it also reads ui.basics)
     LF.Hud.end(m, done)       lf-main.js asks for the end banner; done() is called when the player goes on
     LF.Hud.focus()            put the keyboard on the first card of the kit
     LF.Hud.keyOrder(h)        the kit's cards in key order: traits 1 to 9, then gear cards
     LF.Hud.addPanel(def)      a panel of your own: { ref, into, every, sig, html }
     LF.Hud.say(text, tone)    a line in the Terminal
     LF.Hud.perf(reset)        frame cost in milliseconds while LF.Hud.measure is true

   The HUD never writes to the mission: it reads m, and it acts through LF.Mission (arm, disarm, send, swap,
   pause, quit, project), the seam lf-main.js defines. String templates, one delegated click handler on
   data-act / data-arg, as the tabletop interface does. It reads the keyboard only inside its own overlays.
   Every engine string goes through LF.Run.text, so the page says beat, pilot and space.
   docs/hud.md says what is shown where and how to add a panel.
   ========================================================================== */
(function (g) {
  'use strict';
  const LF = (g.LF = g.LF || {});
  const doc = g.document;
  if (!doc) return; // browser only

  const HERE = (doc.currentScript && doc.currentScript.src) || '';
  const CSS_HREF = HERE ? HERE.replace(/[^/]*(\?.*)?$/, 'hud.css') : 'hud.css';
  const STORE_KEY = 'tumult_landfall_v1_hud';
  const now = () => (g.performance && g.performance.now ? g.performance.now() : Date.now());

  /* ───────────────────────────── small helpers ───────────────────────────── */
  const esc = (s) =>
    String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const E = () => g.T;
  const Mi = () => LF.Mission || null;
  const K = (name, dflt) => (LF.K && typeof LF.K[name] === 'number' ? LF.K[name] : dflt);
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  const EL_NAME = { M: 'Mass', C: 'Charge', S: 'Space', T: 'Time', O: 'Omni', eth: 'Ethereal' };
  const EL_ORDER = ['AP', 'M', 'C', 'S', 'T', 'O'];

  /* Engine words in Landfall's words, remembered: the same few hundred strings come round every redraw. */
  const textCache = new Map();
  function tx(s) {
    if (s == null || s === '') return '';
    const n = S.m && S.m.heroes ? S.m.heroes.length : 2;
    const key = n + '|' + s;
    let out = textCache.get(key);
    if (out === undefined) {
      out = LF.Run && typeof LF.Run.text === 'function' ? LF.Run.text(s, n) : String(s);
      // the tabletop's "turn" is a beat here, wherever the engine's own sentences still say it
      out = out
        .replace(/\buntil your next turn\b/g, 'until the downbeat')
        .replace(/\bthis turn\b/g, 'this beat')
        .replace(/\beach turn\b/gi, (w) => (w.charAt(0) === 'E' ? 'Each beat' : 'each beat'))
        .replace(/\bnext turn\b/g, 'next beat');
      if (textCache.size > 4000) textCache.clear();
      textCache.set(key, out);
    }
    return out;
  }

  /* ───────────────────────────── symbols ─────────────────────────────
     The drawn symbols are the tabletop's own (tumult-ui-data.js). They are put on the page once, as a sprite,
     and every use is a small <use>. A few plain shapes stand in when that file is missing. */
  const OWN = {
    'el.M': 'M2 20 12 4l10 16z',
    'el.C': 'M4 3h16l3 6-11 13L1 9z',
    'el.S': 'M12 1 22 9 12 23 2 9z',
    'el.T': 'M12 1l7 11-7 11-7-11z',
    'el.O': 'M12 1l3 7 8 1-6 5 2 9-7-5-7 5 2-9-6-5 8-1z',
    ap: 'M4 4h16v16H4zM8 8v8h8V8z',
    dot: 'M12 4l8 8-8 8-8-8z',
    'hud.chev': 'M4 8l8 8 8-8-2-2-6 6-6-6z',
    'hud.pause': 'M5 3h5v18H5zM14 3h5v18h-5z',
    'hud.you': 'M4 3 21 12 4 21z',
    'hud.down': 'M3 17h18v4H3zM10 3h4v7h4l-6 6-6-6h4z',
    'hud.lock': 'M12 2 22 12 12 22 2 12z',
    'hud.open': 'M12 2 22 12 12 22 2 12zm0 4-6 6 6 6 6-6z',
    'hud.met': 'M12 2 22 12 12 22 2 12zm-1.4 13.6 6-6-1.6-1.6-4.4 4.4-2-2L7 12z',
    'hud.lost': 'M5 3 12 10 19 3l2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z',
    'hud.warn': 'M12 2 23 21H1zm-1 6v7h2V8zm0 9v2h2v-2z',
    'hud.term': 'M2 4h20v16H2zm2 3v10h16V7zm2 2 4 3-4 3zm6 5h5v2h-5z',
    'hud.away': 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm-1 2h2v5l4 2-1 2-5-3z',
  };
  const SPRITE_KEYS = /^(el\.|kw\.|basic\.|obj\.|verb\.|hud\.)|^(ap|crystal|dot)$/;
  const symId = (key) => 'lfh-i-' + key.replace(/[^a-zA-Z0-9]/g, '-');
  const known = {};
  function spriteHtml() {
    const U = E() && E().UI;
    const all = Object.assign({}, OWN, (U && U.ICON_PATHS) || {});
    let out = '';
    Object.keys(all).forEach((key) => {
      if (!SPRITE_KEYS.test(key)) return;
      const ps = Array.isArray(all[key]) ? all[key] : [all[key]];
      known[key] = true;
      out += `<symbol id="${symId(key)}" viewBox="0 0 24 24">${ps.map((d) => `<path fill-rule="evenodd" d="${d}"/>`).join('')}</symbol>`;
    });
    return `<svg class="lfh-sprite" width="0" height="0" aria-hidden="true" focusable="false">${out}</svg>`;
  }
  const icCache = {};
  function ic(key, cls) {
    const k = key + '|' + (cls || '');
    return (
      icCache[k] ||
      (icCache[k] =
        `<svg class="lfh-i${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#${symId(known[key] ? key : 'dot')}"/></svg>`)
    );
  }
  const kbd = (k) => `<kbd class="lfh-key">${esc(k)}</kbd>`;
  /** A cost as pips: one hollow square an action point, one element symbol an etherion. */
  function pips(ap, eln, elt) {
    let s = '';
    for (let i = 0; i < ap; i++) s += ic('ap', 'lfh-pip pip-ap');
    for (let i = 0; i < eln; i++) s += ic('el.' + elt, 'lfh-pip lfh-el-' + elt);
    return s || '<span class="lfh-free">Free</span>';
  }
  const costWords = (ap, eln, elt) => {
    const bits = [];
    if (ap) bits.push(ap + ' AP');
    if (eln) bits.push(eln + ' ' + (EL_NAME[elt] || elt));
    return bits.length ? bits.join(' + ') : 'Free';
  };

  /* ───────────────────────────── state of the HUD itself (never of the mission) ───────────────────────────── */
  const S = {
    root: null,
    el: {}, // the parts of the skeleton, by data-ref
    m: null,
    ui: null,
    n: 0, // frames drawn
    sig: {}, // last signature drawn, by panel
    dirty: true, // draw every panel on the next frame
    w: 'wide', // 'wide' | 'mid' | 'narrow'
    fold: {}, // the player's own folds, by panel; unset follows the width
    open: null, // the popover that is open: 'basic' | 'shaper' | 'track'
    lines: [], // the Terminal
    lineN: 0,
    floaters: [],
    labels: new Map(), // uid -> { el, sig, tf, on }
    tip: null, // { key, anchor }
    hints: { seen: {}, now: null, at: 0 },
    said: {}, // once-only Terminal warnings of this mount
    confirm: false, // the pause menu is asking about leaving
    veil: '', // 'pause' | 'end' | ''
    doneSent: false,
    onDone: null, // lf-main's own way on from the end banner, when it asked for the banner
    overAt: 0, // when this HUD first saw the mission over
    endShown: false,
    names: {}, // uid -> name, kept for units that have since left the mission
    lastFocus: null,
    no: { text: '', until: 0 },
    beatFlash: 0,
    measure: false,
    cost: [],
    cssReady: false,
  };

  const store = {
    read() {
      try {
        const st = LF.App && LF.App.store;
        const raw = st ? st.get(STORE_KEY) : g.localStorage.getItem(STORE_KEY);
        const v = raw ? JSON.parse(raw) : null;
        return v && typeof v === 'object' ? v : {};
      } catch (e) {
        return {};
      }
    },
    write() {
      const raw = JSON.stringify({ fold: S.fold, hints: Object.keys(S.hints.seen) });
      try {
        const st = LF.App && LF.App.store;
        if (st) st.set(STORE_KEY, raw);
        else g.localStorage.setItem(STORE_KEY, raw);
      } catch (e) {
        /* storage refused: the folds and hints last for this visit */
      }
    },
  };
  const hintsOn = () => !(LF.App && LF.App.prefs && LF.App.prefs.hints === false);
  const reduced = () => !!(g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ───────────────────────────── reading the mission ───────────────────────────── */
  function flownOf(m, ui) {
    const hs = m.heroes || [];
    const uid = ui && ui.flown;
    for (let i = 0; i < hs.length; i++) if (hs[i].uid === uid) return hs[i];
    return hs.find((h) => !h.downed) || hs[0] || null;
  }
  function unitOf(m, uid) {
    if (uid == null) return null;
    if (typeof uid === 'object') return uid;
    const lists = [m.heroes, m.enemies, m.decoys, m.pets];
    for (let l = 0; l < lists.length; l++) {
      const a = lists[l] || [];
      for (let i = 0; i < a.length; i++) if (a[i].uid === uid) return a[i];
    }
    return null;
  }
  const nameOf = (m, uid) => {
    const u = unitOf(m, uid);
    return u
      ? u.kind === 'decoy'
        ? 'the decoy'
        : u.name
      : (uid != null && typeof uid !== 'object' && S.names[uid]) || '';
  };
  const vehicleOf = (m, h) =>
    h && h.ride != null && m.vehicles ? m.vehicles.find((v) => v.uid === h.ride) || null : null;
  const vehicleDef = (v) =>
    (E().VEHICLE_BY && E().VEHICLE_BY[v.type]) || { name: v.type, seats: 1, hull: v.hull, cards: [] };
  const ridersOf = (m, v) => (m.heroes || []).filter((h) => h.ride === v.uid);
  const spaces = (d) => Math.round((d / K('SPACE', 0.08)) * 10) / 10;

  /** The kit's cards in key order: trait cards first (keys 1 to 9), then gear cards. */
  function keyOrder(h) {
    const T = E();
    const traits = [];
    const gear = [];
    (h.cards || []).forEach((c) => (T.CARD[c] && T.CARD[c].gear ? gear : traits).push(c));
    return traits.concat(gear);
  }

  const STATE_NAMES = {
    Engines: 'Each beat',
    Weak: 'Weakened',
    Located: 'Revealed',
    Preempt: 'Shield (next hit)',
    StatusImmune: 'Cleansed',
    Freecast: 'Haste (free card)',
    HazardImmune: 'Hazard-proof',
  };
  /** Every state on a unit as { k, name, val, t, tone, icon, tip }, Shield first. */
  function statesOf(u) {
    const T = E();
    const U = T.UI || {};
    const out = [];
    const st = u.states || {};
    const push = (k, v) => {
      const kw = U.kwOfState ? U.kwOfState(k) : null;
      let val = null;
      if (v && typeof v === 'object' && !Array.isArray(v))
        val =
          v.v != null
            ? v.v
            : v.n != null
              ? v.n
              : v.next != null
                ? v.next
                : v.each != null
                  ? v.each
                  : v.bonus != null
                    ? v.bonus
                    : null;
      let t = null;
      if (Array.isArray(v)) v.forEach((x) => x && typeof x.t === 'number' && x.t < 90 && (t = Math.max(t || 0, x.t)));
      else if (v && typeof v.t === 'number' && v.t < 90) t = v.t;
      let tip = '';
      try {
        tip = tx(T.describeState(k, v));
      } catch (e) {
        tip = k;
      }
      out.push({
        k,
        name: STATE_NAMES[k] || (U.stateName ? U.stateName(k) : k),
        val,
        t,
        tone: kw ? kw.tone : 'neutral',
        icon: kw && known[kw.icon] ? kw.icon : 'dot',
        tip,
      });
    };
    if (st.Shield) push('Shield', st.Shield);
    else if (u.kind === 'enemy' && u.shield > 0) push('Shield', { v: u.shield, t: 99, all: false });
    Object.keys(st).forEach((k) => k !== 'Shield' && st[k] != null && push(k, st[k]));
    return out;
  }
  const lasts = (t) => (t == null ? '' : t <= 1 ? 'Ends at the downbeat.' : t + ' beats left.');
  function chipHtml(s, tipKey) {
    return `<span class="lfh-chip tone-${s.tone}"${tipKey ? ` data-tip="${esc(tipKey)}"` : ''}>${ic(s.icon)}<span>${esc(s.name)}${s.val != null ? ' ' + s.val : ''}</span>${s.t != null ? `<span class="lfh-chip-t">${s.t}</span>` : ''}</span>`;
  }

  /** A card as the squad screen reads it, at the pilot's own P and E. Remembered by pilot, card and levels. */
  const viewCache = new Map();
  function cardView(h, cid) {
    const T = E();
    const up = (h.up && h.up[cid]) || [0, 0];
    const n = S.m && S.m.heroes ? S.m.heroes.length : 2;
    const key = h.uid + '|' + cid + '|' + up[0] + up[1] + '|' + n;
    let v = viewCache.get(key);
    if (v) return v;
    if (LF.Run && typeof LF.Run.card === 'function') v = LF.Run.card(h, cid, n);
    else {
      const c = T.CARD[cid] || { name: cid };
      const keys = T.faceKeys ? T.faceKeys(cid) : ['P', 'E'];
      v = {
        id: cid,
        name: c.name,
        kind: c.gear ? 'gear' : 'trait',
        el: c.el || 'O',
        elName: EL_NAME[c.el] || '',
        clade: '',
        p: up[0],
        e: up[1],
        pCap: 3,
        eCap: 3,
        faces: keys
          .filter((k) => c[k])
          .map((k) => {
            const f = c[k];
            const eth = T.isEthFace ? T.isEthFace(k) : k === 'E';
            return {
              key: k,
              ethereal: eth,
              n: f.n,
              ap: f.ap || 0,
              el: f.el || 0,
              elKey: f.elt || c.el,
              cd: f.cd || 0,
              dur: f.dur || 0,
              txt: tx(typeof f.txt === 'function' ? f.txt(up[0], Math.max(up[1], eth ? 1 : 0)) : f.txt || ''),
              awake: !eth || up[1] >= 1,
            };
          }),
      };
    }
    if (viewCache.size > 400) viewCache.clear();
    viewCache.set(key, v);
    return v;
  }

  /** What is missing to pay a cost, in words: "1 AP", "1 Charge", "1 AP + 1 Charge". '' when it can be paid. */
  function missing(h, ap, elt, eln) {
    const T = E();
    const bits = [];
    const needAp = Math.max(0, (ap || 0) - T.apValue(h));
    if (needAp) bits.push(needAp + ' AP');
    if (eln) {
      const have = elt === 'O' ? T.omniCount(h) : T.elCount(h, elt) + T.omniCount(h);
      if (eln > have) bits.push(eln - have + ' ' + (EL_NAME[elt] || elt));
    }
    return bits.join(' + ');
  }
  /** One face's state: { s: 'ok'|'away'|'burnt'|'asleep'|'seat'|'poor'|'down'|'over', why, n } */
  function faceState(m, h, cid, fk) {
    const T = E();
    const card = T.CARD[cid];
    const f = card && card[fk];
    if (!f) return { s: 'poor', why: 'Not in this kit' };
    if (m.over) return { s: 'over', why: 'The mission is over' };
    if (h.downed) return { s: 'down', why: 'Down: an ally Rallies you for 2 AP' };
    const tr = (h.track || []).find((t) => t.card === cid);
    if (tr) {
      if (tr.phase === 'burnt') return { s: 'burnt', why: 'Burnt: gone for this mission' };
      const n = tr.left + (tr.phase === 'dur' ? tr.cd : 0);
      return { s: 'away', n, why: 'Away: back at beat ' + (m.round + n) };
    }
    if (!T.faceAwake(h, cid, fk)) return { s: 'asleep', why: 'Asleep: awakens at E 1' };
    if (h.ride != null && T.isMountedFace && !T.isMountedFace(card, fk)) return { s: 'seat', why: 'Not from a seat' };
    const elt = f.elt || card.el;
    if (!T.canPay(h, f.ap || 0, elt, f.el || 0))
      return {
        s: 'poor',
        why: 'Needs ' + (missing(h, f.ap, elt, f.el || 0) || 'more dice'),
        asAp: !!(T.payableAsAP && T.payableAsAP(h, f.ap || 0, elt, f.el || 0)),
      };
    if (LF.Play && typeof LF.Play.action === 'function') {
      // the sim's own gate, everything but the aim: it may know a reason this file does not
      const r = safe(() => LF.Play.action(m, { t: 'face', uid: h.uid, card: cid, face: fk }));
      if (r && r.ok === false && r.why) return { s: 'poor', why: cap(tx(r.why)) };
    }
    return { s: 'ok', why: '' };
  }
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const gearIndex = (h, cid) => (h.gear || []).findIndex((x) => 'gear~' + x.id === cid);
  /** A gear ability's state. One with a cooldown is a face of the gear's card; one without is used from the gear. */
  function gearState(m, h, gi, ai) {
    const T = E();
    const gr = h.gear[gi];
    const def = T.GEAR_BY[gr.id];
    const ab = def.abilities[ai];
    const cid = 'gear~' + gr.id;
    if (T.onGearCard && T.onGearCard(ab)) {
      const fk = (T.faceKeys ? T.faceKeys(cid) : ['P', 'P2']).find(
        (k) => T.CARD[cid] && T.CARD[cid][k] && T.CARD[cid][k].ability === ai,
      );
      if (fk) return faceState(m, h, cid, fk);
    }
    if (m.over) return { s: 'over', why: 'The mission is over' };
    if (h.downed) return { s: 'down', why: 'Down: an ally Rallies you for 2 AP' };
    if (ab.omni && T.omniCount(h) < ab.omni) return { s: 'poor', why: 'Needs ' + (ab.omni - T.omniCount(h)) + ' Omni' };
    const r = T.canUseGear ? safe(() => T.canUseGear(m, h, gi, ai)) : { ok: true };
    return r && r.ok ? { s: 'ok', why: '' } : { s: 'poor', why: cap(tx((r && r.why) || 'not now')) };
  }
  function isArmed(ui, a) {
    const b = ui && ui.armed;
    if (!b || !a) return false;
    if (a.kind === 'face') return b.kind === 'face' && b.card === a.card && (b.face || 'P') === a.face;
    if (a.kind === 'gear') return b.kind === 'gear' && b.gear === a.gear && (b.i | 0) === a.i;
    if (a.kind === 'basic') return b.kind === 'basic' && b.key === a.key;
    if (a.kind === 'shape') return b.kind === 'shape' && b.cast === a.cast;
    if (a.kind === 'vcard') return b.kind === 'vcard' && (b.i | 0) === a.i;
    return false;
  }

  /* ───────────────────────────── the Shaper ───────────────────────────── */
  const CASTS = [
    {
      el: 'M',
      key: 'Z',
      cast: 'raise',
      n: 'Raise',
      txt: 'A mound 3 m across and 2.5 m high: cover, a windbreak, an island, a step.',
    },
    { el: 'M', key: 'Shift Z', cast: 'blast', n: 'Blast', txt: 'A crater 4 m across.' },
    { el: 'C', key: 'X', cast: 'rift', n: 'Rift', txt: 'A trench 12 m long toward the cursor.' },
    { el: 'C', key: 'Shift X', cast: 'shatter', n: 'Shatter', txt: 'Breaks an area into rough ground.' },
    { el: 'S', key: 'C', cast: 'bore', n: 'Bore', txt: 'A tunnel 10 m along the aim, through anything.' },
    {
      el: 'S',
      key: 'Shift C',
      cast: 'shove',
      n: 'Shove',
      txt: 'Slides the ground, and whoever stands on it, 1 space.',
    },
    { el: 'T', key: 'V', cast: 'melt', n: 'Melt', txt: 'Smooths and heals the land.' },
    { el: 'T', key: 'Shift V', cast: 'twist', n: 'Twist', txt: 'Gently turns the ground and whoever stands on it.' },
  ];
  const castOf = (name) => CASTS.find((c) => c.cast === name) || null;
  const canCast = (h, el) => !!h && !h.downed && E().elCount(h, el) + E().omniCount(h) > 0;

  /* ───────────────────────────── the skeleton ───────────────────────────── */
  function skeleton() {
    return `${spriteHtml()}
<div class="lfh-world" data-ref="world">
  <div class="lfh-labels" data-ref="labels" aria-hidden="true"></div>
  <div class="lfh-floats" data-ref="floats" aria-hidden="true"></div>
  <div class="lfh-prompt" data-ref="prompt" hidden></div>
</div>
<div class="lfh-veil" data-ref="veil" hidden></div>
<div class="lfh-chrome" data-ref="chrome">
  <header class="lfh-top" data-ref="top">
    <div class="lfh-beatn"><span>Beat</span><b data-ref="beatN">1</b></div>
    <div class="lfh-barwrap">
      <div class="lfh-bar" data-ref="bar" role="img" aria-label="The beat">
        <i class="lfh-bar-zone"></i><i class="lfh-bar-fill" data-ref="fill"></i><i class="lfh-bar-notch"></i><i class="lfh-bar-end"></i>
      </div>
      <div class="lfh-bar-words" aria-hidden="true"><span class="w-move">Move</span><span class="w-plant" data-ref="plantW">Plant</span><span class="w-down">Downbeat</span></div>
    </div>
    <div class="lfh-clock" data-ref="clock"></div>
    <button class="lfh-btn lfh-pause" data-act="hud.pause" data-tip="t:pause" aria-label="Pause">${ic('hud.pause')}<span class="lfh-wide-only">Pause</span>${kbd('Esc')}</button>
  </header>
  <div class="lfh-left" data-ref="left">
    <section class="lfh-panel lfh-obj" data-ref="obj" aria-label="Objective"></section>
    <section class="lfh-squad" data-ref="squad" aria-label="Squad"></section>
  </div>
  <section class="lfh-panel lfh-term" data-ref="term" aria-label="Terminal"></section>
  <div class="lfh-hint" data-ref="hint" hidden></div>
  <section class="lfh-bottom" data-ref="bottom">
    <div class="lfh-no" data-ref="no" role="status" aria-live="polite"></div>
    <div class="lfh-mid" data-ref="mid">
      <div class="lfh-panel lfh-dice" data-ref="dice" aria-label="Dice"></div>
      <div class="lfh-panel lfh-track" data-ref="track" aria-label="Track"></div>
      <div class="lfh-panel lfh-shaper" data-ref="shaper" aria-label="The Shaper"></div>
      <div class="lfh-acts" data-ref="acts"></div>
    </div>
    <div class="lfh-cards" data-ref="cards" role="group" aria-label="Kit"></div>
  </section>
  <div class="lfh-panel lfh-pop lfh-basic" data-ref="basic" aria-label="Basic actions" hidden></div>
</div>
<div class="lfh-aim" data-ref="aim" aria-hidden="true" hidden></div>
<div class="lfh-tip" data-ref="tip" role="tooltip" id="lfh-tip" hidden></div>`;
  }

  /* ───────────────────────────── panels: a signature, and the markup when it changes ───────────────────────────── */
  const folded = (name) =>
    S.fold[name] != null ? !!S.fold[name] : S.w === 'narrow' && (name === 'obj' || name === 'term');
  /* which panels are popovers at this width: the Shaper below 1200 px, the track below 700 px */
  const asPop = (name) =>
    name === 'basic' ? true : name === 'shaper' ? S.w !== 'wide' : name === 'track' ? S.w === 'narrow' : false;
  const foldBtn = (name, label, extra) =>
    `<button class="lfh-fold" data-act="hud.fold" data-arg="${name}" aria-expanded="${folded(name) ? 'false' : 'true'}"><span class="lfh-kick">${label}</span>${extra || ''}${ic('hud.chev', 'lfh-chev')}</button>`;

  /* ── objective ── */
  function objLines(m) {
    // the objective's own registry entry speaks first; without it the engine's counters are read here
    const ob = m.objective || {};
    const def = typeof LF.objective === 'function' ? safe(() => LF.objective(ob.kind)) : null;
    if (def && typeof def.hud === 'function') {
      const r = safe(() => def.hud(m));
      if (r && r.length)
        return r.map((l) => {
          if (typeof l === 'string') return { label: tx(l) };
          const have = l.have != null ? l.have : l.n != null ? l.n : typeof l.done === 'number' ? l.done : l.value;
          const need = l.need != null ? l.need : l.of != null ? l.of : l.total;
          return { label: tx(l.label || l.text || ''), have, need, met: l.met === true || l.done === true };
        });
    }
    const out = [];
    const T = E();
    if (ob.kind === 'hold') out.push({ label: 'Beats held', have: ob.held, need: ob.need });
    else if (ob.kind === 'vault') {
      out.push({ label: 'Seals broken', have: ob.done, need: ob.need });
      out.push({ label: 'Lever cranked (drops a ramp)', have: ob.leverDone, need: ob.leverNeed });
    } else if (ob.kind === 'find') {
      out.push({ label: ob.found ? 'The real cache is found' : 'The real cache is not found yet', met: !!ob.found });
      out.push({ label: 'Dug out', have: ob.done, need: ob.need });
    } else if (ob.kind === 'valve') out.push({ label: 'Valve channelled', have: ob.done, need: ob.need });
    else if (ob.kind === 'salvage')
      out.push({ label: 'Crates brought in (of ' + ob.total + ')', have: ob.done, need: ob.need });
    else if (ob.kind === 'survey')
      out.push({
        label: (m.archetype === 'crossing' ? 'Signal posts lit' : 'Marks tagged') + ' (of ' + ob.total + ')',
        have: ob.done,
        need: ob.need,
      });
    else if (ob.kind === 'kill') {
      (m.enemies || [])
        .filter((e) => e.type === ob.target)
        .forEach((e) =>
          out.push({
            label: e.name + (e.alive ? '' : ' destroyed'),
            have: Math.max(0, e.hp),
            need: e.maxHp,
            unit: 'vitality',
            met: !e.alive,
          }),
        );
      const sp = (m.enemies || []).filter((e) => e.type === 'spawner');
      if (ob.target === 'heart' && sp.length)
        out.push({ label: 'Spawners standing', have: sp.filter((e) => e.alive).length, need: sp.length, unit: 'left' });
    }
    return out;
  }
  function safe(fn) {
    try {
      return fn();
    } catch (e) {
      return null;
    }
  }
  function bonusProgress(m, b) {
    if (b.id === 'kills' && b.kills) return Math.min(b.kills, (m.stats && m.stats.kills) || 0) + ' / ' + b.kills;
    return '';
  }
  function objData(m) {
    const ob = m.objective || {};
    return {
      title: tx(m.title || ''),
      text: tx(ob.text || ''),
      lines: objLines(m),
      bonus: (m.bonus || []).map((b) => ({ text: tx(b.text), achieved: b.achieved, prog: bonusProgress(m, b) })),
    };
  }
  function htmlObj(m) {
    const d = objData(m);
    const first = d.lines.find((l) => l.need != null);
    const head = `<b class="lfh-obj-title">${esc(d.title || 'Objective')}</b>${first ? `<span class="lfh-num">${first.have} / ${first.need}</span>` : ''}`;
    const lines = d.lines
      .map((l) => {
        const pct = l.need ? Math.max(0, Math.min(100, Math.round((100 * l.have) / l.need))) : 0;
        return `<li class="${l.met ? 'is-met' : ''}"><span class="lfh-obj-l">${esc(l.label)}</span>${l.need != null ? `<b class="lfh-num">${l.have} / ${l.need}</b><span class="lfh-meter"><i style="width:${pct}%"></i></span>` : l.met ? ic('hud.met') : ''}</li>`;
      })
      .join('');
    const bonus = d.bonus
      .map((b) => {
        const st = b.achieved === true ? 'met' : b.achieved === false ? 'lost' : 'open';
        const word = st === 'met' ? 'Met' : st === 'lost' ? 'Lost' : 'Open';
        return `<li class="is-${st}">${ic('hud.' + st)}<span class="lfh-sr">${word}: </span><span>${esc(b.text)}</span>${b.prog ? `<b class="lfh-num">${b.prog}</b>` : ''}</li>`;
      })
      .join('');
    return `${foldBtn('obj', 'Objective', head)}
      <div class="lfh-body"><p class="lfh-obj-text">${esc(d.text)}</p>
      ${lines ? `<ul class="lfh-obj-lines">${lines}</ul>` : ''}
      ${bonus ? `<p class="lfh-kick lfh-kick-2">Bonus goals</p><ul class="lfh-bonus">${bonus}</ul>` : ''}</div>`;
  }
  function sigObj(m) {
    const ob = m.objective || {};
    let s = folded('obj') + '|' + (m.title || '') + '|';
    for (const k in ob) if (k !== 'text' && typeof ob[k] !== 'object') s += ob[k] + ',';
    (m.bonus || []).forEach((b) => (s += '|' + b.achieved));
    s += '|' + ((m.stats && m.stats.kills) || 0);
    if (ob.kind === 'kill')
      (m.enemies || []).forEach((e) => (e.type === ob.target || e.type === 'spawner') && (s += '|' + e.hp + e.alive));
    if (typeof LF.objective === 'function') s += '|' + S.m.round + '|' + ((S.n / 30) | 0); // a registry's lines are asked again twice a second
    return s;
  }

  /* ── squad ── */
  function sigSquad(m, ui, h) {
    let s = (h ? h.uid : '') + '|' + S.w;
    (m.heroes || []).forEach((p) => {
      s +=
        '|' +
        p.uid +
        ',' +
        p.hp +
        ',' +
        p.maxHp +
        ',' +
        (p.downed ? 1 : 0) +
        ',' +
        (p.ride == null ? '' : p.ride) +
        ',' +
        E().apValue(p) +
        ',' +
        JSON.stringify(p.states || {}) +
        ((p.lf && p.lf.carry) || p.carrying ? 'c' : '');
    });
    return s;
  }
  function htmlSquad(m, ui, h) {
    const T = E();
    const many = (m.heroes || []).length > 1;
    return (m.heroes || [])
      .map((p) => {
        const flown = h && p.uid === h.uid;
        const pct = Math.max(0, Math.min(100, Math.round((100 * Math.max(0, p.hp)) / p.maxHp)));
        const chips = statesOf(p)
          .map((s) => chipHtml(s, 'st:' + p.uid + ':' + s.k))
          .join('');
        const v = vehicleOf(m, p);
        const carry = (p.lf && p.lf.carry) || p.carrying;
        const extra =
          (v
            ? `<span class="lfh-chip tone-neutral">${ic('kw.mounted')}<span>${esc(vehicleDef(v).name)}</span></span>`
            : '') + (carry ? `<span class="lfh-chip tone-neutral">${ic('obj.crate')}<span>Crate</span></span>` : '');
        const label = `${p.name}, vitality ${Math.max(0, p.hp)} of ${p.maxHp}${p.downed ? ', down' : ''}${flown ? ', you fly this pilot' : many ? ', fly this pilot' : ''}`;
        return `<button class="lfh-pilot${flown ? ' is-flown' : ''}${p.downed ? ' is-down' : ''}${p.hp * 2 < p.maxHp ? ' is-low' : ''}" data-act="hud.fly" data-arg="${p.uid}" aria-pressed="${flown ? 'true' : 'false'}" aria-label="${esc(label)}" data-tip="pilot:${p.uid}">
          <span class="lfh-pilot-top">${flown ? ic('hud.you', 'lfh-you') : ''}<b>${esc(p.name)}</b>${flown ? '<span class="lfh-tag">You fly</span>' : ''}${p.downed ? `<span class="lfh-tag lfh-tag-down">${ic('hud.down')}Down</span>` : `<span class="lfh-pilot-ap">${T.apValue(p)} AP</span>`}</span>
          <span class="lfh-vit"><span class="lfh-hp"><i style="width:${pct}%"></i></span><span class="lfh-num">${Math.max(0, p.hp)} / ${p.maxHp}</span></span>
          ${chips || extra ? `<span class="lfh-chips">${chips}${extra}</span>` : ''}
        </button>`;
      })
      .join('');
  }

  /* ── dice ── */
  function sigDice(m, ui, h) {
    if (!h) return '';
    const T = E();
    return (
      h.uid +
      '|' +
      h.held.join('') +
      '|' +
      (h.heldDie || []).join('') +
      '|' +
      h.temp.join('') +
      '|' +
      h.pool +
      '|' +
      (T.rollPickNow ? T.rollPickNow(h).join('') : '') +
      '|' +
      (h.downed ? 1 : 0) +
      '|' +
      (m.over ? 1 : 0)
    );
  }
  const dieHtml = (face, kind, minted) =>
    `<span class="lfh-die f-${face}${kind && kind !== 'plain' ? ' from-el' : ''}${minted ? ' is-minted' : ''}">${ic(face === 'AP' ? 'ap' : 'el.' + face)}</span>`;
  function diceWords(faces) {
    const n = {};
    faces.forEach((f) => (n[f] = (n[f] || 0) + 1));
    return (
      EL_ORDER.filter((f) => n[f])
        .map((f) => n[f] + ' ' + (f === 'AP' ? 'AP' : EL_NAME[f]))
        .join(', ') || 'none'
    );
  }
  function htmlDice(m, ui, h) {
    if (!h) return '';
    const T = E();
    const held = h.held
      .map((f, i) => ({ f, k: (h.heldDie || [])[i] || 'plain' }))
      .sort((a, b) => EL_ORDER.indexOf(a.f) - EL_ORDER.indexOf(b.f));
    const bank = held.map((d) => dieHtml(d.f, d.k, false)).join('');
    const minted = h.temp.length
      ? `<span class="lfh-minted" data-tip="t:minted"><span class="lfh-minted-dice">${h.temp.map((f) => dieHtml(f, 'plain', true)).join('')}</span></span>`
      : '';
    // the element die of the next roll: one of the pilot's own kinds
    const set = T.diceSet ? T.diceSet(h) : [];
    const kinds = Object.keys(T.DICE || {}).filter((k) => k !== 'plain' && set.includes(k));
    const pool = T.poolDice ? T.poolDice(h) : [];
    const pick = T.rollPickNow ? T.rollPickNow(h) : [];
    const roll = T.RULES.ROLL || 4;
    const next = Math.min(roll, h.pool);
    const picker = kinds.length
      ? `<span class="lfh-pick" role="group" aria-label="Element die of the next roll"><span class="lfh-cap">${next ? `Next roll: ${Math.max(0, next - Math.min(1, pick.length))} plain +` : 'Next roll: none'}</span>${kinds
          .map((k) => {
            const left = pool.filter((d) => d === k).length;
            const on = pick.includes(k);
            const el = k === 'eth' ? 'O' : k;
            return `<button class="lfh-btn lfh-pickb${on ? ' is-on' : ''}" data-act="hud.pick" data-arg="${k}" aria-pressed="${on ? 'true' : 'false'}" aria-label="${EL_NAME[k]} die for the next roll, ${left} in the pool" data-tip="pick:${k}">${ic('el.' + el, 'lfh-el-' + el)}<span>${left}</span></button>`;
          })
          .join('')}${kbd('T')}</span>`
      : `<span class="lfh-pick"><span class="lfh-cap">Next roll: ${next ? plural(next, 'plain die', 'plain dice') : 'none'}</span></span>`;
    let note = '';
    if (h.temp.length)
      note += `<p class="lfh-note is-minted">${plural(h.temp.length, 'minted die', 'minted dice')} (dashed): gone at the downbeat.</p>`;
    if (!h.downed && !m.over) {
      if (h.pool === 0)
        note += `<p class="lfh-note is-warn" role="status">${ic('hud.warn')}Pool empty: no dice roll next beat. Spend banked dice and they go back to the pool.</p>`;
      else if (h.pool < roll)
        note += `<p class="lfh-note" role="status">${ic('hud.warn')}Only ${plural(h.pool, 'die', 'dice')} left in the pool: the next roll is ${h.pool}.</p>`;
    }
    const many = h.held.length + h.temp.length > 8;
    return `<div class="lfh-dice-row${many ? ' is-many' : ''}">
        <span class="lfh-ap" data-tip="t:ap"><b>${T.apValue(h)}</b><span>AP</span></span>
        <span class="lfh-bankwrap"><span class="lfh-bank" role="img" aria-label="Banked dice: ${diceWords(h.held)}${h.temp.length ? '. Minted, gone at the downbeat: ' + diceWords(h.temp) : ''}" data-tip="t:bank">${bank || '<span class="lfh-cap">No dice banked</span>'}</span>${minted}</span>
        <span class="lfh-pool${h.pool === 0 ? ' is-empty' : ''}" data-tip="t:pool"><b>${h.pool}</b><span>in pool</span></span>
      </div><div class="lfh-pickrow">${picker}</div>${note}`;
  }

  /* ── track ── */
  function sigTrack(m, ui, h) {
    if (!h) return '';
    let s = h.uid + '|' + m.round + '|' + asPop('track') + (S.open === 'track');
    (h.track || []).forEach((t) => (s += '|' + t.card + t.phase + t.left + ',' + t.cd));
    return s;
  }
  function awayList(m, h) {
    const T = E();
    const keys = keyOrder(h);
    return (h.track || []).map((t) => {
      const n = t.phase === 'burnt' ? 99 : t.left + (t.phase === 'dur' ? t.cd : 0);
      return {
        card: t.card,
        name: (T.CARD[t.card] || {}).name || t.card,
        key: keys.indexOf(t.card) + 1,
        phase: t.phase,
        left: t.left,
        n,
        back: m.round + n,
      };
    });
  }
  function htmlTrack(m, ui, h) {
    if (!h) return '';
    const cols = E().RULES.TRACK || 6;
    const away = awayList(m, h);
    let out = '';
    for (let c = 1; c <= cols; c++) {
      const here = away.filter((a) => a.phase !== 'burnt' && (a.n === c || (c === cols && a.n > cols)));
      out += `<li class="lfh-tcol${here.length ? ' has' : ''}"><span class="lfh-tcol-h">beat ${m.round + c}</span>${here
        .map(
          (a) =>
            `<span class="lfh-tpill is-${a.phase}" data-tip="track:${esc(a.card)}">${a.key ? `<i>${a.key}</i>` : ''}<span>${esc(a.name)}</span></span>`,
        )
        .join('')}</li>`;
    }
    const burnt = away.filter((a) => a.phase === 'burnt');
    return `<span class="lfh-kick">Track<small>cards away, and the beat each returns</small></span>
      <ol class="lfh-tcols">${out}</ol>${burnt.length ? `<p class="lfh-note">Burnt, gone for this mission: ${burnt.map((a) => esc(a.name)).join(', ')}</p>` : ''}`;
  }

  /* ── the Shaper ── */
  function sigShaper(m, ui, h) {
    if (!h) return '';
    const T = E();
    const a = ui.armed;
    return (
      h.uid +
      '|' +
      (h.downed ? 1 : 0) +
      '|' +
      ['M', 'C', 'S', 'T'].map((el) => (canCast(h, el) ? 1 : 0)).join('') +
      '|' +
      (a && a.kind === 'shape' ? a.cast : '') +
      '|' +
      asPop('shaper') +
      (S.open === 'shaper') +
      '|' +
      (m.over ? 1 : 0) +
      T.omniCount(h)
    );
  }
  function htmlShaper(m, ui, h) {
    if (!h) return '';
    const groups = ['M', 'C', 'S', 'T']
      .map((el) => {
        const ok = canCast(h, el) && !m.over;
        const btns = CASTS.filter((c) => c.el === el)
          .map((c) => {
            const armed = isArmed(ui, { kind: 'shape', cast: c.cast });
            return `<button class="lfh-btn lfh-cast${armed ? ' is-armed' : ''}" data-act="hud.shape" data-arg="${c.cast}" aria-pressed="${armed ? 'true' : 'false'}"${ok ? '' : ` aria-disabled="true" data-why="${c.n}: ${m.over ? 'the mission is over' : h.downed ? 'you are down' : 'no ' + EL_NAME[el] + ' or Omni die is banked'}"`} aria-label="${c.n}: ${esc(c.txt)} Costs 1 ${EL_NAME[el]}.${ok ? '' : ' No ' + EL_NAME[el] + ' or Omni die is banked.'}" data-tip="cast:${c.cast}">${kbd(c.key)}<span>${c.n}</span></button>`;
          })
          .join('');
        return `<div class="lfh-sh-g${ok ? '' : ' is-off'}"><span class="lfh-sh-el lfh-el-${el}">${ic('el.' + el)}<span>${EL_NAME[el]}</span></span>${btns}</div>`;
      })
      .join('');
    return `<span class="lfh-kick">Shaper<small>1 etherion a cast, no damage</small></span><div class="lfh-sh">${groups}</div>`;
  }

  /* ── the strip of popover buttons ── */
  function sigActs(m, ui, h) {
    return S.w + '|' + S.open + '|' + (h ? (h.track || []).length : 0);
  }
  function htmlActs(m, ui, h) {
    const b = (name, label, key, extra) =>
      `<button class="lfh-btn lfh-popb${S.open === name ? ' is-on' : ''}" data-act="hud.open" data-arg="${name}" aria-expanded="${S.open === name ? 'true' : 'false'}">${label}${extra || ''}${key ? kbd(key) : ''}</button>`;
    const away = h ? (h.track || []).length : 0;
    return (
      (asPop('track') ? b('track', 'Track', '', `<span class="lfh-num">${away} away</span>`) : '') +
      (asPop('shaper') ? b('shaper', 'Shaper', '') : '') +
      b('basic', 'Actions', 'B')
    );
  }

  /* ── basic actions ── */
  function sigBasic(m, ui, h) {
    if (!h || S.open !== 'basic') return 'shut';
    const a = ui.armed;
    return (
      h.uid +
      '|' +
      h.held.join('') +
      h.temp.join('') +
      '|' +
      (h.downed ? 1 : 0) +
      (h.ride == null ? '' : 'r') +
      '|' +
      (a && a.kind === 'basic' ? a.key : '')
    );
  }
  function basicState(m, h, b) {
    const T = E();
    if (m.over) return 'The mission is over';
    if (h.downed) return 'Down';
    if (!T.canPay(h, b.ap || 0, b.el, b.el ? 1 : 0)) return 'Needs ' + missing(h, b.ap || 0, b.el, b.el ? 1 : 0);
    return '';
  }
  function htmlBasic(m, ui, h) {
    if (!h || S.open !== 'basic') return '';
    const list = (E().BASIC || [])
      .map((b) => {
        const why = basicState(m, h, b);
        const armed = isArmed(ui, { kind: 'basic', key: b.id });
        const txt = tx(typeof b.txt === 'function' ? b.txt(0, 0) : b.txt || '');
        return `<button class="lfh-btn lfh-basicb${armed ? ' is-armed' : ''}" data-act="hud.basic" data-arg="${b.id}" aria-pressed="${armed ? 'true' : 'false'}"${why ? ' aria-disabled="true"' : ''}>
          <span class="lfh-basic-top"><b>${esc(b.n)}</b><span class="lfh-cost" role="img" aria-label="${costWords(b.ap || 0, b.el ? 1 : 0, b.el)}">${pips(b.ap || 0, b.el ? 1 : 0, b.el)}</span></span>
          <span class="lfh-basic-txt">${esc(txt)}</span>${why ? `<span class="lfh-why">${ic('hud.warn')}${esc(why)}</span>` : ''}</button>`;
      })
      .join('');
    return `<div class="lfh-pop-head"><span class="lfh-kick">Basic actions<small>never on the track; every pilot has them</small></span><button class="lfh-btn lfh-x" data-act="hud.close" data-arg="basic" aria-label="Close the basic actions">Close ${kbd('B')}</button></div>
      <div class="lfh-basic-grid">${list}</div>
      <p class="lfh-note">Also on keys: Dash ${kbd('Space')} 1 AP, Interact ${kbd('E')} 2 AP, Rally ${kbd('R')} 2 AP.</p>`;
  }

  /* ── vehicle ── */
  /** A vehicle card's state for this rider: { why } when it cannot be played. */
  function vcardState(m, h, v, c, i) {
    const T = E();
    const drives = v.driver === h.uid;
    if ((v.used || []).includes(c.id)) return 'Played this beat';
    if (c.seat === 'driver' && !drives) return 'The driver’s card';
    if (!T.canPay(h, c.ap || 0)) return 'Needs ' + missing(h, c.ap || 0);
    const r =
      LF.Play && typeof LF.Play.action === 'function'
        ? safe(() => LF.Play.action(m, { t: 'vcard', uid: h.uid, i }))
        : null;
    return built(r) && r.ok === false && r.why ? cap(tx(r.why)) : '';
  }
  /** Aboard: the vehicle is the first card of the bar (name, hull, seats, driver, the way out), then its own cards. */
  function htmlRide(m, ui, h) {
    const v = vehicleOf(m, h);
    if (!v) return '';
    const T = E();
    const def = vehicleDef(v);
    const riders = ridersOf(m, v);
    const driver = unitOf(m, v.driver);
    const drives = driver && driver.uid === h.uid;
    const pct = Math.max(0, Math.min(100, Math.round((100 * v.hull) / (def.hull || v.hull || 1))));
    return `<article class="lfh-card is-veh is-vstat" data-tip="t:ride" aria-label="Aboard the ${esc(def.name)}">
      <header class="lfh-card-h"><span class="lfh-card-el">${ic('kw.mounted')}</span><b class="lfh-card-n">${esc(def.name)}</b><span class="lfh-badge">Aboard</span></header>
      <div class="lfh-vstat">
        <span class="lfh-vit" role="img" aria-label="Hull ${v.hull} of ${def.hull}"><span class="lfh-cap">Hull</span><span class="lfh-hp lfh-hull"><i style="width:${pct}%"></i></span><span class="lfh-num">${v.hull} / ${def.hull}</span></span>
        <span class="lfh-ride-fact">Seats <b>${riders.length} / ${def.seats}</b></span>
        <span class="lfh-ride-fact">${drives ? '<b>You drive</b>' : driver ? '<b>' + esc(driver.name) + '</b> drives' : 'No driver'}</span>
      </div>
      <button class="lfh-btn lfh-ride-out" data-act="hud.leave" data-arg="${v.uid}">Get out ${kbd('E')}<span class="lfh-cost" role="img" aria-label="1 AP">${pips(T.VEHICLE_AP || 1, 0)}</span></button></article>`;
  }
  /** The vehicle's own cards, at the front of the card bar while aboard: keys G and H. */
  function htmlVehicleCards(m, ui, h) {
    const v = vehicleOf(m, h);
    if (!v) return '';
    const def = vehicleDef(v);
    return (def.cards || [])
      .map((c, i) => {
        const why = vcardState(m, h, v, c, i);
        const armed = isArmed(ui, { kind: 'vcard', i });
        const st = why ? { s: 'poor', why } : { s: 'ok', why: '' };
        const face = faceBtn({
          act: 'hud.vcard',
          arg: String(i),
          cls: 'is-V',
          tag: '',
          name: c.n,
          ap: c.ap || 0,
          eln: 0,
          elt: null,
          cd: 0,
          dur: 0,
          once: true,
          wrap: true,
          txt:
            (c.seat === 'driver' ? 'Driver: ' : 'Any seat: ') +
            tx(typeof c.txt === 'function' ? c.txt(0, 0) : c.txt || ''),
          st,
          armed,
          label: def.name + ' card ' + c.n + ', ' + (c.seat === 'driver' ? 'the driver only' : 'any seat') + '.',
        });
        return `<article class="lfh-card is-veh${armed ? ' is-armed' : ''}" data-tip="vcard:${i}">
      <header class="lfh-card-h">${i < 2 ? kbd('GH'[i]) : ''}<b class="lfh-card-n">${esc(def.name)}</b>${armed ? '<span class="lfh-badge is-armed">Armed</span>' : `<span class="lfh-card-el">${ic('kw.mounted')}</span>`}</header>
      ${face}</article>`;
      })
      .join('');
  }

  /* ── the card bar ── */
  function sigCards(m, ui, h) {
    if (!h) return '';
    const a = ui.armed;
    let s =
      h.uid +
      '|' +
      (h.downed ? 1 : 0) +
      '|' +
      (h.ride == null ? '' : h.ride) +
      '|' +
      m.round +
      '|' +
      (m.over ? 1 : 0) +
      '|' +
      h.held.join('') +
      '|' +
      h.temp.join('') +
      '|';
    if (a)
      s +=
        a.kind +
        ':' +
        (a.card || '') +
        ':' +
        (a.face || '') +
        ':' +
        (a.gear == null ? '' : a.gear) +
        ':' +
        (a.i == null ? '' : a.i);
    (h.track || []).forEach((t) => (s += '|' + t.card + t.phase + t.left + ',' + t.cd));
    (h.cards || []).forEach((c) => {
      const u = h.up && h.up[c];
      s += '|' + c + (u ? '' + u[0] + u[1] : '');
    });
    (h.gear || []).forEach((x) => (s += '|' + x.id + x.cds.join(',')));
    const v = vehicleOf(m, h);
    if (v)
      s += '|v' + v.uid + ':' + v.hull + ':' + v.driver + ':' + (v.used || []).join(',') + ':' + ridersOf(m, v).length;
    return s;
  }
  function levelPips(kind, n, cap) {
    let s = '';
    for (let i = 0; i < cap; i++) s += `<i class="lfh-lv lv-${kind}${i < n ? ' on' : ''}"></i>`;
    return s;
  }
  function faceBtn(o) {
    // o: { act, arg, cls, tag, name, ap, eln, elt, cd, dur, txt, st, armed, label }
    const st = o.st;
    const cd = `<span class="lfh-cd">${o.once ? 'once a beat' : o.cd ? 'cd ' + o.cd : 'no cd'}${o.dur ? ` · lasts ${o.dur}` : ''}</span>`;
    const third =
      st.s === 'ok' || st.s === 'away'
        ? `<span class="lfh-l3${o.wrap ? ' is-wrap' : ''}">${esc(o.txt)}</span>`
        : `<span class="lfh-l3 lfh-why">${ic('hud.warn')}${esc(st.why)}</span>`;
    return `<button class="lfh-face ${o.cls} s-${st.s}${o.armed ? ' is-armed' : ''}" data-act="${o.act}" data-arg="${esc(o.arg)}" aria-pressed="${o.armed ? 'true' : 'false'}"${st.s === 'ok' || o.armed ? '' : ' aria-disabled="true"'} aria-label="${esc(o.label + ' Costs ' + costWords(o.ap, o.eln, o.elt) + '. ' + (o.once ? 'Once a beat' : o.cd ? 'Cooldown ' + o.cd : 'No cooldown') + (o.dur ? ', lasts ' + o.dur : '') + '. ' + (o.armed ? 'Armed.' : st.s === 'ok' ? 'Ready.' : st.why + '.'))}">
          <span class="lfh-l1"><span class="lfh-lvs">${o.tag}</span><b>${esc(o.name)}</b></span>
          <span class="lfh-l2"><span class="lfh-cost">${pips(o.ap, o.eln, o.elt)}</span>${cd}</span>
          ${third}</button>`;
  }
  function htmlCard(m, ui, h, cid, keyN) {
    const T = E();
    const v = cardView(h, cid);
    const isGear = v.kind === 'gear';
    const tr = (h.track || []).find((t) => t.card === cid);
    let cardArmed = false;
    let faces = '';
    const gi = isGear ? gearIndex(h, cid) : -1;
    if (isGear && gi >= 0 && T.GEAR_BY && T.GEAR_BY[h.gear[gi].id]) {
      // a gear card: its two abilities, as lf-input.js arms them ({ kind: 'gear', gear: id, i })
      const id = h.gear[gi].id;
      T.GEAR_BY[id].abilities.forEach((ab, ai) => {
        const armed = isArmed(ui, { kind: 'gear', gear: id, i: ai });
        if (armed) cardArmed = true;
        faces += faceBtn({
          act: 'hud.gear',
          arg: id + '|' + ai,
          cls: 'is-G',
          tag: '<i class="lfh-fk">G</i>',
          name: ab.n,
          ap: 0,
          eln: ab.omni || 0,
          elt: 'O',
          cd: ab.cd || 0,
          dur: 0,
          txt: tx(typeof ab.txt === 'function' ? ab.txt(0, 0) : ab.txt || ''),
          st: gearState(m, h, gi, ai),
          armed,
          label: 'Gear ability ' + ab.n + '.',
        });
      });
    } else {
      v.faces.forEach((f) => {
        const armed = isArmed(ui, { kind: 'face', card: cid, face: f.key });
        if (armed) cardArmed = true;
        const lv = `<i class="lfh-fk">${f.ethereal ? 'E' : 'P'}</i>${levelPips(f.ethereal ? 'E' : 'P', f.ethereal ? v.e : v.p, f.ethereal ? v.eCap : v.pCap)}`;
        faces += faceBtn({
          act: 'hud.face',
          arg: cid + '|' + f.key,
          cls: 'is-' + (f.ethereal ? 'E' : 'P'),
          tag: lv,
          name: f.n,
          ap: f.ap,
          eln: f.el,
          elt: f.elKey,
          cd: f.cd,
          dur: f.dur,
          txt: f.txt,
          st: faceState(m, h, cid, f.key),
          armed,
          label:
            (f.ethereal ? 'Ethereal' : 'Physical') +
            ' face ' +
            f.n +
            ', ' +
            (f.ethereal ? 'E ' + v.e : 'P ' + v.p) +
            ' of 3.',
        });
      });
    }
    let badge = `<span class="lfh-card-el lfh-el-${v.el}" role="img" aria-label="${esc(v.elName || '')}">${ic('el.' + v.el)}</span>`;
    if (tr && tr.phase === 'burnt') badge = `<span class="lfh-badge is-away">Burnt</span>`;
    else if (tr) {
      const n = tr.left + (tr.phase === 'dur' ? tr.cd : 0);
      badge = `<span class="lfh-badge is-away">${ic('hud.away')}${tr.phase === 'dur' ? 'In effect' : 'Away'} ${n}</span>`;
    } else if (cardArmed) badge = `<span class="lfh-badge is-armed">Armed</span>`;
    return `<article class="lfh-card${tr ? ' is-away' : ''}${cardArmed ? ' is-armed' : ''}${isGear ? ' is-gear' : ''}" data-tip="card:${esc(cid)}" data-card="${esc(cid)}">
      <header class="lfh-card-h">${keyN ? kbd(String(keyN)) : ''}<b class="lfh-card-n">${esc(v.name)}</b>${badge}</header>
      ${faces}</article>`;
  }
  function htmlCards(m, ui, h) {
    if (!h) return '';
    return (
      htmlRide(m, ui, h) +
      htmlVehicleCards(m, ui, h) +
      keyOrder(h)
        .map((cid, i) => htmlCard(m, ui, h, cid, i < 9 ? i + 1 : 0))
        .join('')
    );
  }

  /* ── the Terminal ── */
  function sigTerm() {
    return S.lineN + '|' + folded('term') + '|' + S.w;
  }
  function htmlTerm() {
    const isFolded = folded('term');
    const show = S.lines.slice(isFolded ? -1 : S.w === 'narrow' ? -4 : -6);
    const li = show
      .map(
        (l) =>
          `<li class="tone-${l.tone}"><span class="lfh-term-b">B${l.beat}</span><span>${esc(l.text)}${l.n > 1 ? ` <b class="lfh-term-x">×${l.n}</b>` : ''}</span></li>`,
      )
      .join('');
    return `${foldBtn('term', 'Terminal', isFolded && show.length ? `<span class="lfh-term-last">${esc(show[show.length - 1].text)}</span>` : '')}
      <div class="lfh-body"><ol class="lfh-term-lines" role="log" aria-live="polite">${li || '<li class="tone-dim"><span>Listening.</span></li>'}</ol></div>`;
  }
  function say(text, tone) {
    if (!text) return;
    const beat = S.m ? S.m.round : 0;
    const last = S.lines[S.lines.length - 1];
    if (last && last.text === text && last.beat === beat) {
      last.n = (last.n || 1) + 1; // the same thing again: one line, counted
      S.lineN++;
      return;
    }
    S.lines.push({ text, tone: tone || 'plain', beat, n: 1 });
    if (S.lines.length > 60) S.lines.splice(0, S.lines.length - 60);
    S.lineN++;
  }
  function sayOnce(id, text, tone) {
    if (S.said[id]) return;
    S.said[id] = true;
    say(text, tone);
  }

  /* ── the panels, in drawing order; `every` staggers the slower ones over the frames ── */
  const PANELS = [
    { ref: 'cards', every: 1, sig: sigCards, html: htmlCards },
    { ref: 'dice', every: 1, sig: sigDice, html: htmlDice },
    { ref: 'shaper', every: 1, sig: sigShaper, html: htmlShaper },
    { ref: 'basic', every: 2, sig: sigBasic, html: htmlBasic },
    { ref: 'squad', every: 3, sig: sigSquad, html: htmlSquad },
    { ref: 'track', every: 4, sig: sigTrack, html: htmlTrack },
    { ref: 'acts', every: 4, sig: sigActs, html: htmlActs },
    { ref: 'obj', every: 6, sig: sigObj, html: htmlObj },
    { ref: 'term', every: 4, sig: sigTerm, html: htmlTerm },
  ];
  /** Add a panel of your own: { ref, into: 'left' | 'bottom' | 'mid' | 'top', every, sig(m, ui, flown) -> string,
   *  html(m, ui, flown) -> string }. It is drawn again only when its signature changes. */
  function addPanel(p) {
    const i = PANELS.findIndex((x) => x.ref === p.ref);
    if (i >= 0) PANELS[i] = p;
    else PANELS.push(p);
    S.dirty = true;
  }

  /** Replace a panel's markup, keeping the keyboard on the same control. */
  function setHtml(el, html) {
    const at = doc.activeElement;
    let key = null;
    if (at && at !== doc.body && el.contains(at)) key = [at.getAttribute('data-act'), at.getAttribute('data-arg')];
    el.innerHTML = html;
    if (key && key[0]) {
      const all = el.querySelectorAll('[data-act]');
      for (let i = 0; i < all.length; i++) {
        if (all[i].getAttribute('data-act') === key[0] && all[i].getAttribute('data-arg') === key[1]) {
          all[i].focus({ preventScroll: true });
          break;
        }
      }
    }
  }
  function drawPanels(m, ui, h) {
    let drew = false;
    for (let i = 0; i < PANELS.length; i++) {
      const p = PANELS[i];
      if (!S.dirty && (S.n + i) % (p.every || 4) !== 0) continue;
      let el = S.el[p.ref];
      if (!el && p.into && S.el[p.into]) {
        // a panel added from outside: it gets a box of its own in the part of the HUD it names
        el = doc.createElement('section');
        el.className = 'lfh-panel lfh-x-' + p.ref;
        S.el[p.into].appendChild(el);
        S.el[p.ref] = el;
      }
      if (!el) continue;
      const sig = p.sig(m, ui, h);
      if (sig === S.sig[p.ref]) continue;
      S.sig[p.ref] = sig;
      const html = p.html(m, ui, h);
      setHtml(el, html);
      el.hidden = !html;
      el.classList.toggle('is-folded', p.ref === 'obj' || p.ref === 'term' ? folded(p.ref) : false);
      drew = true;
    }
    if (drew) {
      // popovers follow the width and what is open
      ['shaper', 'track'].forEach((name) => {
        const el = S.el[name];
        const pop = asPop(name);
        el.classList.toggle('lfh-pop', pop);
        if (pop) el.hidden = S.open !== name;
      });
      if (S.tip) refreshTip();
    }
  }

  /* ───────────────────────────── the beat ───────────────────────────── */
  function drawBeat(m, ui) {
    const lf = m.lf || {};
    const total = lf.beatTicks || 180;
    const frac = Math.max(0, Math.min(1, (lf.bt || 0) / total));
    const fx = Math.round(frac * 1000);
    if (fx !== S.sig.fill) {
      S.sig.fill = fx;
      S.el.fill.style.transform = 'scaleX(' + fx / 1000 + ')';
    }
    const plantAt = K('PLANT_AT', 0.65);
    const planted = !!lf.planted || frac >= plantAt;
    const last = frac >= 0.85;
    const mode =
      (planted ? 'p' : '') + (last ? 'l' : '') + (ui.paused ? 'P' : '') + (ui.focus ? 'F' : '') + (m.over ? 'O' : '');
    const clockV = m.clock ? m.clock.value : null;
    const sig = m.round + '|' + mode + '|' + clockV + '|' + (ui.focus ? ui.speed : '');
    if (sig === S.sig.beat) return;
    S.sig.beat = sig;
    S.el.beatN.textContent = m.round;
    const top = S.el.top;
    top.classList.toggle('is-planted', planted);
    top.classList.toggle('is-last', last);
    top.classList.toggle('is-focus', !!ui.focus);
    S.el.plantW.textContent = planted ? 'Planted' : 'Plant';
    const left = Math.max(0, Math.ceil(((total - (lf.bt || 0)) / (LF.HZ || 30)) * 10) / 10);
    S.el.bar.setAttribute(
      'aria-label',
      `Beat ${m.round}. ${planted ? 'Foes have planted.' : 'Foes plant at 65%.'} The downbeat is at the end, in about ${Math.round(left)} seconds.`,
    );
    let clock = '';
    if (m.clock) {
      const label = tx(m.clock.label || 'Rounds left');
      const low = m.clock.value <= 2;
      const plain = /^beats left$/i.test(label.trim());
      clock = `<span class="lfh-clock-n${low ? ' is-low' : ''}">${low ? ic('hud.warn') : ''}<b>${m.clock.value}</b><span>${m.clock.value === 1 ? 'beat left' : 'beats left'}</span></span>${plain ? '' : `<span class="lfh-clock-l">${esc(label)}</span>`}`;
    } else clock = `<span class="lfh-clock-n"><span>No clock</span></span>`;
    if (ui.focus)
      clock += `<span class="lfh-tag lfh-tag-focus">Focus ${ui.speed != null && ui.speed < 1 ? Math.round(ui.speed * 100) + '%' : ''}</span>`;
    S.el.clock.innerHTML = clock;
  }

  /* ───────────────────────────── over the world ───────────────────────────── */
  function labelFor(uid, cls) {
    let L = S.labels.get(uid);
    if (!L) {
      const el = doc.createElement('div');
      el.className = 'lfh-u ' + cls;
      el.style.display = 'none';
      S.el.labels.appendChild(el);
      L = { el, sig: '', tf: '', on: false, seen: 0 };
      S.labels.set(uid, L);
    }
    L.seen = S.n;
    return L;
  }
  function place(L, x, y, z, W, H) {
    const P = Mi() && Mi().project ? Mi().project(x, y, z) : null;
    const on = !!P && !P.behind && P.x > -40 && P.x < W + 40 && P.y > -10 && P.y < H + 60;
    if (on !== L.on) {
      L.on = on;
      L.el.style.display = on ? '' : 'none';
    }
    if (!on) return false;
    const tf = 'translate3d(' + Math.round(P.x * 2) / 2 + 'px,' + Math.round(P.y * 2) / 2 + 'px,0)';
    if (tf !== L.tf) {
      L.tf = tf;
      L.el.style.transform = tf;
    }
    return true;
  }
  function unitLabelHtml(m, u, flown) {
    const foe = u.kind === 'enemy';
    const pct = Math.max(0, Math.min(100, Math.round((100 * Math.max(0, u.hp)) / (u.maxHp || u.hp || 1))));
    const st = statesOf(u);
    const shield = st.find((s) => s.k === 'Shield');
    const icons = st
      .filter((s) => s.k !== 'Shield')
      .slice(0, 5)
      .map((s) => `<span class="lfh-u-s tone-${s.tone}">${ic(s.icon)}${s.val != null ? s.val : ''}</span>`)
      .join('');
    let intent = '';
    if (foe && u.intent && u.intent.label) {
      const planted = !!(m.lf && m.lf.planted);
      intent = `<div class="lfh-u-intent${planted ? ' is-planted' : ''}">${ic(planted ? 'hud.lock' : 'hud.open')}<span>${esc(tx(u.intent.label))}</span></div>`;
    }
    const name = u.kind === 'decoy' ? 'Decoy' : u.name;
    return `<div class="lfh-u-in">${intent}<div class="lfh-u-row">${u.kind === 'hero' && flown ? ic('hud.you', 'lfh-you') : ''}<b>${esc(name)}</b>${u.downed ? '<span class="lfh-u-down">Down</span>' : ''}</div>
      <div class="lfh-u-row"><span class="lfh-hp${foe ? ' lfh-hp-foe' : ''}"><i style="width:${pct}%"></i></span><span class="lfh-num">${Math.max(0, u.hp)}</span>${shield ? `<span class="lfh-u-s tone-good">${ic('kw.shield')}${shield.val}</span>` : ''}${icons}</div></div>`;
  }
  function drawWorld(m, ui, h) {
    const Mis = Mi();
    if (!Mis || typeof Mis.project !== 'function') return;
    const W = S.root.clientWidth;
    const H = S.root.clientHeight;
    const slow = S.n % 3 === 0 || S.dirty;
    const planted = m.lf && m.lf.planted ? 1 : 0;
    const one = (u, cls) => {
      if (!u.lf) return;
      S.names[u.uid] = u.name;
      if (u.ride != null) return; // aboard: the vehicle's label names its riders
      const L = labelFor(u.uid, cls);
      // a pilot who is down lies on the ground: the label hangs under the body, out of the way of whoever comes to help
      const top = u.downed ? u.lf.y : u.lf.y + (u.lf.h || K('PILOT_H', 0.018)) + (u.lf.airY || 0);
      if (!!u.downed !== L.low) {
        L.low = !!u.downed;
        L.el.classList.toggle('is-low', L.low);
      }
      if (!place(L, u.lf.x, top, u.lf.z, W, H)) return;
      if (!slow) return;
      const sig =
        u.hp +
        '|' +
        (u.downed ? 1 : 0) +
        '|' +
        (u.shield || 0) +
        '|' +
        (u.intent ? u.intent.label : '') +
        '|' +
        planted +
        '|' +
        (h && h.uid === u.uid ? 1 : 0) +
        '|' +
        JSON.stringify(u.states || {});
      if (sig === L.sig) return;
      L.sig = sig;
      L.el.innerHTML = unitLabelHtml(m, u, h && h.uid === u.uid);
    };
    const hs = m.heroes || [];
    for (let i = 0; i < hs.length; i++) one(hs[i], 'lfh-u-pilot');
    const es = m.enemies || [];
    for (let i = 0; i < es.length; i++) if (es[i].alive && foeSeen(m, es[i])) one(es[i], 'lfh-u-foe');
    const ds = m.decoys || [];
    for (let i = 0; i < ds.length; i++) one(ds[i], 'lfh-u-pilot');
    const vs = m.vehicles || [];
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (!v.lf) continue;
      const L = labelFor('v' + v.uid, 'lfh-u-veh');
      if (!place(L, v.lf.x, v.lf.y + 0.03, v.lf.z, W, H) || !slow) continue;
      const def = vehicleDef(v);
      const rs = ridersOf(m, v);
      const sig = v.hull + '|' + rs.map((r) => r.uid + ':' + r.hp).join(',') + '|' + (h ? h.uid : '');
      if (sig === L.sig) continue;
      L.sig = sig;
      const pct = Math.max(0, Math.min(100, Math.round((100 * v.hull) / (def.hull || 1))));
      const who = rs
        .map(
          (r) =>
            `<span class="lfh-u-rider${h && r.uid === h.uid ? ' is-you' : ''}">${h && r.uid === h.uid ? ic('hud.you', 'lfh-you') : ''}${esc(r.name)} <span class="lfh-num">${Math.max(0, r.hp)}</span></span>`,
        )
        .join('');
      L.el.innerHTML = `<div class="lfh-u-in">${who ? `<div class="lfh-u-row lfh-u-riders">${who}</div>` : ''}<div class="lfh-u-row">${ic('kw.mounted')}<b>${esc(def.name)}</b>${rs.length ? '' : '<span class="lfh-u-s">empty</span>'}</div><div class="lfh-u-row"><span class="lfh-cap">Hull</span><span class="lfh-hp lfh-hull"><i style="width:${pct}%"></i></span><span class="lfh-num">${v.hull}</span></div></div>`;
    }
    // labels of units that are gone
    if (S.n % 30 === 0) {
      S.labels.forEach((L, uid) => {
        if (L.seen < S.n - 3 || (typeof uid === 'number' && unitGone(m, uid))) {
          L.el.remove();
          S.labels.delete(uid);
        }
      });
    }
    drawFloaters();
    if (slow) drawPrompt(m, ui, h);
    drawAim(m, ui, h, W, H);
  }
  /** A Hidden foe is named only when the view draws it: Located, or within touch of a standing pilot. */
  function foeSeen(m, e) {
    if (!e.states || !e.states.Hidden) return true;
    if (e.states.Located) return true;
    if (!e.lf) return false;
    const reach = K('MELEE', 0.036) + (e.lf.r || 0.008) + K('PILOT_R', 0.006);
    const hs = m.heroes || [];
    for (let i = 0; i < hs.length; i++)
      if (!hs[i].downed && hs[i].lf && Math.hypot(hs[i].lf.x - e.lf.x, hs[i].lf.z - e.lf.z) <= reach) return true;
    return false;
  }
  function unitGone(m, uid) {
    const u = unitOf(m, uid);
    return !u || (u.kind === 'enemy' && !u.alive);
  }

  /* floating numbers: the exact value of a hit or a heal, where it landed */
  function floater(text, cls, x, y, z) {
    if (!S.el.floats || S.floaters.length > 24) return;
    const el = doc.createElement('div');
    el.className = 'lfh-float ' + cls;
    el.innerHTML = `<span>${esc(text)}</span>`;
    el.style.display = 'none';
    S.el.floats.appendChild(el);
    // numbers that land together fan out a little, the same way each time
    const k = S.floaters.length;
    S.floaters.push({ el, x, y, z, at: now(), dx: ((k * 37) % 5) * 9 - 18, tf: '' });
  }
  function drawFloaters() {
    if (!S.floaters.length) return;
    const t = now();
    const Mis = Mi();
    for (let i = S.floaters.length - 1; i >= 0; i--) {
      const f = S.floaters[i];
      if (t - f.at > 1100) {
        f.el.remove();
        S.floaters.splice(i, 1);
        continue;
      }
      const P = Mis.project(f.x, f.y, f.z);
      if (!P || P.behind) {
        f.el.style.display = 'none';
        continue;
      }
      const tf = 'translate3d(' + Math.round(P.x + f.dx) + 'px,' + Math.round(P.y) + 'px,0)';
      if (tf !== f.tf) {
        f.tf = tf;
        f.el.style.transform = tf;
        f.el.style.display = '';
      }
    }
  }

  /* the prompt at the nearest usable prop, vehicle or downed ally */
  const PROP_WORDS = {
    lever: 'Crank the lever',
    vault: 'Break a seal',
    cache: 'Search the cache',
    valve: 'Channel the valve',
    crate: 'Pick up the crate',
    mark: 'Tag the survey mark',
  };
  const built = (r) => !!r && !(r.ok === false && /not built|unknown command/i.test(r.why || ''));
  function propWord(m, p) {
    const st = p.state || {};
    const ob = m.objective || {};
    if (p.kind === 'mark') return m.archetype === 'crossing' ? 'Light the signal post' : 'Tag the survey mark';
    if (p.kind === 'cache') return ob.found && st.real ? 'Dig out the cache' : 'Search the cache';
    return PROP_WORDS[p.kind] || 'Use the ' + p.kind;
  }
  function costOf(m, h, p) {
    const T = E();
    const def = typeof LF.objective === 'function' ? safe(() => LF.objective((m.objective || {}).kind)) : null;
    const c = (def && typeof def.cost === 'function' && safe(() => def.cost(m, h, p))) || {
      ap: T.RULES.INTERACT_AP || 2,
      elt: null,
      eln: 0,
    };
    return c.eln ? c.eln + ' ' + (EL_NAME[c.elt] || c.elt) + (c.ap ? ' + ' + c.ap + ' AP' : '') : (c.ap || 0) + ' AP';
  }
  function nearestUse(m, h) {
    if (!h || !h.lf || h.downed || m.over) return null;
    const T = E();
    let best = null;
    const offer = (d, reach, o) => {
      if (d <= reach && (!best || d < best.d)) best = Object.assign({ d }, o);
    };
    const dist = (x, z) => Math.hypot(x - h.lf.x, z - h.lf.z);
    const ap = T.apValue(h);
    const can = (c) => (typeof LF.can === 'function' ? safe(() => LF.can(m, c)) : null);
    if (h.ride == null) {
      const site = m.lf && m.lf.site;
      const props = (site && site.props) || [];
      const r = can({ t: 'interact', uid: h.uid });
      if (built(r)) {
        // the sim says which prop an Interact would work, or why none
        let p = r.ok ? props.find((x) => x.id === r.prop) : null;
        let why = '';
        if (!r.ok && /^need/i.test(r.why || '')) {
          // a prop is in reach and the dice are short: say so at the prop
          const def = typeof LF.objective === 'function' ? safe(() => LF.objective((m.objective || {}).kind)) : null;
          let bd = K('USE_R', 0.048) + (h.lf.r || 0);
          props.forEach((x) => {
            const d = dist(x.x, x.z);
            if (d > bd || x.kind === 'burrow') return;
            if (def && typeof def.usable === 'function' && !safe(() => def.usable(m, h, x))) return;
            p = x;
            bd = d;
          });
          why = /^needs /i.test(r.why)
            ? cap(tx(r.why.replace(/\b([MCST])\b/, (k) => EL_NAME[k] || k)))
            : 'Not enough AP: ' + ap + ' of ' + (r.why.match(/\d+/) || ['2'])[0];
        }
        if (p)
          offer(0, 1, {
            key: 'E',
            word: propWord(m, p),
            cost: costOf(m, h, p),
            ok: !!r.ok,
            why,
            act: 'interact',
            x: p.x,
            y: p.y,
            z: p.z,
          });
      } else {
        // no sim gate yet: the props the engine's counters say are still open, by distance
        const ob = m.objective || {};
        props.forEach((p) => {
          const st = p.state || {};
          if (!PROP_WORDS[p.kind] || st.done || st.tagged || st.lit || st.taken || st.gone || st.open || st.veiled)
            return;
          if (p.kind === 'cache' && st.searched && !(st.real && ob.found)) return;
          if (p.kind === 'lever' && ob.leverDone >= ob.leverNeed) return;
          const cost = T.RULES.INTERACT_AP || 2;
          offer(dist(p.x, p.z), K('USE_R', 0.048), {
            key: 'E',
            word: propWord(m, p),
            cost: cost + ' AP',
            ok: ap >= cost,
            act: 'interact',
            x: p.x,
            y: p.y,
            z: p.z,
          });
        });
      }
      (m.vehicles || []).forEach((v) => {
        if (!v.lf) return;
        const def = vehicleDef(v);
        const full = ridersOf(m, v).length >= def.seats;
        const rb = can({ t: 'board', uid: h.uid, vid: v.uid });
        const sim = built(rb) ? rb : null;
        if (sim && !sim.ok && /far|reach|beside|near/i.test(sim.why || '')) return;
        const ok = sim ? !!sim.ok : !full && ap >= (T.VEHICLE_AP || 1);
        offer(dist(v.lf.x, v.lf.z), K('SPACE', 0.08) * 0.85, {
          key: 'E',
          word: full ? def.name + ': every seat is taken' : 'Board the ' + def.name,
          cost: (T.VEHICLE_AP || 1) + ' AP',
          ok,
          why: sim && !sim.ok ? cap(tx(sim.why)) : '',
          act: 'board:' + v.uid,
          x: v.lf.x,
          y: v.lf.y + 0.02,
          z: v.lf.z,
        });
      });
    }
    (m.heroes || []).forEach((p) => {
      if (!p.downed || !p.lf || p.uid === h.uid) return;
      const cost = T.RULES.RALLY_AP || 2;
      const gap = dist(p.lf.x, p.lf.z) - (p.lf.r || 0) - (h.lf.r || 0);
      offer(gap, K('MELEE', 0.036), {
        key: 'R',
        word: 'Rally ' + p.name,
        cost: cost + ' AP',
        ok: ap >= cost && h.ride == null,
        why: h.ride != null ? 'Get out first' : '',
        act: 'rally:' + p.uid,
        x: p.lf.x,
        y: p.lf.y,
        z: p.lf.z,
      });
    });
    return best;
  }
  function drawPrompt(m, ui, h) {
    const el = S.el.prompt;
    const u = nearestUse(m, h);
    const sig = u ? u.act + '|' + u.word + '|' + u.cost + '|' + u.ok + '|' + (u.why || '') : '';
    if (sig !== S.sig.prompt) {
      S.sig.prompt = sig;
      el.hidden = !u;
      if (u)
        setHtml(
          el,
          `<button class="lfh-btn lfh-promptb${u.ok ? '' : ' is-off'}" data-act="hud.use" data-arg="${esc(u.act)}"${u.ok ? '' : ' aria-disabled="true"'}>${kbd(u.key)}<b>${esc(u.word)}</b><span class="lfh-num">${esc(u.cost)}</span>${u.ok ? '' : `<span class="lfh-why">${esc(u.why || 'Not enough AP')}</span>`}</button>`,
        );
    }
    if (!u) return;
    const P = Mi().project(u.x, u.y, u.z);
    const tf = P && !P.behind ? 'translate3d(' + Math.round(P.x) + 'px,' + Math.round(P.y) + 'px,0)' : '';
    if (tf !== S.sig.promptTf) {
      S.sig.promptTf = tf;
      el.style.transform = tf;
      el.style.visibility = tf ? '' : 'hidden';
    }
  }

  /* near the cursor: what the armed action would do */
  function armedName(m, h, a) {
    const T = E();
    if (!a) return '';
    if (a.kind === 'face' && a.card && T.CARD[a.card]) {
      const f = T.CARD[a.card][a.face || 'P'];
      return f ? f.n : T.CARD[a.card].name;
    }
    if (a.kind === 'gear' && T.GEAR_BY) {
      const id = typeof a.gear === 'number' ? ((h && h.gear && h.gear[a.gear]) || {}).id : a.gear;
      const ab = (T.GEAR_BY[id] || { abilities: [] }).abilities[a.i | 0];
      return ab ? ab.n : 'Gear';
    }
    if (a.kind === 'basic') return (T.BASIC_BY && T.BASIC_BY[a.key] ? T.BASIC_BY[a.key].n : a.key) || '';
    if (a.kind === 'shape') return (castOf(a.cast) || { n: a.cast }).n;
    if (a.kind === 'vcard') {
      const v = vehicleOf(m, h);
      const c = v && vehicleDef(v).cards[a.i | 0];
      return c ? c.n : 'Vehicle card';
    }
    return '';
  }
  const AIM_WHY = {
    hidden: 'Hidden: reveal it or get beside it',
    'no line of sight': 'No clear line over the land',
    'no target': 'No foe there',
    'no ally standing': 'No ally standing',
    'your ally must be beside you': 'Your ally must be beside you',
    'too high': 'Too high to reach from here',
  };
  function drawAim(m, ui, h, W, H) {
    const el = S.el.aim;
    const a = ui.armed;
    const c = ui.cursor;
    if (!a || !c || c.sx == null || m.over || ui.paused) {
      if (S.sig.aim !== '') {
        S.sig.aim = '';
        el.hidden = true;
      }
      return;
    }
    const aim = ui.aim;
    const name = armedName(m, h, a);
    let line = '';
    let ok = true;
    if (!aim) line = 'Click to play';
    else {
      ok = aim.ok !== false;
      const tgt = aim.target != null ? nameOf(m, aim.target) : aim.ally != null ? nameOf(m, aim.ally) : '';
      const mine = h && h.lf && aim.x != null && Math.hypot(aim.x - h.lf.x, aim.z - h.lf.z) < 1e-4;
      if (ok)
        line = tgt
          ? tgt + ': in reach'
          : aim.zone && mine
            ? 'Around you, out to ' + spaces(aim.reach || aim.zone.r || 0) + ' spaces'
            : mine
              ? 'On yourself: click to play'
              : 'In reach: click to play';
      else {
        const raw = String(aim.why || '');
        let why = AIM_WHY[raw] || (raw ? cap(tx(raw)) : '');
        if ((!raw || raw === 'out of reach') && h && h.lf && c.ok !== false && c.x != null) {
          const d = Math.hypot(c.x - h.lf.x, c.z - h.lf.z);
          why = aim.reach
            ? `Out of reach: ${spaces(d)} spaces away, reach ${spaces(aim.reach)}`
            : `Out of reach: ${spaces(d)} spaces away`;
        }
        line = (tgt ? tgt + ': ' : '') + (why || 'Out of reach');
      }
    }
    const sig = name + '|' + line + '|' + ok;
    if (sig !== S.sig.aim) {
      S.sig.aim = sig;
      el.hidden = false;
      el.className = 'lfh-aim' + (ok ? '' : ' is-no');
      el.innerHTML = `<b>${esc(name)}</b><span>${ic(ok ? 'hud.met' : 'hud.lost')}${esc(line)}</span>`;
    }
    // beside the cursor, over the HUD's own panels; above it when the cursor is low on the screen
    const x = Math.min(W - 250, Math.max(8, c.sx + 18));
    const y = c.sy > H * 0.6 ? Math.max(48, c.sy - 64) : Math.max(48, c.sy + 22);
    const tf = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
    if (tf !== S.sig.aimTf) {
      S.sig.aimTf = tf;
      el.style.transform = tf;
    }
  }

  /* ───────────────────────────── events: Terminal lines and floating numbers ───────────────────────────── */
  const SAY_TONE = { enemy: 'foe', hero: 'pilot', sys: 'dim' };
  function events(list) {
    const m = S.m;
    if (!S.root || !m || !list || !list.length) return;
    const flown = flownOf(m, S.ui || {});
    // When the sim narrates (its `say` events are the engine's own log), the Terminal is that log, and this file
    // adds only what the log does not say. Without it, the lines are made here from the events.
    if (!S.narrated) for (let i = 0; i < list.length; i++) if (list[i] && list[i].t === 'say') S.narrated = true;
    const own = say;
    const say2 = S.narrated ? () => {} : own;
    for (let i = 0; i < list.length; i++) {
      const ev = list[i];
      if (!ev || !ev.t) continue;
      const who = ev.uid != null ? nameOf(m, ev.uid) : '';
      switch (ev.t) {
        case 'beat':
          S.beatFlash = now();
          flash(S.el.top, 'do-beat');
          break;
        case 'plant':
          say('Foes have planted. Their marks no longer move.', 'warn');
          flash(S.el.top, 'do-plant');
          break;
        case 'downbeat':
          flash(S.el.top, 'do-down');
          break;
        case 'roll':
          if (flown && ev.uid === flown.uid) {
            const dice = (ev.dice || ev.faces || [])
              .map((d) => (d && typeof d === 'object' ? d.f || d.face : d))
              .filter(Boolean);
            say(
              dice.length ? `${who} rolls ${diceWords(dice)}.` : `${who} rolls nothing: the pool is empty.`,
              dice.length ? 'dim' : 'warn',
            );
            flash(S.el.dice, 'do-roll');
          }
          break;
        case 'play':
          say2(
            `${who || 'A pilot'} plays ${ev.name || (E().CARD[ev.card] && E().CARD[ev.card][ev.face || 'P'] ? E().CARD[ev.card][ev.face || 'P'].n : 'a face')}.`,
            'plain',
          );
          break;
        case 'hit': {
          const tgt = unitOf(m, ev.tgt);
          const src = nameOf(m, ev.src);
          const n = ev.n | 0;
          if (tgt) {
            const at = hitPoint(ev, tgt);
            floater(
              n > 0 ? '−' + n : '0',
              (tgt.kind === 'enemy' ? 'on-foe' : 'on-pilot') + (n > 0 ? '' : ' is-zero') + (n >= 4 ? ' is-big' : ''),
              at.x,
              at.y,
              at.z,
            );
            const how = ev.kind === 'true' || ev.kind === 'hazard' ? ' true damage' : '';
            say2(
              src
                ? `${src} hits ${nameOf(m, tgt)} for ${n}${how}.`
                : `${nameOf(m, tgt)} takes ${n}${how}${ev.label ? ' (' + tx(ev.label) + ')' : ''}.`,
              tgt.kind === 'hero' ? 'bad' : 'plain',
            );
          }
          break;
        }
        case 'miss': {
          const tgt = nameOf(m, ev.tgt);
          say2(
            `${nameOf(m, ev.src) || 'A shot'} misses${tgt ? ' ' + tgt : ''}${ev.why ? ': ' + tx(ev.why) : ': the land is in the way'}.`,
            'good',
          );
          const tu = unitOf(m, ev.tgt);
          if (tu && tu.lf) floater('Miss', 'is-miss', tu.lf.x, tu.lf.y + (tu.lf.h || 0.018), tu.lf.z);
          break;
        }
        case 'shielded': {
          const tgt = unitOf(m, ev.uid);
          if (tgt && tgt.lf && ev.n) {
            floater('Shield −' + ev.n, 'is-shield', tgt.lf.x, tgt.lf.y + (tgt.lf.h || 0.018), tgt.lf.z);
            say2(`${nameOf(m, tgt)}'s Shield takes ${ev.n}.`, 'dim');
          }
          break;
        }
        case 'channel':
          if (ev.done && who) say2(`${who} finishes the work.`, 'good');
          break;
        case 'prop':
          break;
        case 'heal': {
          const tgt = unitOf(m, ev.tgt != null ? ev.tgt : ev.uid);
          if (tgt && ev.n) {
            const at = hitPoint(ev, tgt);
            floater('+' + ev.n, 'is-heal', at.x, at.y, at.z);
            say2(`${nameOf(m, tgt)} regains ${ev.n} vitality.`, 'good');
          }
          break;
        }
        case 'state':
          if (ev.on && ev.k && who)
            say2(
              `${who}: ${STATE_NAMES[ev.k] || (E().UI && E().UI.stateName ? E().UI.stateName(ev.k) : ev.k)}.`,
              'dim',
            );
          break;
        case 'down':
          say2(`${who} is down. An ally within reach Rallies for 2 AP.`, 'bad');
          break;
        case 'up':
          say2(`${who} is up.`, 'good');
          break;
        case 'die':
          say2(`${ev.name || who || 'A foe'} is destroyed.`, 'plain');
          break;
        case 'spawn':
          S.arrived = (S.arrived || 0) + 1;
          break;
        case 'flood':
          say2('The water rises ' + Math.round(K('FLOOD_STEP', 0.012) * 1000) / 10 + ' m.', 'warn');
          break;
        case 'wind':
          say2(
            ev.moved === 0
              ? 'The wind blows. Everyone was sheltered.'
              : 'The wind takes everything unsheltered 1 space.',
            'warn',
          );
          break;
        case 'say': {
          const text = tx(ev.text);
          if (/^—.*—$/.test(text.trim())) break; // a beat's heading: every line carries its beat already
          say(text, SAY_TONE[ev.tone] || ev.tone || 'plain');
          break;
        }
        case 'no':
          if (!flown || ev.uid == null || ev.uid === flown.uid) refuse(cap(tx(ev.why || 'That cannot be done now')));
          break;
        case 'win':
          say2('Mission complete.', 'good');
          break;
        case 'lose':
          say2('Tumult keeps this one.', 'bad');
          break;
        default:
          break;
      }
    }
    if (S.arrived) {
      say2(S.arrived === 1 ? '1 more foe arrives.' : S.arrived + ' more foes arrive.', 'warn');
      S.arrived = 0;
    }
  }
  function hitPoint(ev, u) {
    if (ev.x != null && ev.z != null) return { x: ev.x, y: ev.y != null ? ev.y : u.lf ? u.lf.y : 0, z: ev.z };
    const l = u.lf || { x: 0.5, y: 0, z: 0.5 };
    return { x: l.x, y: l.y + (l.h || 0.018) * 0.8, z: l.z };
  }
  function flash(el, cls) {
    if (!el || reduced()) return;
    el.classList.remove(cls);
    void el.offsetWidth; // start the animation again
    el.classList.add(cls);
  }
  /** A refused action, said once near the cards. */
  function refuse(text) {
    S.no.text = text;
    S.no.until = now() + 2600;
    S.el.no.textContent = text;
    S.el.no.classList.add('is-on');
  }

  /* ───────────────────────────── tooltips: on hover, and on keyboard focus ───────────────────────────── */
  function faceTip(m, h, v, f) {
    const st = faceState(m, h, v.id, f.key);
    const kind = v.kind === 'gear' ? 'Gear' : f.ethereal ? 'Ethereal' : 'Physical';
    const armed = isArmed(S.ui, { kind: 'face', card: v.id, face: f.key });
    const state = armed
      ? 'Armed: click the land to play it.'
      : st.s === 'ok'
        ? 'Ready.'
        : st.why + '.' + (st.asAp ? ' Spare dice spent as AP would pay for it.' : '');
    return `<div class="lfh-tip-face"><p class="lfh-tip-h"><span class="lfh-kick">${kind}</span><b>${esc(f.n)}</b></p>
      <p class="lfh-tip-cost"><span class="lfh-cost">${pips(f.ap, f.el, f.elKey)}</span><span>${costWords(f.ap, f.el, f.elKey)} · cooldown ${plural(f.cd, 'beat')}${f.dur ? ', in effect ' + plural(f.dur, 'beat') + ' first' : ''}</span></p>
      <p>${esc(f.txt)}</p><p class="lfh-tip-state s-${armed ? 'ok' : st.s}">${esc(state)}</p></div>`;
  }
  function gloss(text) {
    const U = E().UI;
    if (!U || !U.KEYWORDS) return '';
    const out = [];
    U.KEYWORDS.forEach((k) => {
      if (out.length >= 3) return;
      if (new RegExp('\\b(' + k.re + ')\\b', 'i').test(text)) {
        const tip = tx(k.tip);
        if (!out.some((o) => o === tip)) out.push(tip);
      }
    });
    return out.length ? `<ul class="lfh-tip-gloss">${out.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
  }
  function tipHtml(key) {
    const m = S.m;
    if (!m) return '';
    const T = E();
    const h = flownOf(m, S.ui || {});
    const i = key.indexOf(':');
    const kind = i < 0 ? key : key.slice(0, i);
    const arg = i < 0 ? '' : key.slice(i + 1);
    if (kind === 'card' && h && T.CARD[arg]) {
      const v = cardView(h, arg);
      const key9 = keyOrder(h).indexOf(arg) + 1;
      const lv =
        v.kind === 'gear'
          ? 'Gear card: free or paid in Omni, never trained'
          : `${esc(v.clade || '')} · ${esc(v.elName || '')} · P ${v.p} of ${v.pCap} · E ${v.e} of ${v.eCap}`;
      return `<p class="lfh-tip-title">${key9 && key9 <= 9 ? kbd(String(key9)) : ''}<b>${esc(v.name)}</b></p><p class="lfh-tip-sub">${lv}</p>
        ${v.faces.map((f) => faceTip(m, h, v, f)).join('')}${gloss(v.faces.map((f) => f.txt).join(' '))}
        <p class="lfh-tip-sub">Either face sends the whole card away for its cooldown. ${v.kind === 'gear' ? '' : 'Press the key again, or F, to flip.'}</p>`;
    }
    if (kind === 'pilot') {
      const p = unitOf(m, +arg);
      if (!p) return '';
      const st = statesOf(p);
      const inst = T.instinctsOf ? safe(() => T.instinctsOf(p)) || [] : [];
      return `<p class="lfh-tip-title"><b>${esc(p.name)}</b></p><p class="lfh-tip-sub">${esc(tx(p.title || ''))}</p>
        <p>Vitality ${Math.max(0, p.hp)} of ${p.maxHp}. ${T.apValue(p)} AP banked, ${p.pool} dice in the pool.</p>
        ${p.downed ? '<p class="lfh-tip-state s-poor">Down. An ally within reach Rallies for 2 AP: back up at 8 vitality.</p>' : ''}
        ${st.length ? `<ul class="lfh-tip-list">${st.map((s) => `<li><b>${esc(s.name)}${s.val != null ? ' ' + s.val : ''}</b> ${esc(s.tip)} ${lasts(s.t)}</li>`).join('')}</ul>` : '<p class="lfh-tip-sub">No states.</p>'}
        ${inst.length ? `<ul class="lfh-tip-gloss">${inst.map((x) => `<li>${esc(x.name)}: ${esc(tx(x.txt))}</li>`).join('')}</ul>` : ''}
        <p class="lfh-tip-sub">${h && p.uid === h.uid ? 'You fly this pilot.' : 'Click to fly this pilot.'} ${kbd('Tab')} takes the next one standing.</p>`;
    }
    if (kind === 'st') {
      const [uid, k] = arg.split(':');
      const p = unitOf(m, +uid);
      const s = p ? statesOf(p).find((x) => x.k === k) : null;
      return s
        ? `<p class="lfh-tip-title">${ic(s.icon)}<b>${esc(s.name)}${s.val != null ? ' ' + s.val : ''}</b></p><p>${esc(s.tip)}</p><p class="lfh-tip-sub">${lasts(s.t) || 'Lasts until it is broken or used.'}</p>`
        : '';
    }
    if (kind === 'cast') {
      const c = castOf(arg);
      if (!c) return '';
      const ok = canCast(h, c.el);
      return `<p class="lfh-tip-title">${kbd(c.key)}<b>${c.n}</b></p><p>${esc(c.txt)}</p>
        <p class="lfh-tip-cost"><span class="lfh-cost">${pips(0, 1, c.el)}</span><span>1 ${EL_NAME[c.el]} from the bank (Omni pays for any). No damage.</span></p>
        <p class="lfh-tip-state s-${ok ? 'ok' : 'poor'}">${ok ? 'Ready.' : 'No ' + EL_NAME[c.el] + ' or Omni die is banked.'}</p>`;
    }
    if (kind === 'vcard') {
      const v = vehicleOf(m, h);
      const c = v && vehicleDef(v).cards[+arg];
      return c
        ? `<p class="lfh-tip-title"><b>${esc(c.n)}</b></p><p>${esc(tx(typeof c.txt === 'function' ? c.txt(0, 0) : c.txt || ''))}</p><p class="lfh-tip-sub">${costWords(c.ap || 0, 0)} · ${c.seat === 'driver' ? 'the driver only' : 'any seat'} · once a beat</p>${(() => {
            const why = vcardState(m, h, v, c, +arg);
            return `<p class="lfh-tip-state s-${why ? 'poor' : 'ok'}">${why ? esc(why) + '.' : 'Ready.'}</p>`;
          })()}`
        : '';
    }
    if (kind === 'track' && h) {
      const a = awayList(m, h).find((x) => x.card === arg);
      if (!a) return '';
      return `<p class="lfh-tip-title"><b>${esc(a.name)}</b></p><p>${a.phase === 'dur' ? `In effect for ${plural(a.left, 'beat')} more, then cooling.` : 'Cooling.'} Back in the kit at the start of beat ${a.back}, in ${plural(a.n, 'beat')}.</p>`;
    }
    if (kind === 'pick') {
      const d = T.DICE && T.DICE[arg];
      const el = arg === 'eth' ? null : arg;
      return `<p class="lfh-tip-title">${kbd('T')}<b>${EL_NAME[arg]} die for the next roll</b></p><p>${el ? `A d${d ? d.sides : 8}: four ${EL_NAME[el]}, one each of the other three and Omni, no AP.` : 'A d12: two of each symbol.'} Each beat rolls ${(T.RULES.ROLL || 4) - 1} plain dice and 1 element die of your choice. The choice stays until you change it.</p>`;
    }
    if (kind === 't') {
      if (arg === 'bank')
        return `<p class="lfh-tip-title"><b>Banked dice</b></p><p>${h ? diceWords(h.held) : ''}.</p><p class="lfh-tip-sub">A hollow square is 1 action point. A symbol is an etherion: it pays for Ethereal faces and the Shaper. Omni pays for any etherion. Banked dice stay until spent; a spent die goes back to the pool. A die with a cut corner came from an element die.</p>`;
      if (arg === 'minted')
        return `<p class="lfh-tip-title"><b>Minted dice</b></p><p>Made by a face for this beat only. They are spent first, never count toward the fifteen, and are gone at the downbeat.</p>`;
      if (arg === 'ap')
        return `<p class="lfh-tip-title"><b>Action points</b></p><p>The sum of the AP faces you have banked and minted. Physical faces, basic actions, Dash, Interact and Rally spend them.</p>`;
      if (arg === 'pool')
        return `<p class="lfh-tip-title"><b>The pool</b></p><p>Pool + banked = 15, always. Each beat rolls 4 dice from the pool. Hoard, and the next roll is smaller; an empty pool rolls nothing.</p>`;
      if (arg === 'ride')
        return `<p class="lfh-tip-title">${ic('kw.mounted')}<b>Aboard a pocket vehicle</b></p><p>From a seat only Mounted faces and the vehicle’s own cards can be played. Blows on a rider land on the hull. Getting in or out costs 1 AP.</p>`;
      if (arg === 'pause')
        return `<p class="lfh-tip-title">${kbd('Esc')}<b>Pause</b></p><p>Stops the beat. Resume, How to play, Settings, or leave the mission.</p>`;
    }
    return '';
  }
  function showTip(anchor) {
    const key = anchor.getAttribute('data-tip');
    const html = tipHtml(key);
    if (!html) return hideTip();
    const tip = S.el.tip;
    if (S.tip && S.tip.anchor !== anchor && S.tip.anchor.removeAttribute)
      S.tip.anchor.removeAttribute('aria-describedby');
    S.tip = { key, anchor, html };
    tip.innerHTML = html;
    tip.hidden = false;
    anchor.setAttribute('aria-describedby', 'lfh-tip');
    placeTip();
  }
  function placeTip() {
    if (!S.tip) return;
    const tip = S.el.tip;
    const W = S.root.clientWidth;
    const H = S.root.clientHeight;
    const r = S.tip.anchor.getBoundingClientRect();
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    let x;
    let y;
    if (r.top - th - 8 >= 44) {
      x = r.left + r.width / 2 - tw / 2;
      y = r.top - th - 8;
    } else if (r.right + tw + 8 <= W) {
      x = r.right + 8;
      y = r.top;
    } else {
      x = r.left + r.width / 2 - tw / 2;
      y = r.bottom + 8;
    }
    x = Math.max(6, Math.min(W - tw - 6, x));
    y = Math.max(6, Math.min(H - th - 6, y));
    tip.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
  }
  function hideTip() {
    if (!S.tip) return;
    if (S.tip.anchor && S.tip.anchor.removeAttribute) S.tip.anchor.removeAttribute('aria-describedby');
    S.tip = null;
    S.el.tip.hidden = true;
  }
  /** After a redraw: the element under the tip may be new; the words may have changed. */
  function refreshTip() {
    if (!S.tip) return;
    if (!S.tip.anchor.isConnected) {
      let again = null;
      const at = doc.activeElement;
      if (at && S.root.contains(at) && at.closest) again = at.closest('[data-tip]');
      if (!again || again.getAttribute('data-tip') !== S.tip.key) {
        const all = S.root.querySelectorAll('[data-tip]');
        for (let i = 0; i < all.length && !again; i++)
          if (all[i].getAttribute('data-tip') === S.tip.key && all[i].matches(':hover')) again = all[i];
      }
      if (!again) return hideTip();
      S.tip.anchor = again;
      again.setAttribute('aria-describedby', 'lfh-tip');
    }
    const html = tipHtml(S.tip.key);
    if (!html) return hideTip();
    if (html !== S.tip.html) {
      S.tip.html = html;
      S.el.tip.innerHTML = html;
    }
    placeTip();
  }

  /* ───────────────────────────── first-time hints, each once ───────────────────────────── */
  const HINTS = [
    {
      id: 'beat',
      at: 'top',
      title: 'The beat',
      text: 'Pilots and foes share this bar. At the notch foes plant: their marks stop moving. At the end, the downbeat, every foe acts at once. Be elsewhere by then.',
      when: () => true,
    },
    {
      id: 'dice',
      at: 'bottom',
      title: 'The dice',
      text: 'Each beat rolls 4 of your 15 dice. A hollow square is 1 AP. A symbol is an etherion, for Ethereal faces and the Shaper. A spent die goes back to the pool.',
      when: (m, ui, h) => !!h && h.held.length > 0,
    },
    {
      id: 'focus',
      at: 'top',
      title: 'Focus',
      text: 'Hold Q and the world slows while you read and aim. It costs nothing.',
      when: (m) => m.round >= 1 && ((m.lf && m.lf.bt) || 0) > 30,
    },
    {
      id: 'shaper',
      at: 'bottom',
      title: 'The Shaper',
      text: 'Z, X, C and V reshape the land for 1 etherion; hold Shift for the second cast. A mound is cover. A trench is a delay. It never deals damage.',
      when: (m, ui, h) => !!h && ['M', 'C', 'S', 'T'].some((el) => canCast(h, el)),
    },
    {
      id: 'flip',
      at: 'bottom',
      title: 'Two faces',
      text: 'Press the card’s key again, or F, to flip to its Ethereal face. Playing either face sends the whole card away for that face’s cooldown.',
      when: (m, ui) => !!(ui.armed && ui.armed.kind === 'face'),
    },
  ];
  function drawHints(m, ui, h) {
    const el = S.el.hint;
    const H = S.hints;
    if (!hintsOn() || m.over || ui.paused) {
      if (H.now) {
        H.now = null;
        el.hidden = true;
      }
      return;
    }
    const t = now();
    if (H.now) {
      // a hint steps aside by itself after a while; it has been read or it has not
      if (!ui.focus && t - H.at > 14000) closeHint();
      return;
    }
    if (t - H.at < 1500) return;
    const next = HINTS.find((x) => !H.seen[x.id] && x.when(m, ui, h));
    if (!next) return;
    H.now = next.id;
    H.at = t;
    el.className = 'lfh-hint at-' + next.at;
    el.innerHTML = `<p class="lfh-kick">Hint</p><p><b>${esc(next.title)}.</b> ${esc(next.text)}</p><button class="lfh-btn" data-act="hud.hint" data-arg="${next.id}">Got it</button>`;
    el.hidden = false;
  }
  function closeHint() {
    const H = S.hints;
    if (!H.now) return;
    H.seen[H.now] = true;
    H.now = null;
    H.at = now();
    S.el.hint.hidden = true;
    store.write();
  }

  /* ───────────────────────────── pause menu and end banner ───────────────────────────── */
  const END_AFTER = 2500; // ms between the mission ending and this HUD's own banner, when nobody asks for it sooner
  function drawVeil(m, ui) {
    if (m.over && !S.overAt) S.overAt = now();
    if (m.over && !S.endShown && now() - S.overAt >= END_AFTER) S.endShown = true;
    const want = m.over ? (S.endShown ? 'end' : '') : ui.paused ? 'pause' : '';
    const sig = want + '|' + S.confirm + '|' + (m.won ? 1 : 0) + '|' + S.doneSent;
    if (sig === S.sig.veil) return;
    S.sig.veil = sig;
    const el = S.el.veil;
    const was = S.veil;
    S.veil = want;
    S.root.classList.toggle('is-veiled', !!want);
    if (!want) {
      el.hidden = true;
      el.innerHTML = '';
      // the keyboard goes back to the game: a focused button would take Space and Enter from it
      const at = doc.activeElement;
      if (was && at && at !== doc.body && S.root.contains(at) && at.blur) at.blur();
      return;
    }
    hideTip();
    if (S.open && ui.basics && Mi() && Mi().basics) Mi().basics(false);
    S.open = null;
    el.className = 'lfh-veil is-' + want;
    el.innerHTML = want === 'pause' ? pauseHtml(m) : endHtml(m);
    el.hidden = false;
    // the menu is not a trap: Tab goes on from it to every control of the HUD, which stays readable beside it
    const first = el.querySelector('[data-focus]') || el.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }
  /** lf-main.js asks for the end banner; done() is its own way on. Returns true: the HUD has it. */
  function end(m, done) {
    S.onDone = typeof done === 'function' ? done : null;
    S.endShown = true;
    S.sig.veil = null;
    if (S.root && m) frame(m, S.ui);
    return true;
  }
  function modeOf() {
    const run = (LF.App && LF.App.run) || null;
    return run && LF.Run && LF.Run.mode
      ? safe(() => LF.Run.mode(run))
      : run && run.lf && run.lf.mode
        ? run.lf.mode
        : null;
  }
  function pauseHtml(m) {
    const mode = modeOf();
    const proving = mode === 'proving' || !!(m.lf && m.lf.proving);
    const out = proving
      ? 'Leave the Proving Ground'
      : mode === 'run' || mode === 'expedition'
        ? 'Save and leave'
        : 'Abandon the mission';
    const leave = proving
      ? 'The Proving Ground keeps nothing: there is nothing to lose.'
      : mode === 'run' || mode === 'expedition'
        ? 'The expedition is saved as it stands. Continue, on the title screen, comes back to this beat.'
        : 'A skirmish is not saved: this mission is dropped.';
    if (S.confirm)
      return `<div class="lfh-dialog lfh-panel" role="dialog" aria-labelledby="lfh-dlg-t"><p class="lfh-kick">Paused</p><h2 id="lfh-dlg-t">${out}?</h2>
        <p>${leave}</p>
        <div class="lfh-dialog-acts"><button class="lfh-btn lfh-big" data-act="hud.abandon-no" data-focus>Stay</button><button class="lfh-btn lfh-big lfh-danger" data-act="hud.abandon-yes">${out}</button></div></div>`;
    return `<div class="lfh-dialog lfh-panel" role="dialog" aria-labelledby="lfh-dlg-t"><p class="lfh-kick">Beat ${m.round}</p><h2 id="lfh-dlg-t">Paused</h2>
      <p class="lfh-tip-sub">The beat is stopped. Nothing moves until you resume. Tab reads every card and die.</p>
      <div class="lfh-dialog-acts is-col"><button class="lfh-btn lfh-big lfh-primary" data-act="hud.resume" data-focus>Resume ${kbd('Esc')}</button>
      <button class="lfh-btn lfh-big" data-act="hud.howto">How to play</button>
      <button class="lfh-btn lfh-big" data-act="hud.settings">Settings</button>
      <button class="lfh-btn lfh-big" data-act="hud.abandon">${out}</button></div></div>`;
  }
  function endHtml(m) {
    const won = !!m.won;
    const standing = (m.heroes || []).filter((h) => !h.downed).length;
    const why = won
      ? tx((m.objective && m.objective.text) || '')
      : standing === 0
        ? 'No pilot stands.'
        : m.clock && m.clock.value <= 0
          ? 'The clock ran out: ' + tx(m.clock.label || '').toLowerCase() + ' 0.'
          : 'The mission is lost.';
    const bonus = (m.bonus || [])
      .map(
        (b) =>
          `<li class="is-${b.achieved ? 'met' : 'lost'}">${ic(b.achieved ? 'hud.met' : 'hud.lost')}<span><b>${b.achieved ? 'Met' : 'Not met'}:</b> ${esc(tx(b.text))}</span></li>`,
      )
      .join('');
    const met = (m.bonus || []).filter((b) => b.achieved).length;
    return `<div class="lfh-dialog lfh-panel lfh-end ${won ? 'is-won' : 'is-lost'}" role="dialog" aria-labelledby="lfh-dlg-t"><p class="lfh-kick">${esc(tx(m.title || ''))} · beat ${m.round}</p>
      <h2 id="lfh-dlg-t" class="lfh-banner">${won ? 'Mission complete' : 'Tumult keeps this one'}</h2>
      <p>${esc(why)}</p>
      ${bonus ? `<p class="lfh-kick lfh-kick-2">Bonus goals: ${met} of ${(m.bonus || []).length} met</p><ul class="lfh-bonus">${bonus}</ul>` : ''}
      <p class="lfh-tip-sub">${plural(standing, 'pilot')} standing of ${(m.heroes || []).length}. ${plural((m.stats && m.stats.kills) || 0, 'foe')} destroyed.</p>
      <div class="lfh-dialog-acts"><button class="lfh-btn lfh-big lfh-primary" data-act="hud.done" data-focus${S.doneSent ? ' aria-disabled="true"' : ''}>${won ? 'Onward' : 'Carry on'}</button></div></div>`;
  }

  /* ───────────────────────────── input: one click handler, and keys inside the overlays only ───────────────────────────── */
  function onClick(ev) {
    let el = ev.target;
    while (el && el !== S.root && !(el.getAttribute && el.getAttribute('data-act'))) el = el.parentNode;
    // the HUD answers its own controls: the shell's handler on the document must not redraw the screen for them
    ev.stopPropagation();
    if (!el || el === S.root) return;
    ev.preventDefault();
    const name = el.getAttribute('data-act');
    const arg = el.getAttribute('data-arg');
    if (el.getAttribute('aria-disabled') === 'true') {
      const why = el.querySelector('.lfh-why');
      refuse(
        el.getAttribute('data-why') ||
          (el.querySelector('b') ? el.querySelector('b').textContent + ': ' : '') +
            (why ? why.textContent.trim().replace(/^./, (c) => c.toLowerCase()) : 'not now'),
      );
      return;
    }
    if (LF.Audio && typeof LF.Audio.ui === 'function') safe(() => LF.Audio.ui('click'));
    act(name, arg, el);
    S.dirty = true;
    if (S.m) frame(S.m, S.ui);
    // a mouse click must not leave the keyboard on a HUD button: Space and Enter belong to the game
    if (ev.detail > 0 && !S.veil) {
      const at = doc.activeElement;
      if (at && at !== doc.body && S.root && S.root.contains(at) && at.blur) at.blur();
    }
  }
  function act(name, arg) {
    const Mis = Mi();
    const m = S.m;
    const ui = S.ui || {};
    const h = m ? flownOf(m, ui) : null;
    const arm = (a) => {
      if (!Mis) return;
      if (isArmed(ui, a) && Mis.disarm) Mis.disarm();
      else if (Mis.arm) Mis.arm(a);
    };
    switch (name) {
      case 'hud.face': {
        const [cid, fk] = arg.split('|');
        arm({ kind: 'face', card: cid, face: fk });
        break;
      }
      case 'hud.gear': {
        const [id, ai] = arg.split('|');
        arm({ kind: 'gear', card: 'gear~' + id, gear: id, i: +ai });
        break;
      }
      case 'hud.basic':
        arm({ kind: 'basic', key: arg });
        if (Mis && Mis.basics) Mis.basics(false);
        S.open = null;
        break;
      case 'hud.shape':
        arm({ kind: 'shape', cast: arg });
        if (asPop('shaper')) S.open = null;
        break;
      case 'hud.vcard':
        arm({ kind: 'vcard', i: +arg });
        break;
      case 'hud.fly':
        if (Mis && Mis.swap && (!h || h.uid !== +arg)) Mis.swap(+arg);
        break;
      case 'hud.pick':
        if (Mis && Mis.send && h) Mis.send({ t: 'pick', uid: h.uid, el: arg });
        break;
      case 'hud.leave':
        if (Mis && Mis.send && h) Mis.send({ t: 'leave', uid: h.uid, vid: +arg });
        break;
      case 'hud.use':
        if (Mis && Mis.send && h) {
          if (arg === 'interact') Mis.send({ t: 'interact', uid: h.uid });
          else if (arg.indexOf('board:') === 0) Mis.send({ t: 'board', uid: h.uid, vid: +arg.slice(6) });
          else if (arg.indexOf('rally:') === 0) Mis.send({ t: 'rally', uid: h.uid, target: +arg.slice(6) });
        }
        break;
      case 'hud.fold':
        S.fold[arg] = !folded(arg);
        store.write();
        break;
      case 'hud.open':
        if (arg === 'basic' && Mis && Mis.basics) Mis.basics(S.open !== 'basic');
        else toggle(arg);
        break;
      case 'hud.close':
        if (arg === 'basic' && Mis && Mis.basics) Mis.basics(false);
        toggle(arg, false);
        break;
      case 'hud.hint':
        closeHint();
        break;
      case 'hud.pause':
        S.confirm = false;
        if (Mis && Mis.pause) Mis.pause(true);
        break;
      case 'hud.resume':
        S.confirm = false;
        if (Mis && Mis.pause) Mis.pause(false);
        break;
      case 'hud.howto':
      case 'hud.settings':
        if (LF.App && LF.App.go) LF.App.go(name === 'hud.howto' ? 'howto' : 'settings', { back: 'mission' });
        break;
      case 'hud.abandon':
        S.confirm = true;
        break;
      case 'hud.abandon-no':
        S.confirm = false;
        break;
      case 'hud.abandon-yes':
        S.confirm = false;
        if (m && m.lf && m.lf.proving && Mis && Mis.leave) Mis.leave();
        else if (Mis && Mis.quit) Mis.quit();
        else if (LF.App && LF.App.quitMission) LF.App.quitMission();
        break;
      case 'hud.done':
        if (S.doneSent) break;
        S.doneSent = true;
        if (S.onDone) S.onDone();
        else if (Mis && typeof Mis.done === 'function') Mis.done();
        else if (LF.App && LF.App.missionDone) LF.App.missionDone(m);
        break;
      default:
        break;
    }
  }
  function toggle(name, on) {
    const want = on == null ? S.open !== name : !!on;
    S.open = want ? name : S.open === name ? null : S.open;
    S.dirty = true;
    return S.open === name;
  }
  function onOver(ev) {
    const t = ev.target && ev.target.closest ? ev.target.closest('[data-tip]') : null;
    if (t && S.root.contains(t)) {
      if (!S.tip || S.tip.anchor !== t) showTip(t);
    } else if (S.tip && ev.type === 'mouseover') {
      // the mouse has left for somewhere without words; the keyboard may still be on a control that has them
      const at = doc.activeElement;
      const kept = at && S.root.contains(at) && at.closest ? at.closest('[data-tip]') : null;
      if (kept && at.matches(':focus-visible')) showTip(kept);
      else hideTip();
    }
  }
  function onFocusOut(ev) {
    const to = ev.relatedTarget;
    if (S.tip && !(to && to.closest && to.closest('[data-tip]'))) hideTip();
  }
  function onLeave() {
    hideTip();
  }
  function onKey(ev) {
    // only inside the HUD's own overlays: the pause menu, and an open tooltip on a focused control
    if (ev.key !== 'Escape') return;
    if (
      S.tip &&
      S.tip.anchor &&
      doc.activeElement &&
      doc.activeElement !== doc.body &&
      S.tip.anchor.contains(doc.activeElement)
    ) {
      // Escape shuts the words first; the next Escape is the game's
      ev.preventDefault();
      ev.stopPropagation();
      hideTip();
      return;
    }
    if (S.veil === 'pause') {
      ev.preventDefault();
      ev.stopPropagation();
      act(S.confirm ? 'hud.abandon-no' : 'hud.resume');
      S.dirty = true;
      if (S.m) frame(S.m, S.ui);
    }
  }
  /** Put the keyboard on the first card of the kit (or the first control there is). */
  function focus() {
    if (!S.root) return false;
    const el = S.root.querySelector('.lfh-cards button') || S.root.querySelector('button');
    if (el) el.focus();
    return !!el;
  }
  /** lf-main.js says B was pressed. */
  function basics(on) {
    toggle('basic', !!on);
  }
  function onResize() {
    if (!S.root) return;
    const w = S.root.clientWidth || g.innerWidth;
    const cls = w >= 1200 ? 'wide' : w >= 700 ? 'mid' : 'narrow';
    if (cls !== S.w) {
      S.w = cls;
      S.root.setAttribute('data-w', cls);
      S.open = null;
    }
    S.dirty = true;
    hideTip();
  }
  function onPrefs() {
    S.dirty = true;
  }

  /* ───────────────────────────── mount, frame, unmount ───────────────────────────── */
  function loadCss() {
    let link = doc.getElementById('lf-hud-css');
    if (link) {
      S.cssReady = link.getAttribute('data-ready') === '1';
      return link;
    }
    link = doc.createElement('link');
    link.id = 'lf-hud-css';
    link.rel = 'stylesheet';
    link.href = CSS_HREF;
    const ready = () => {
      link.setAttribute('data-ready', '1');
      S.cssReady = true;
      if (S.root) S.root.style.visibility = '';
      S.dirty = true;
    };
    link.addEventListener('load', ready);
    link.addEventListener('error', ready); // without its sheet the HUD is plain, not missing
    doc.head.appendChild(link);
    return link;
  }
  function build() {
    const root = S.root;
    root.innerHTML = skeleton();
    S.el = {};
    root.querySelectorAll('[data-ref]').forEach((el) => (S.el[el.getAttribute('data-ref')] = el));
    S.sig = {};
    S.labels = new Map();
    S.floaters = [];
    S.tip = null;
    S.veil = '';
    S.dirty = true;
  }
  function mount(rootEl) {
    if (!rootEl) return;
    if (S.root && S.root !== rootEl) unmount();
    if (S.root === rootEl && S.el.top && S.el.top.isConnected) return;
    const fresh = S.root !== rootEl;
    S.root = rootEl;
    loadCss();
    rootEl.classList.add('lfh');
    rootEl.style.pointerEvents = 'none'; // the land takes every click the HUD's own controls do not
    if (!S.cssReady) rootEl.style.visibility = 'hidden';
    const saved = store.read();
    S.fold = saved.fold && typeof saved.fold === 'object' ? saved.fold : {};
    S.hints.seen = {};
    (saved.hints || []).forEach((id) => (S.hints.seen[id] = true));
    S.hints.now = null;
    S.hints.at = now();
    S.w = '';
    build();
    onResize();
    if (fresh) {
      S.lines = [];
      S.lineN = 0;
      S.said = {};
      S.confirm = false;
      S.doneSent = false;
      S.onDone = null;
      S.overAt = 0;
      S.endShown = false;
      S.names = {};
      S.open = null;
      S.n = 0;
      rootEl.addEventListener('click', onClick);
      rootEl.addEventListener('mouseover', onOver);
      rootEl.addEventListener('focusin', onOver);
      rootEl.addEventListener('focusout', onFocusOut);
      rootEl.addEventListener('mouseleave', onLeave);
      rootEl.addEventListener('keydown', onKey);
      g.addEventListener('resize', onResize);
      g.addEventListener('lf-prefs', onPrefs);
    }
  }
  function unmount() {
    const root = S.root;
    if (!root) return;
    root.removeEventListener('click', onClick);
    root.removeEventListener('mouseover', onOver);
    root.removeEventListener('focusin', onOver);
    root.removeEventListener('focusout', onFocusOut);
    root.removeEventListener('mouseleave', onLeave);
    root.removeEventListener('keydown', onKey);
    g.removeEventListener('resize', onResize);
    g.removeEventListener('lf-prefs', onPrefs);
    root.innerHTML = '';
    root.classList.remove('lfh');
    root.removeAttribute('data-w');
    root.style.pointerEvents = '';
    root.style.visibility = '';
    S.root = null;
    S.el = {};
    S.m = null;
    S.ui = null;
    S.tip = null;
    S.labels = new Map();
    S.floaters = [];
    S.veil = '';
  }

  function warnings(m) {
    const lf = m.lf;
    if (!lf) return;
    const keep = (g.TL && g.TL.DEEP_MAX) || 256;
    // the land keeps its newest marks; the set counts what it has let go
    const rt = typeof LF.rt === 'function' ? safe(() => LF.rt(m)) : null;
    const dropped = rt && rt.set && rt.set.dropped > 0;
    if (dropped || (lf.casts && lf.casts.length > keep))
      sayOnce(
        'forgot',
        'The land has forgotten its oldest mark. It keeps the newest ' + keep + '; the rest heal.',
        'warn',
      );
    if (LF.Hud.debug && lf.warn) lf.warn.forEach((w, i) => sayOnce('warn' + i, 'Sim: ' + w, 'dim'));
  }

  function frame(m, ui) {
    if (!S.root || !m) return;
    const t0 = S.measure ? now() : 0;
    if (!S.el.top || !S.el.top.isConnected) build(); // the shell redrew the screen under us
    if (m !== S.m) {
      // another mission: nothing of the last one is kept
      S.dirty = true;
      S.sig = {};
      if (S.m) {
        S.lines = [];
        S.lineN++;
        S.said = {};
        S.doneSent = false;
        S.confirm = false;
      }
      S.onDone = null;
      S.overAt = 0;
      S.endShown = false;
      S.names = {};
      S.narrated = false;
      viewCache.clear();
    }
    S.m = m;
    S.ui = ui = ui || {};
    S.n++;
    const h = flownOf(m, ui);
    if (typeof ui.basics === 'boolean' && ui.basics !== (S.open === 'basic') && !(ui.basics && S.open))
      toggle('basic', ui.basics);
    drawBeat(m, ui);
    if (S.n % 15 === 0) warnings(m);
    drawPanels(m, ui, h);
    drawWorld(m, ui, h);
    if (S.n % 6 === 0 || S.dirty) {
      drawHints(m, ui, h);
      if (S.no.text && now() > S.no.until) {
        S.no.text = '';
        S.el.no.classList.remove('is-on');
      }
    }
    drawVeil(m, ui);
    S.dirty = false;
    if (S.measure) {
      S.cost.push(now() - t0);
      if (S.cost.length > 2000) S.cost.shift();
    }
  }
  function perf(reset) {
    const a = S.cost.slice().sort((x, y) => x - y);
    const out = a.length
      ? {
          frames: a.length,
          mean: a.reduce((s, v) => s + v, 0) / a.length,
          p50: a[(a.length * 0.5) | 0],
          p95: a[(a.length * 0.95) | 0],
          max: a[a.length - 1],
        }
      : { frames: 0, mean: 0, p50: 0, p95: 0, max: 0 };
    if (reset) S.cost = [];
    return out;
  }

  LF.Hud = {
    mount,
    unmount,
    frame,
    events,
    end,
    basics,
    focus,
    act,
    toggle,
    isOpen: (name) => S.open === name,
    keyOrder,
    addPanel,
    say,
    perf,
    debug: false,
    get measure() {
      return S.measure;
    },
    set measure(v) {
      S.measure = !!v;
    },
    CASTS,
    HINTS,
  };
})(typeof window !== 'undefined' ? window : global);
