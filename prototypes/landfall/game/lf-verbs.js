/* Landfall — verbs. Global LF.

   STARTER. This file holds four verbs, written to show the pattern; whoever takes it over adds the rest
   (docs/samples/verbs-needed.md lists every verb the trait cards, basics, gear and vehicle cards use, by how
   often). A verb that is missing is skipped at play time and named once in m.lf.warn ('verb:<name>').

   A verb is one effect of a recipe, carried out on the land:

     LF.verb('name', (ctx, fx) => { ... })

   fx is the effect as the card data has it ({ v: 'strike', kind: 'melee', dmg: (P, E) => 3 + P, ... }).
   ctx is built by lf-play.js (its makeCtx documents every field): m, src, P, E, the aim (tx, tz, ty, target,
   ally), and helpers: ctx.mag(x) for a magnitude, ctx.flag(x) for a yes/no, ctx.val(fx, key) for a magnitude
   that falls back to fx.elseVal when the effect's condition did not hold, ctx.each(list, fn) to visit units
   still standing, ctx.engine(fx, o) to hand a board-free effect to the engine for one named recipient.

   Rules for a verb:
     - distances are the land's: LF.gap(a, b) <= LF.K.MELEE is "beside", n spaces is n * LF.K.SPACE;
     - damage goes through LF.hurt, pushes and pulls through LF.shoveUnit, land through LF.castLand;
     - conditions (ifAdjacent, ifAir ...) are already judged when the verb is called: do not test them again;
     - no DOM, no Math.random, nothing stored outside m. */
(function (g) {
  'use strict';
  const LF = (g.LF = g.LF || {});
  const K = LF.K;

  const foes = (m) => g.T.liveEnemies(m).filter((e) => e.lf);

  /* strike: damage. kind 'melee' | 'los' | 'any' strike the target; 'area' every foe within a space of the
     striker; 'nodeArea' every foe around the ground point; 'zone_all' every foe in sight. The numbers, Shield,
     Marks, Empower and weapons are all T.damage's, behind LF.hurt.
     Not yet: stripShield, revealTarget, a striking form's own push (Morph). */
  LF.verb('strike', (ctx, fx) => {
    const { m, src } = ctx;
    const dmg = ctx.val(fx, 'dmg');
    if (dmg <= 0) return;
    const opt = {
      kind: fx.kind === 'zone_all' || fx.kind === 'nodeArea' ? 'area' : fx.kind,
      pierce: ctx.flag(fx.pierce),
      trueDmg: !!fx.trueDmg,
      strike: true,
      label: ctx.card ? `uses ${ctx.face.n} on` : 'hits',
    };
    const range = m.lf.site.fog ? K.FOG_RANGE : K.RANGE;
    let list;
    if (fx.kind === 'area') list = foes(m).filter((e) => LF.gap(src, e) <= K.AREA);
    else if (fx.kind === 'zone_all') list = foes(m).filter((e) => LF.gap(src, e) <= range && LF.sees(m, src, e));
    else if (fx.kind === 'nodeArea') {
      const r = ((fx.radius != null ? ctx.mag(fx.radius) : 1) + 0.5) * K.SPACE;
      list = LF.near(m, ctx.tx, ctx.tz, r, (u) => u.kind === 'enemy');
    } else if (fx.nearest) {
      list = LF.near(m, src.lf.x, src.lf.z, 2, (u) => u.kind === 'enemy' && (fx.kind !== 'los' || LF.sees(m, src, u))).slice(0, 1);
    } else list = [ctx.target];
    ctx.each(list, (t) => {
      // a shot along a line is stopped by the land, whoever it was aimed at
      if (fx.kind === 'los' && !LF.sees(m, src, t)) {
        g.T.say(m, `${src.name}'s shot hits the ground short of ${t.name}.`);
        LF.emit(m, { t: 'miss', tgt: t.uid });
        return;
      }
      LF.hurt(m, src, t, dmg, opt);
      if (fx.onKill && t.kind === 'enemy' && !t.alive) ctx.run(fx.onKill);
    });
  });

  /* shield: who it reaches is settled here, on the land; what a Shield is stays the engine's (its numbers, the
     `next` form, a pilot's shieldBonus), called once for each pilot it reaches. */
  LF.verb('shield', (ctx, fx) => {
    const { m, src } = ctx;
    let list = [src];
    if (fx.next ? ctx.flag(fx.party) : fx.party || fx.ally) {
      const reach = !fx.next && fx.allyRange != null ? ctx.mag(fx.allyRange) * K.SPACE : Infinity;
      list = g.T.liveHeroes(m).filter((h) => h === src || LF.gap(src, h) <= reach);
    }
    const own = Object.assign({}, fx, { party: false, ally: false, allyRange: null });
    ctx.each(list, (h) => ctx.engine(own, { as: h }));
  });

  /* move: the pilot runs up to n spaces toward the ground point (or toward the target, stopping beside it).
     A free move with no point to go to becomes free Dashes this beat.
     Not yet: trample, carryAlly, exact. */
  LF.verb('move', (ctx, fx) => {
    const { m, src } = ctx;
    const n = ctx.mag(fx.n);
    if (n <= 0) return;
    if (g.T.isAnchored(src)) {
      g.T.say(m, `${src.name} is Anchored and cannot move.`, 'sys');
      return;
    }
    let x = ctx.tx;
    let z = ctx.tz;
    let stop = 0;
    if (fx.toward && ctx.target) {
      x = ctx.target.lf.x;
      z = ctx.target.lf.z;
      stop = src.lf.r + ctx.target.lf.r + 0.002;
    } else if (!ctx.point) {
      if (fx.free) ctx.pendingFreeMove += n;
      return;
    }
    const d = Math.hypot(x - src.lf.x, z - src.lf.z) - stop;
    if (d > 0) LF.dashBody(m, src, x - src.lf.x, z - src.lf.z, Math.min(n * K.SPACE, d), { free: ctx.flag(fx.climb) });
  });

  /* force: push the target away from the pilot or pull it toward them, n spaces. With `area`, every foe
     within `radius` spaces. Who holds, how far gravity carries it and what it costs them is LF.shoveUnit's. */
  LF.verb('force', (ctx, fx) => {
    const { m, src } = ctx;
    const n = ctx.mag(fx.n);
    if (n <= 0) return;
    const r = (fx.radius != null ? ctx.mag(fx.radius) : 1) * K.SPACE;
    const list = fx.area ? foes(m).filter((e) => LF.gap(src, e) <= r) : [ctx.target || ctx.last];
    const pull = fx.kind === 'choose' ? ctx.choice !== 'push' : fx.kind === 'pull';
    ctx.each(list, (t) => {
      if (t.kind !== 'enemy') return;
      let dx = t.lf.x - src.lf.x;
      let dz = t.lf.z - src.lf.z;
      if (!dx && !dz) ((dx = Math.cos(src.lf.yaw)), (dz = Math.sin(src.lf.yaw)));
      const moved = LF.shoveUnit(m, t, pull ? -dx : dx, pull ? -dz : dz, n, src, { pull });
      if (moved) g.T.say(m, `${t.name} is ${pull ? 'dragged' : 'knocked back'} ${moved}.`, 'hero');
    });
  });
})(typeof window !== 'undefined' ? window : global);
