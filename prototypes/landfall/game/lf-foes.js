/* Landfall — foes. Global LF.

   STARTER. Two policies, 'rush' (the Biter) and 'shooter' (the Stinger), written to show the pattern, and a
   catch-all '*' that makes every other foe behave as a rusher until its own policy is written. A foe whose
   policy is missing is named once in m.lf.warn ('policy:<name>'); the policy's name is the bestiary's
   (T.ENEMIES[type].policy).

   A policy is how one kind of foe spends a beat. The core calls it four times:

     LF.policy('name', {
       choose(m, e)  -> intent    beat start. The engine's intent shape ({ key, target, targetName, label, dmg,
                                  kind }) plus lf: { goalX, goalZ, stop, zone }: where it means to walk, how far
                                  short of it to stop, and (after the plant) the id of its zone. Plain data.
       steer(m, e)                optional, every tick of the move window: move the goal (a rusher chases).
       plant(m, e)                at K.PLANT_AT: lock the ground the blow will land on (LF.zone).
       resolve(m, e)              the downbeat: land the blow. Melee, aimed and area blows land on the planted
                                  ground and hit whoever stands there; only a shot along a line tracks its
                                  target, and the land stops it.
     })

   The core walks the foe toward its goal during the move window at speed * SPACE a beat (the slope taxing it),
   clears e.intent after resolve and keeps the engine's bookkeeping (e.lastKey, a hybrid's cooldown).
   One telegraphed move per foe per beat. No DOM, no Math.random (T.stream(m.rngs, 'lf-foes') if a policy
   needs chance), nothing stored outside m.

   The core also calls two optional hooks, not defined here yet (docs/core.md):
     LF.Foes.roundEnd(m)            in place of LF.foesRoundEnd (Warden shields, the Heart's phases)
     LF.Foes.hybrid(m, e, intent)   to let a hybrid foe play its card instead */
