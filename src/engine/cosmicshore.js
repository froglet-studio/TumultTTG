/* ============================================================================
   TUMULT — A PILOT IN COSMIC SHORE (Shombith, 2026-12-02)
   A pilot a player makes in Tumult also flies in Cosmic Shore, where a pilot does not carry powers: it
   carries one CALLSIGN, a sight that lights one kind of thing in the world (Cosmic Shore's
   Docs/Pilots/CALLSIGNS.md). This file turns a Tumult kit into Cosmic Shore's terms:

     T.csRank(rec)        every callsign the kit leans toward, best first ({ word, score })
     T.csOffer(rec, used) the three the player may choose from (Shombith: "top 3"), skipping callsigns
                          another of their pilots already carries (one pilot a callsign)
     T.csBios(rec, word)  ready-made bio lines for Cosmic Shore; the player may pick one or write their own
     T.csAssign(list)     each pilot's callsign for Cosmic Shore: its own choice when that is free, else the
                          best free one. The Worker sends this to Cosmic Shore.

   The rule, a sentence a player could work by hand: every trait card votes for callsigns by what its two
   faces do, each vote weighted by the points on the card (P + E, at least 1); the clades add a vote of
   their own; the most votes wins. Pure and deterministic, like the rest of the engine.
   ========================================================================== */
