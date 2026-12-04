/* Landfall — objectives. Global LF.

   STARTER. Three objectives, written to show the pattern: 'hold' (the Swarm's beacon), 'kill' (an elite, the
   Heart) and 'free' (the Proving Ground, which nothing ends). The other kinds the engine deals out (vault,
   find, valve, salvage, survey) are for whoever takes this file over; until then a mission of that kind runs
   with no objective and 'objective:<kind>' is noted once in m.lf.warn.

   An objective is what the mission asks, on the land. Its state is the engine's own m.objective (plain data:
   add to it what the land needs). The core calls it at fixed points of the tick:

     LF.objective('kind', {
       setup(m)                    once, when the mission is sited
       tick(m)                     every tick, after bodies have moved (sightings, docks, things walked onto)
       downbeat(m)                 at the round end, where the engine counts a hold (after Wounds, before the clock)
       interact(m, h, prop) -> bool   a pilot's Interact channel has completed on this prop: do the work and
                                   return true (the core then takes the cost), or false if there was nothing to do
       check(m)                    every tick, last: set m.won or m.lost; T.checkEnd turns that into m.over
       hud(m) -> [lines]           what the HUD shows, most important first
       // optional:
       usable(m, h, prop) -> bool  may this pilot work this prop now? (default: any prop but a burrow)
       cost(m, h, prop) -> { ap, elt, eln }   what the Interact costs (default: T.RULES.INTERACT_AP)
       down(m, h)                  a pilot has just gone down (LF.hurt calls it)
       reveal(m, x, z, r, by)      a reveal swept this ground (LF.reveal calls it)
     })

   Props are the site's (m.lf.site.props: { id: 'kind:node', kind, node, x, z, y, state }); `state` is the
   objective's to change. No DOM, no Math.random, nothing stored outside m. */
(function (g) {
  'use strict';
  const LF = (g.LF = g.LF || {});
  const K = LF.K;

  /** The site's prop of this kind (on this node, if given). */
  const prop = (m, kind, node) => m.lf.site.props.find((p) => p.kind === kind && (node == null || p.node === node)) || null;

  /* hold: a pilot standing within K.HOLD_R of the beacon at the downbeat counts the beat. */
  const beacon = (m) => prop(m, 'beacon', m.objective.node) || m.lf.site.pads[m.objective.node];
  const holders = (m) => {
    const b = beacon(m);
    return b ? g.T.liveHeroes(m).filter((h) => Math.hypot(h.lf.x - b.x, h.lf.z - b.z) <= K.HOLD_R + h.lf.r) : [];
  };
  LF.objective('hold', {
    setup(m) {
      const b = prop(m, 'beacon', m.objective.node);
      if (b) b.state = 'idle';
    },
    tick() {},
    downbeat(m) {
      const ob = m.objective;
      const b = prop(m, 'beacon', ob.node);
      if (!holders(m).length) {
        g.T.say(m, 'No pilot near the beacon: the beat does not count.', 'sys');
        return;
      }
      ob.held++;
      g.T.say(m, `The beacon holds (${ob.held}/${ob.need}).`, 'sys');
      if (b) {
        b.state = 'held';
        LF.emit(m, { t: 'prop', id: b.id, state: b.state, n: ob.held });
      }
      if (ob.held >= ob.need) {
        m.won = true;
        g.T.say(m, 'The Terminal logs the way through. Held!', 'sys');
      }
    },
    interact: () => false,
    usable: () => false,
    check() {},
    hud(m) {
      const ob = m.objective;
      return [`Hold the beacon: ${ob.held}/${ob.need}`, holders(m).length ? 'A pilot is at the beacon.' : 'No pilot at the beacon.'];
    },
  });

  /* kill: the mission is won when no foe of the target type stands. */
  LF.objective('kill', {
    setup() {},
    tick() {},
    downbeat() {},
    interact: () => false,
    usable: () => false,
    check(m) {
      if (!g.T.liveEnemies(m).some((e) => e.type === m.objective.target)) m.won = true;
    },
    hud(m) {
      const t = g.T.liveEnemies(m).find((e) => e.type === m.objective.target);
      return [m.objective.text || 'Destroy the target', t ? `${t.name}: ${t.hp}/${t.maxHp}${t.shield ? ' (Shield ' + t.shield + ')' : ''}` : 'Destroyed.'];
    },
  });

  /* free: nothing to win and nothing to lose. A pilot who goes down gets up again at once. */
  LF.objective('free', {
    setup() {},
    tick() {},
    downbeat() {},
    interact: () => false,
    usable: () => false,
    check() {},
    down(m, h) {
      h.downed = false;
      h.hp = g.T.RULES.RALLY_HP;
      g.T.say(m, `${h.name} gets back up (${h.hp}).`, 'sys');
      g.T.fx(m, { t: 'revive', ent: h.uid });
    },
    hud: (m) => [m.objective.text || 'The Proving Ground: nothing to win, nothing to lose.'],
  });
})(typeof window !== 'undefined' ? window : global);