(function (g) {
  'use strict';
  const LF = (g.LF = g.LF || {});
  const K = LF.K;
  const Foes = (LF.Foes = LF.Foes || {});

  /** Whom a foe may go for: pilots standing, and decoys. */
  const candidates = (m) => g.T.liveHeroes(m).concat(m.decoys).filter((c) => c.lf);
  /** The nearest of them over the land (a decoy wins a tie, then the lower uid). */
  function nearest(m, e, filter) {
    return (
      candidates(m)
        .filter((c) => !filter || filter(c))
        .sort((a, b) => LF.dist(e, a) - LF.dist(e, b) || (b.kind === 'decoy') - (a.kind === 'decoy') || a.uid - b.uid)[0] || null
    );
  }
  const range = (m) => (m.lf.site.fog ? K.FOG_RANGE : K.RANGE);
  /** Can this foe shoot at c now: within range, a clear line over the land, and not a Hidden pilot? */
  const inSight = (m, e, c) => LF.gap(e, c) <= range(m) && !(c.kind === 'hero' && c.states.Hidden) && LF.sees(m, e, c);
  /** The foe's ability for this policy: the named one, else its first damaging one of these kinds. */
  function abilityKey(e, name, kinds) {
    const A = g.T.ENEMIES[e.type].abilities;
    if (A[name]) return name;
    return Object.keys(A).find((k) => A[k].dmg && kinds.includes(A[k].kind)) || Object.keys(A).find((k) => A[k].dmg) || null;
  }
  /** An intent in the engine's shape, with the land's part. */
  function intent(e, key, t, extra, lf) {
    const ab = g.T.ENEMIES[e.type].abilities[key];
    return {
      key,
      target: t ? t.uid : null,
      targetName: t ? t.name : null,
      label: `${ab.n}${t ? ' → ' + t.name : ''}${extra ? ' ' + extra : ''}`,
      dmg: ab.dmg ? g.T.enemyDmg(e, ab) : 0,
      kind: ab.kind,
      lf: Object.assign({ goalX: e.lf.x, goalZ: e.lf.z, stop: 0, zone: null }, lf),
    };
  }
  const targetOf = (m, I) => {
    const t = I.target != null ? LF.unit(m, I.target) : null;
    return t && t.lf && LF.standing(t) && candidates(m).includes(t) ? t : null;
  };
  /**
   * One blow of a foe's ability on one unit (the engine's `hit`): the damage through LF.hurt, then what the
   * ability does to a pilot still standing (push, Anchor, Weaken) and to the foe (heal).
   */
  Foes.hit = function (m, e, ab, t, opt) {
    const T = g.T;
    const o = Object.assign({ kind: ab.kind === 'area' ? 'area' : ab.kind === 'los' ? 'los' : 'melee', label: `uses ${ab.n} on` }, opt || {});
    // a pilot outside time is no target (the engine drops it before the blow): nothing of the ability reaches it
    const out = !!(t.states && t.states.Stasis);
    const dealt = LF.hurt(m, e, t, T.enemyDmg(e, ab), o);
    if (t.kind === 'hero' && !t.downed && !out) {
      if (ab.push && e.alive) LF.shoveUnit(m, t, t.lf.x - e.lf.x, t.lf.z - e.lf.z, ab.push, e);
      if (ab.anchor && !t.states.StatusImmune) {
        T.anchorEnt(m, t, ab.anchor);
        T.say(m, `${t.name} is Anchored for ${ab.anchor}.`, 'enemy');
      }
      if (ab.weaken && !t.states.StatusImmune) {
        const cur = t.states.Weak;
        t.states.Weak = { v: Math.max(ab.weaken, cur ? cur.v : 0), t: 1 };
      }
    }
    if (ab.heal && dealt > 0 && e.alive) {
      e.hp = Math.min(e.maxHp, e.hp + ab.heal);
      T.linkHeal(m, e, ab.heal);
    }
    return dealt;
  };

  /* ── rush: walk at the nearest pilot, plant a bite on the ground in front, bite whoever is still there ── */
  const BITE_R = K.MELEE * 0.75; // the planted disc; a jog carries a pilot out of it before the downbeat
  function rush(name) {
    return {
      choose(m, e) {
        const key = abilityKey(e, name, ['melee', 'area']);
        const t = nearest(m, e);
        if (!key || !t) return null;
        const ab = g.T.ENEMIES[e.type].abilities[key];
        // stop within touch of the target, not on top of it
        return intent(e, key, t, `(${g.T.enemyDmg(e, ab)})`, { goalX: t.lf.x, goalZ: t.lf.z, stop: e.lf.r + t.lf.r + K.MELEE * 0.4 });
      },
      steer(m, e) {
        const t = targetOf(m, e.intent);
        if (t) ((e.intent.lf.goalX = t.lf.x), (e.intent.lf.goalZ = t.lf.z));
      },
      plant(m, e) {
        const I = e.intent;
        const t = targetOf(m, I);
        if (!t) return;
        const d = LF.V.norm(t.lf.x - e.lf.x, t.lf.z - e.lf.z);
        const dx = d.l ? d.x : Math.cos(e.lf.yaw);
        const dz = d.l ? d.z : Math.sin(e.lf.yaw);
        const off = e.lf.r + BITE_R;
        I.lf.zone = LF.zone(m, e.uid, 'disc', { x: e.lf.x + dx * off, z: e.lf.z + dz * off, r: BITE_R }).id;
      },
      resolve(m, e) {
        const T = g.T;
        const I = e.intent;
        const ab = T.enemyAbility(e, I.key);
        const zone = I.lf.zone != null ? LF.zoneOf(m, I.lf.zone) : null;
        if (!ab || !zone) return;
        // whoever stands on the planted ground: the one it meant first, else the one nearest its centre
        const inIt = candidates(m).filter((c) => LF.inZone(zone, c.lf.x, c.lf.z, c.lf.r));
        const t = inIt.find((c) => c.uid === I.target) || inIt.sort((a, b) => LF.dist(zone, a) - LF.dist(zone, b) || a.uid - b.uid)[0];
        if (!t) {
          T.say(m, `${e.name} bites at empty ground.`, 'enemy');
          LF.emit(m, { t: 'miss', src: e.uid, tgt: I.target, x: zone.x, z: zone.z });
          return;
        }
        const wasHidden = !!e.states.Hidden;
        if (ab.ambush && wasHidden) T.say(m, `${e.name} erupts from hiding!`, 'enemy');
        Foes.hit(m, e, ab, t, { ambush: !!ab.ambush && wasHidden });
        if (wasHidden) delete e.states.Hidden;
      },
    };
  }
  LF.policy('rush', rush('bite'));

  /* ── shooter: find a line to the weakest pilot in sight, hold there, and shoot along it at the downbeat ── */
  LF.policy('shooter', {
    choose(m, e) {
      const key = abilityKey(e, 'sting', ['los']);
      const seen = candidates(m)
        .filter((c) => inSight(m, e, c))
        .sort((a, b) => a.hp - b.hp || a.uid - b.uid);
      const t = seen[0] || nearest(m, e);
      if (!key || !t) return null;
      const ab = g.T.ENEMIES[e.type].abilities[key];
      // with a line already, stand; without one, close in until there is one
      const lf = seen.length ? {} : { goalX: t.lf.x, goalZ: t.lf.z, stop: K.SPACE };
      return intent(e, key, t, `(${g.T.enemyDmg(e, ab)} zone)`, lf);
    },
    steer(m, e) {
      const I = e.intent;
      const t = targetOf(m, I);
      if (!t) return;
      const here = inSight(m, e, t);
      I.lf.goalX = here ? e.lf.x : t.lf.x;
      I.lf.goalZ = here ? e.lf.z : t.lf.z;
      I.lf.stop = here ? 0 : K.SPACE;
    },
    plant(m, e) {
      // the telegraph is the line to the target as it stands now; the shot itself follows the target
      const I = e.intent;
      const t = targetOf(m, I);
      if (t) I.lf.zone = LF.zone(m, e.uid, 'band', { x: e.lf.x, z: e.lf.z, x2: t.lf.x, z2: t.lf.z, w: t.lf.r * 2 }).id;
    },
    resolve(m, e) {
      const T = g.T;
      const I = e.intent;
      const ab = T.enemyAbility(e, I.key);
      const t = targetOf(m, I);
      if (!ab || !t) return;
      if (!inSight(m, e, t)) {
        T.say(m, `${e.name} has no line to ${t.name}.`, 'enemy');
        LF.emit(m, { t: 'miss', src: e.uid, tgt: t.uid, x: t.lf.x, z: t.lf.z });
        return;
      }
      if (ab.pull && t.kind === 'hero') LF.shoveUnit(m, t, e.lf.x - t.lf.x, e.lf.z - t.lf.z, ab.pull, e, { pull: true });
      Foes.hit(m, e, ab, t);
    },
  });

  /* ── every other foe, until its policy is written: a rusher with its own first damaging ability ── */
  LF.policy('*', rush(null));
})(typeof window !== 'undefined' ? window : global);