(function (T) {
  /** Cosmic Shore's eighteen callsigns (PilotVision), and what each one sees there. */
  T.CS_CALLSIGNS = {
    ENSIGN: 'your domain’s mass',
    MANGER: 'where the creatures are heading',
    ANVIL: 'Mass crystals',
    VOLT: 'Charge crystals',
    ZODIAC: 'Space crystals',
    SUNDIAL: 'Time crystals',
    OPAL: 'Omni crystals',
    RAMPART: 'shielded prisms',
    CITADEL: 'super-shielded prisms',
    HORNET: 'danger prisms',
    IVY: 'plants',
    TALON: 'predators',
    DOE: 'grazers',
    WINGMAN: 'vessels on your side',
    BANDIT: 'opposing vessels',
    NEEDLE: 'switches, gates and goals',
    GALLEON: 'Arks and their cargo',
    FLUME: 'tunnels',
  };
  const WORDS = Object.keys(T.CS_CALLSIGNS);

  // what a verb on a face reads as in Cosmic Shore
  const VERB = {
    shield: 'RAMPART',
    anchor: 'RAMPART',
    field: 'RAMPART',
    strike: 'BANDIT',
    wound: 'BANDIT',
    mark: 'BANDIT',
    execute: 'BANDIT',
    stripShield: 'BANDIT',
    aim: 'BANDIT',
    throw: 'BANDIT',
    heal: 'WINGMAN',
    empower: 'WINGMAN',
    link: 'WINGMAN',
    guide: 'WINGMAN',
    cleanse: 'WINGMAN',
    weaken: 'HORNET',
    force: 'HORNET',
    thorns: 'HORNET',
    stasis: 'HORNET',
    hazardImmune: 'HORNET',
    move: 'FLUME',
    blink: 'FLUME',
    haste: 'FLUME',
    hover: 'FLUME',
    spring: 'FLUME',
    swap: 'FLUME',
    reveal: 'NEEDLE',
    interact: 'NEEDLE',
    fix: 'NEEDLE',
    engine: 'NEEDLE',
    hidden: 'NEEDLE',
    decoy: 'NEEDLE',
    hold: 'GALLEON',
    morph: 'MANGER',
  };
  // verbs that make or move dice vote for the crystal of the kit's element
  const ECONOMY = ['mint', 'draw', 'reroll', 'rest', 'rewind'];
  const CRYSTAL = { M: 'ANVIL', C: 'VOLT', S: 'ZODIAC', T: 'SUNDIAL' };
  // clades whose way of life reads in Cosmic Shore
  const HUNTERS =
    'owl lynx caracal ocelot tiger cheetah fox fennec jackal coyote hyena wolf orca eagle hawk crocodile mantis scorpion lionfish shoebill heron octopus eel basilisk'.split(
      ' ',
    );
  const GRAZERS = 'yak bison oryx ram moose deer zebra hare black_hare sloth tortoise kangaroo'.split(' ');
  const GROWERS = 'flytrap cordyceps'.split(' ');
  const CLADE_VOTE = 3; // a clade's vote, about one well-trained card

  const pointsOn = (rec, cid) => {
    const u = (rec.up && rec.up[cid]) || [0, 0];
    return Math.max(1, (u[0] || 0) + (u[1] || 0));
  };
  const eOn = (rec, cid) => ((rec.up && rec.up[cid]) || [0, 0])[1] || 0;

  /** The element the kit leans on most, by points ('M', 'C', 'S', 'T'), or '' when none leads. */
  T.csElement = function (rec) {
    const by = { M: 0, C: 0, S: 0, T: 0 };
    (rec.cards || []).forEach((cid) => {
      const c = T.CARD[cid];
      if (c && by[c.el] != null) by[c.el] += pointsOn(rec, cid);
    });
    const best = Object.keys(by).sort((a, b) => by[b] - by[a]);
    return by[best[0]] > by[best[1]] ? best[0] : '';
  };

  /** Every callsign with a vote, best first; ties go to the order of T.CS_CALLSIGNS. */
  T.csRank = function (rec) {
    const score = {};
    WORDS.forEach((w) => (score[w] = 0));
    const el = T.csElement(rec);
    (rec.cards || []).forEach((cid) => {
      const c = T.CARD[cid];
      if (!c) return;
      const w = pointsOn(rec, cid);
      const seen = new Set();
      [c.P, c.E].forEach((face) =>
        ((face && face.fx) || []).forEach((fx) => {
          let word = VERB[fx.v];
          if (!word && ECONOMY.includes(fx.v)) word = CRYSTAL[el] || 'OPAL';
          if (word === 'RAMPART' && eOn(rec, cid) >= 3) word = 'CITADEL';
          if (word && !seen.has(word)) (seen.add(word), (score[word] += w));
        }),
      );
    });
    (rec.species || []).forEach((s) => {
      if (HUNTERS.includes(s)) score.TALON += CLADE_VOTE;
      if (GRAZERS.includes(s)) score.DOE += CLADE_VOTE;
      if (GROWERS.includes(s)) score.IVY += CLADE_VOTE;
    });
    if (rec.domain) score.ENSIGN += 1; // a pilot who names their domain sees it, on a tie
    if (CRYSTAL[el]) score[CRYSTAL[el]] += 1;
    return WORDS.map((word, i) => ({ word, score: score[word], i }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.i - b.i)
      .map(({ word, score }) => ({ word, score }));
  };

  /** The three callsigns offered for this pilot, best first, skipping those in `used` (another pilot's). */
  T.csOffer = function (rec, used) {
    const taken = new Set(used || []);
    const ranked = T.csRank(rec).map((x) => x.word);
    // a kit with fewer than three votes is topped up from the whole list, in its order
    return ranked
      .concat(WORDS)
      .filter((w, i, a) => a.indexOf(w) === i && !taken.has(w))
      .slice(0, 3);
  };

  const cladeName = (s) => (T.SPECIES[s] ? T.SPECIES[s].name : s).toLowerCase();
  const DOMAIN = { jade: 'Jade', ruby: 'Ruby', gold: 'Gold' };
  /** Three ready-made Cosmic Shore bio lines for this pilot and callsign. Plain ASCII, as Cosmic Shore's font needs. */
  T.csBios = function (rec, word) {
    const first = String(rec.name || 'They').split(' ')[0];
    const [, a, b] = rec.species || [];
    const sees = T.CS_CALLSIGNS[word] || 'what others miss';
    const dom = DOMAIN[rec.domain];
    const lines = [
      `Part human, part ${cladeName(a)}, part ${cladeName(b)}, ${first} flies as ${word} and always sees ${sees}.`,
      `${first} learned to read the deep in Tumult's expeditions. In the HyperSea, ${word} lights ${sees}.`,
      dom
        ? `${first} flies for the ${dom} domain. Ask ${first} where the ${sees} are; ${first} already knows.`
        : `Ask ${first} where the ${sees} are; ${first} already knows.`,
    ];
    return lines.map((l) => l.replace(/[’‘]/g, "'").replace(/[^\x20-\x7e]/g, ''));
  };

  /**
   * Each pilot's callsign in Cosmic Shore, one pilot a callsign (Shombith, 2026-12-02): a pilot keeps the
   * callsign it chose unless a pilot earlier in the list chose it too; every other pilot takes its best free one.
   * Returns [{ id, word, bio }] in the list's order.
   */
  T.csAssign = function (list) {
    list = list || [];
    // first every callsign a player chose, the first pilot to choose one keeping it; then the rest take
    // their best free one, in the list's order
    const chosen = new Map();
    list.forEach((rec, i) => {
      const own = rec.cs && T.CS_CALLSIGNS[rec.cs.callsign] ? rec.cs.callsign : '';
      if (own && !chosen.has(own)) chosen.set(own, i);
    });
    const used = new Set(chosen.keys());
    return list.map((rec, i) => {
      const own = rec.cs && T.CS_CALLSIGNS[rec.cs.callsign] ? rec.cs.callsign : '';
      let word = own && chosen.get(own) === i ? own : '';
      if (!word) used.add((word = T.csOffer(rec, [...used])[0]));
      const bio = rec.cs && rec.cs.bio && own === word ? rec.cs.bio : T.csBios(rec, word)[0];
      return { id: rec.id, word, bio };
    });
  };

  /** A recipe's `cs` block as the rules allow it, or null: a known callsign and a bio of at most 280 plain characters. */
  T.csValid = function (cs) {
    if (!cs || typeof cs !== 'object' || !T.CS_CALLSIGNS[cs.callsign]) return null;
    const bio =
      typeof cs.bio === 'string'
        ? cs.bio
            .replace(/\s+/g, ' ')
            .replace(/[^\x20-\x7e]/g, '')
            .trim()
            .slice(0, 280)
        : '';
    return bio ? { callsign: cs.callsign, bio } : { callsign: cs.callsign };
  };
})(typeof window !== 'undefined' ? (window.T = window.T || {}) : (global.T = global.T || {}));
