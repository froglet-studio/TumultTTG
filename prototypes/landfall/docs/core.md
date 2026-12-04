# Landfall — the mission core, as built

What `game/lf-core.js` and `game/lf-play.js` do, how the tick runs, and how to add a verb, a foe policy or an
objective. `ARCHITECTURE.md` is the contract; this is the detail behind it, and the last section lists every
place where the core differs from what the contract first said (the contract has been amended to match).

`node checks/core.check.js` proves what is written here (149 assertions, about 15 seconds).

## The files

| File | What it is |
|---|---|
| `game/lf-core.js` | the mission: siting, the tick, the beat, bodies on the land, the doors to damage and to the land, commands |
| `game/lf-play.js` | playing a trait face, a basic action, a gear ability or a vehicle card: `LF.aim`, `LF.Play` |
| `game/lf-verbs.js` | **starter**: four verbs (`strike`, `shield`, `move`, `force`) |
| `game/lf-foes.js` | **starter**: two policies (`rush`, `shooter`), the catch-all `'*'`, and `LF.Foes.hit` |
| `game/lf-objectives.js` | **starter**: three objectives (`hold`, `kill`, `free`) |
| `checks/load.js` | loads the engine, the land and the sim files into Node, in page order |
| `checks/core.check.js` | the check of all of the above |
| `checks/all.js` | runs every `*.check.js` in turn |

In Node:

```js
const { T, TL, LF, from } = require('./checks/load.js')();   // from.sim: loaded; from.skipped: not written yet
const m = LF.newMission(run, spec, { beatS: 6 });
const events = LF.step(m, [{ t: 'move', uid: m.heroes[0].uid, x: 1, z: 0 }]);
```

## Three rules everything here keeps

1. **`m` is plain data and is all the state there is.** `JSON.parse(JSON.stringify(m))` then `LF.attach(copy)`
   carries on identically, tick for tick, event for event. The check copies missions at marked moments (a
   planted zone, a half-done Interact, a dash, a shove, land still moving) and at random ticks, and compares the
   whole of `m` at the end.
2. **What is not state is in `LF.rt(m)`**: the land's `DeepSet`, the land's world, this tick's events. It is
   rebuilt from `m.lf.site` and `m.lf.casts`.
3. **No DOM, no `Math.random`, no clock.** Chance is the engine's own streams, drawn by the engine's own code
   (the dice, the wave draws). Nothing in the core or the starters draws a number of its own.

## Constants

`LF.K` holds the contract's constants (`ARCHITECTURE.md`) and these, which the core needed:

| Name | Value | Meaning |
|---|---|---|
| `PROBE` | 0.004 | a slope is measured over the step taken, or this, whichever is longer |
| `WADE_Y`, `WADE` | 0.005, 0.6 | water deeper than 0.5 m slows a walk to 0.6 |
| `SWIM_Y`, `SWIM` | 0.015, 0.3 | deeper than 1.5 m, to 0.3 |
| `FALL` | 0.004 | a body in the air drops this far a tick; there is no fall damage |
| `HOVER_Y` | 0.008 | how high a Hovering or Weightless body floats |
| `SHOVE_TICKS` | 6 | a push or pull is carried out over this many ticks |
| `SEP` | 0.5 | the share of an overlap two bodies give back each tick |
| `USE_R` | 0.048 | an Interact reaches a prop this far from the body's edge |
| `WET` | 0.001 | feet this far under the flood are in it |
| `SCOUR_LIFT` | 0.01 | a scour disc raised this far is clean ground |
| `SIGHT_STEP` | 0.004 | a line of sight is marched in steps of this |
| `LOG_MAX` | 400 | `m.log` keeps its newest lines |

`LF.BODY[type] = { r, h }` gives the radius and height of a pilot, a decoy, a pet and each foe type. `LF.K` and
`LF.BODY` are filled in place and only where a key is missing, so another file may set a value first or keep a
reference.

Distances a verb or a policy will want: *beside* is `LF.gap(a, b) <= K.MELEE` (the gap is the distance less both
radii); *n spaces* is `n * K.SPACE`; *in range* is `K.RANGE` (`K.FOG_RANGE` when `m.lf.site.fog`); *within a
space of the pilot* (an area blow) is a gap of `K.AREA`.

## State, as built

```
m.lf = { v, tick, beatTicks, bt, planted, site, casts, landUntil, zones, nz, flags, warn, flown, proving }
u.lf = { x, z, y, yaw, vx, vz, act, r, h, airY, fall }      on every pilot, foe and decoy
v.lf = { x, z, y, yaw, speed }                              on every vehicle
```

- `landUntil`: the last tick on which the land is still moving (`-1` before any cast). While
  `tick <= landUntil` every body is set back on the ground at the end of each step. It is written by
  `LF.castLand`, so a copy re-settles its bodies on exactly the same ticks.
- `nz`: the last zone id given out. `flown`: the uid of the pilot the player flies. `proving`: the Proving Ground.
- `u.lf.fall` is 1 while a body is in the air with ground more than `STEP_UP` below it.
- `u.lf.act`, the one thing a body is doing:
  - `{ k: 'dash', t, n, dx, dz, per, free }`: a run of `n` ticks along the unit direction, `per` map units a tick;
    `free` 1 for a climb (no slope tax).
  - `{ k: 'channel', t, n, prop }`: an Interact under way on the prop with that id.
  - `{ k: 'shoved', t, n, dx, dz, per, want, moved, src, hurt, crash }`: a push, a pull or the wind.
  - `'cast'` and `'board'` are named by the contract for `lf-shaper.js` and `lf-vehicles.js`. The core does not
    step them; it refuses an Interact while a body has any act, and a Dash during a `dash` or a `shoved`.
- `h.lf.reroll`: on a pilot only, while a face's reroll waits to be spent with the `channel` command.
- **Fields** are the engine's own records in `m.fields`, each with `lf: { x, z, in }` added: its place on the
  ground (`null` for one that follows a pilot through `around`), and the uids that stood in it last tick. There
  is no `m.lf.fields`.
- `e.intent` is the engine's intent with `lf: { goalX, goalZ, stop, zone }`.
- A dusk face waits in the engine's `m.dusk` with `lf: { x, z, y, target, ally, choice }`.
- `m.pets` is emptied when the mission begins: pets are not fielded.
- `u.pos` is kept at the nearest pad's id whenever a body moves. Nothing in Landfall decides from it.

## The API

### A mission

`LF.newMission(run, spec, opts) -> m`. `opts`: `{ beatS }` the length of a beat in seconds (default `K.BEAT_S`;
never under 10 ticks), `{ flown }` the pilot the player flies (default the first), `{ archetype, tier, seed }`
passed to `T.startMission` (defaults from the spec). In order: the site is built (`LF.Site.build`); the engine's
mission is started (its first dice roll is kept); what round 1 decided on the graph is undone (foe intents, the
senses' Marks, a hidden foe's reveal); pilots are placed (`LF.Site.startPos`), the Proving Ground's vehicles
are parked (`spec.park[i]` on node `spec.parkAt[i]`, owner `null`), foes and decoys are set on their pads; the
runtime is attached; `objective.setup(m)`; then beat 1 begins.

`LF.attach(m) -> rt` rebuilds the runtime: the site's world, then every cast of `m.lf.casts` replayed at its
own tick, framed at `m.lf.tick`. `LF.rt(m)` returns it (attaching when it has to).
`rt = { set, world, ev, live, down }`: the `TL.DeepSet`; the TL world; this tick's events; whether the land is
still moving; whether the downbeat is running. **Nobody else may call `rt.set.frame` or `rt.set.cast`**: the
land's clock is the mission's ticks, and the view must draw the land as the sim left it.

`LF.step(m, cmds) -> events` advances one tick (below). `LF.exec(m, cmd)` carries out one command now;
`LF.can(m, cmd)` says whether it would be, changing nothing.

### The land

- `LF.ground(m, x, z, yHint) -> y`: the ground nearest `yHint` (the height a body stood at last: it keeps a
  walker on a tunnel's floor). With no hint, the highest ground there.
- `LF.sight(m, ax, ay, az, bx, by, bz) -> bool`: the line is marched through the land's field every
  `SIGHT_STEP`. `LF.sees(m, a, b)` is eye to eye (`LF.eye(u)`: `EYE` above the feet, or 0.8 of a short body).
  Range is the caller's business.
- `LF.castLand(m, { cast, x, z, y, r, p, dx, dy, dz, mat }) -> record | null`: the only way to change the land.
  `cast` is `'raise' | 'blast' | 'rift' | 'melt' | 'shatter' | 'twist' | 'quake' | 'shove' | 'bore'`; `x, z` in
  map units; `y` the height of its centre (default: the ground there); `r` 0.012 to 0.2; `p` 0 to 1 (default
  0.5); `dx, dy, dz` the bolt's direction (default straight down); `mat` 0 rock, 1 sand, 2 mud. It stores the
  land engine's own intent in `m.lf.casts` (`{ s, m, x, y, h, dx, dy, dz, r, p, tick }`, where TL's `y` is
  Landfall's `z` and TL's `h` is Landfall's `y`), casts it, sets `m.lf.landUntil` and emits `land`. An unknown
  cast returns `null` and notes `'cast:<name>'`.
- `LF.onHazard(m, u)`: under the flood's water (on a site that floods), or in a scour disc that has not been
  raised by `SCOUR_LIFT`. `LF.sheltered(m, u, wind)`: land stands within `WIND_SHELTER` upwind, at half the
  body's height.

### Bodies

- `LF.dist(a, b)` centres; `LF.gap(a, b)` less both radii; each takes a unit or a plain `{ x, z }`.
- `LF.units(m)` every body in play; `LF.unit(m, uid)`; `LF.near(m, x, z, r, filter)` nearest first, then by uid.
- `LF.standing(u)`: a foe alive, a pilot not downed. `LF.unmoved(u)`: Anchored, Hovering, Weightless, riding,
  or a decoy.
- `LF.moveBody(m, u, dx, dz, dist, opt) -> moved`: one step over the land. The slope ahead taxes it: full speed
  up to a rise over run of `SLOPE_FREE`, falling in a straight line to `CLIMB` (0.2) of it at `SLOPE_MAX` and
  steeper. Water slows it. The fence stops it. `opt.free`: no slope tax (a climb, a hover). `opt.shove`: a
  forced move, with no tax and no wading, which slides along ground steeper than `SLOPE_MAX` and stops against
  it rather than climbing it.
- `LF.dashBody(m, u, dx, dz, dist, opt)`: starts the `dash` act (the Dash command and a face's Move are both
  this): `DASH_LEN` takes `DASH_TICKS`. It cancels a channel and breaks the pilot's own Hidden.
- `LF.shoveUnit(m, u, dx, dz, spaces, src, opt) -> spaces begun`: the engine's `pushAway` / `pullToward`. A unit
  that is `unmoved` holds (0); a pilot with a `noPull` boon is not pulled; a Linked partner goes the same way;
  light gravity adds a space; heavy gravity deals 1 true damage for each space moved, when the shove ends; being
  moved breaks Hidden. `opt.pull` stops the unit beside `src`. The move is the `shoved` act, `SHOVE_TICKS`
  long; on the downbeat it is carried out at once, because the round end that follows reads where units stand.
- `LF.place(m, u, x, z, yaw, yHint)`: set a unit the engine has just made (`T.spawnEnemy`, a decoy) on the land.

### Damage

`LF.hurt(m, src, tgt, n, opt) -> dealt` is the only call to `T.damage`. `opt` is `T.damage`'s
(`{ kind, pierce, trueDmg, strike, label, ambush }`; `strike: true` lets the engine add Empower and a weapon).
It refuses a dead or downed target. The four things in `T.damage` that read the board are lifted off the unit
before the call and done on the land after it: the Thorns push (`LF.shoveUnit` on the striker), the Preempt
step away, a rider's hull (and `LF.wreck`), and a carried crate. Then the engine's events are turned into
Landfall's, the zones of a foe that died go dead, and `objective.down(m, h)` is called for a pilot who went
down. It does not call `T.checkEnd`: the play, the foe's resolve and the tick do.

`LF.drain(m, by)` turns `m.fx` into events and empties it; anything that calls the engine directly and wants its
events seen this tick may call it (the tick does anyway).

### Zones and Fields

- `LF.zone(m, by, kind, o) -> zone`: lock ground for a foe's blow. `'disc'` `{ x, z, r }`, `'band'`
  `{ x, z, x2, z2, w }`, `'ring'` `{ x, z, r, w }`. `LF.zoneOf(m, id)`; `LF.inZone(zone, x, z, pad)`. Zones are
  cleared at each beat start and go dead (`live: false`) once the downbeat has resolved them.
- `LF.field(m, rec, at) -> field`: lay a Field: the engine's record, with `at = { x, z }` for one on the ground or
  `null` for one `around` a pilot. A Field on the ground reaches `(radius + 0.5)` spaces; one around a pilot
  `(radius || 1) + 0.5`. `on: 'enter'` springs when a unit crosses its edge (not on whoever stands in it the
  tick it is laid); `on: 'end'` at the round end. `LF.inField(m, f, u)`; `LF.springField(m, f, u, late)`.
- `LF.reveal(m, actor, x, z, radius, dur)`: foes within `radius` spaces lose Hidden and are Located; then
  `objective.reveal(m, x, z, r, actor)`.

### Registries

`LF.verb(name, fn)`, `LF.policy(name, def)`, `LF.objective(kind, def)`, `LF.vehicleKind(id, def)`,
`LF.screen(name, def)`: each sets an entry, or with one argument reads it. They are guarded, so whichever file
loads first makes the table. The sim reads through `LF.lookup(m, what, name)`, which returns the entry or `null`
with `'what:name'` written once in `m.lf.warn` (`LF.warn(m, text)` writes any other soft error once).
`LF.objectiveOf(m)` is the mission's objective definition; `LF.policyOf(m, e)` a foe's policy, falling back to
`'*'`.

## Commands

| `t` | Fields | Refused when |
|---|---|---|
| `move` | `uid, x, z` (length 0 to 1; stays until the next `move`) | downed |
| `look` | `uid, yaw` | downed |
| `dash` | `uid, x, z` | downed, resting, riding, Anchored, already dashing or shoved, no free move and under 1 AP |
| `interact` | `uid` | downed, resting, riding, busy, no usable prop within `USE_R`, cannot pay |
| `rally` | `uid, target?` | no downed ally beside the pilot, under 2 AP |
| `pick` | `uid, el` | not one of the pilot's element dice |
| `channel` | `uid, key`: `valve`; `asAP` + `idx`; `dump` + `i`; `reroll` + `idx` | the engine's own conditions |
| `face`, `basic`, `gear`, `vcard` | see "Playing a face" | handed to `LF.Play` |
| `shape` | as the Shaper defines | `'not built'` until `LF.Shaper.cast` exists |
| `board`, `leave`, `drive` | as Vehicles defines | `'not built'` until `LF.Vehicles` has them |

A Dash costs `T.RULES.MOVE_AP` (1), or one of the pilot's free moves. An Interact is a channel of
`INTERACT_TICKS`; moving cancels it and keeps no progress; the cost (`T.RULES.INTERACT_AP`, or what
`objective.cost` says) is taken when it completes and `objective.interact` returns true. A refusal returns
`{ ok: false, why }`, emits `{ t: 'no', uid, why, cmd }` and changes nothing (the check compares the whole of
`m` before and after 22 refused commands).

## The tick

`LF.step(m, cmds)` clears `rt.ev`, returns at once if the mission is over, and then:

1. **Commands**, in the order given, each through `LF.exec`.
2. **Bodies move.**
   - Each pilot not downed and not riding: a `shoved` act takes its step; else a `dash` act takes its step; else
     a `channel` counts up (and completes), unless the wish velocity is not zero, which cancels it; else the pilot
     jogs along its wish velocity at `K.JOG / LF.HZ` a tick, the slope taxing it. An Anchored pilot does not move.
   - Each foe: a `shoved` act takes its step; else, inside the move window (`MOVE_FROM` to `PLANT_AT` of the
     beat) and not Anchored, `policy.steer(m, e)` may move its goal and the foe walks toward
     `intent.lf.goalX, goalZ`, stopping `intent.lf.stop` short. Its pace is `speed` spaces over the whole window
     on flat ground; the slope taxes it as it does a pilot.
   - `LF.Vehicles.tick(m)` if it exists; then every rider is set where its vehicle is.
   - Soft separation: two standing bodies that overlap give back `SEP` of the overlap, shared between those that
     can be moved.
   - A body that was moved apart, or that began or stopped hovering, finds its ground; a body in the air falls
     `FALL`.
3. **Proximity.** Fields with `on: 'enter'` spring on units that crossed their edge this tick; then
   `objective.tick(m)`.
4. `m.lf.tick` and `m.lf.bt` count up. If `bt` has reached `round(PLANT_AT * beatTicks)`: **plant**.
5. If `bt` has reached `beatTicks`: the **downbeat**, then, unless the mission is over, the **next beat start**.
6. `objective.check(m)`, then `T.checkEnd(m)`.
7. The engine's events are drained. While `tick <= landUntil` the land is framed at the new tick and every body
   is set back on it (ground that rose lifts it; ground that fell away leaves it in the air, to fall).
8. One `say` event for each line the engine logged this tick; `m.log` is cut to its newest `LOG_MAX` lines.

Step 7 is why a copy carries on identically: between steps the land is always the land of tick `m.lf.tick`,
which is exactly what `LF.attach` rebuilds.

### A beat

A beat is the tabletop round; `m.round` is its number. With the default 6 seconds it is 180 ticks: foes move
from tick 18, plant at tick 117, and the downbeat is tick 180.

**Beat start** (`T.beginRound` on the land). Zones are cleared. From beat 2 on: `m.round` goes up, vehicle cards
come back, the engine's waves are drawn from the engine's own `foes` stream and set down beside their burrow, and
a Spawner's brood is set down beside it, on the side of the nearest pilot. Every living foe gets its intent
(`policy.choose`, or the intent a Fixed state holds; then `LF.Foes.hybrid(m, e, intent)` if it exists). Every
pilot standing gets `T.heroTurnStart` (the track slides, round-start passives and Engines fire, the dice are
rolled), called on a view of the mission that holds no foes so that its two lines that read the board find
nothing; those two (the `keen` and `spot` instincts) are then done on the land. Events: `spawn`, `roll`, `beat`.

**Plant.** `policy.plant(m, e)` for every living foe with an intent, in `m.enemies` order; event `plant`.

**Downbeat.** Minted dice evaporate and free moves end (the engine's `finishRound`). Shoves under way land at
once. Then each living foe with an intent, in `m.enemies` order: the engine's bookkeeping (`e.lastKey`, a
hybrid's cooldown), `policy.resolve(m, e)`, the intent is cleared, `T.checkEnd`. Then the round end, in the
engine's order:

1. dusk faces land, in the order they were placed (`LF.Play.dusk`);
2. a decoy with a strike hits one foe beside it;
3. **wind**: every unit that is not held (`LF.unmoved`, a Shield, the Heart) and not sheltered goes 1 space
   downwind, those furthest downwind first;
4. **hazards**: `T.RULES.HAZARD_DMG` (3) true damage to whoever ends the beat in one (a vehicle once, however
   many ride in it; a `hazardSoft` boon softens it);
5. Fields with `on: 'end'` spring (and a revealing Field reveals);
6. Resonance in the air fades by one;
7. Wounds bite, then drop;
8. Rewind gives back what the beat took;
9. `objective.downbeat(m)` (a hold counts the beat here);
10. the clock, unless the beat was won;
11. the flood: held back a beat, or one step up (`LF.Site.floodStep`);
12. states tick on every pilot and living foe (a port of the engine's private `tick`, line for line);
13. Fields and decoys age;
14. `LF.Foes.roundEnd(m)` if it exists, else `LF.foesRoundEnd(m)` (Wardens' shields return, the Heart's shield
    gutters without Spawners, its second phase);
15. `T.checkEnd(m)`.

Wind comes before hazards on purpose, as at the table: it can blow a unit into one (the check blows a unit into
a scour disc and sees it take 3 at that downbeat). The check also plays four beats with no foes beside four of
the engine's own rounds (`T.endHeroPhase`) and finds the pilots the same: dice, track, states, Wounds, Rewind,
the air, the clock.

## Events

`LF.step` returns this tick's events (also `LF.rt(m).ev`). The sim never reads one back.

`beat { n }`, `plant`, `downbeat { n }`, `roll { uid, dice, kinds }`, `play { uid, kind, card, face, name, x, y,
z, target }`, `hit { src, tgt, n, kind, x, y, z }`, `shielded { uid, n }`, `miss { src, tgt, x, z }`, `heal { uid,
n }`, `state { uid, k, on }`, `down { uid }`, `up { uid }`, `die { uid }`, `spawn { uid, x, y, z }`, `land { cast,
x, y, z, r }`, `prop { id, state }`, `flood { y, step }`, `wind { dx, dz, moved }`, `dash { uid, dx, dz }`,
`shove { uid, x, z, dx, dz, dist, wind }`, `channel { uid, prop, on, done }`, `trap { uid, x, z }`, `say { text,
tone }`, `no { uid, why, cmd }`, `win`, `lose`, and `fx { fx }` for an engine event the core has no name for.

## Playing a face, end to end

The four plays share one pipeline in `lf-play.js`:

```
{ t: 'face',  uid, card, face: 'P' | 'E' }     a trait face (a gear card's face: card 'gear~<id>', face 'P' | 'P2')
{ t: 'basic', uid, key }                       one of the twelve T.BASIC actions
{ t: 'gear',  uid, gear, i }                   a gear ability; gear is its index in h.gear, or its id
{ t: 'vcard', uid, i }                         a card of the vehicle the pilot sits in; i is its index, or its id
```

each with its cursor: `tx, tz, ty` (a ground point), `target` (a unit's uid), `ally`, `choice`.

Take `{ t: 'basic', uid, key: 'strike', tx, tz }`, sent in `LF.step`'s list:

1. `LF.exec` finds no core command named `basic` and hands it to `LF.Play.can(m, cmd)`, then `LF.Play.exec`.
2. **What is it?** `LF.Play.action(m, cmd)` describes the play as `A = { kind, h, name, tgt, fxs, P, E, ap, elt,
   eln, def, card, cardId, fk, ... }` and runs the engine's own gate: for a trait face, in the kit
   (`h.cards`), in hand (`T.inHand`), awake (`T.faceAwake`), Mounted if the pilot rides, affordable
   (`T.canPay`); for a basic, the AP and its element; for gear, `T.canUseGear`, or its card's face if the ability
   has a cooldown; for a vehicle card, the seat, once a beat, the cost. Strike is `tgt: 'foe_melee'`,
   `fx: [{ v: 'strike', kind: 'melee', dmg }]`, 2 AP.
3. **What would it hit?** `LF.aim(m, uid, A, cmd)` resolves the flow against the cursor in land distances. For
   `foe_melee`: the foes within `K.MELEE` of touch; of those, the one named by `target`, else the one nearest the
   cursor (within a space and a half of it), else the nearest in front of the pilot, else the nearest. None in
   reach: refused, `why: 'out of reach'`. A ground flow (`node_move`, `node_r2` ...) brings a point beyond the
   reach back to the reach.
4. **Pay and commit.** `T.pay(h, ap, elt, eln)`; for a trait face `T.commit(h, card, dur, cd, name)` puts the
   card on the track (a burn face is burnt). A gear ability sets its cooldown; a vehicle card is marked used.
   Event `play`. The pilot turns to face the aim.
5. **Each effect to its verb.** A `ctx` is built and each effect of `A.fxs` goes through `runOne`: its condition
   is judged on the land (`ifAdjacent`, `ifAnchored`, `ifFlanked`, `ifHpBelow`, `ifOnHazard`, `ifE`, `ifAir`);
   if it holds (or the effect has an `elseVal`), `LF.lookup(m, 'verb', fx.v)` finds the verb and calls
   `verb(ctx, fx)`; a missing verb is skipped and noted; then `LF.Shaper.mark(ctx, fx)` if it exists. Strike's
   verb calls `LF.hurt(m, src, target, 2, { kind: 'melee', strike: true })`, which calls `T.damage`.
6. **After.** An Ethereal face leaves its element in the air (`T.leaveInAir`); free moves a verb granted become
   free Dashes this beat; a reroll waits in `h.lf.reroll`; `T.checkEnd`.

A **dusk** face pays and commits now, is queued in `m.dusk` with its aim, and its effects run at the downbeat
(`LF.Play.dusk`), after the foes. A verb that throws is caught and noted in `m.lf.warn`, so one broken verb does
not end a mission; set `LF.STRICT = true` (the check does) and it is thrown instead.

`LF.aim(m, uid, what, cursor)` can be called on its own for the HUD: `what` is a command without its cursor,
`cursor` is `{ x, z, y, target, ally }`. It answers for a play that cannot be paid for too, so the HUD can show
where it would land. It returns `{ ok, why, target, ally, x, z, y, reach, zone }`; `zone` is the ground an area
play would cover (a disc), for the view.

Flows resolved: `self`, `party`, `foe_adj_all`, `foe_zone_all`, `ally`, `ally_adj`, `ally_move`, `ally_adj_move`,
`ally_throw`, `foe_melee`, `foe_r2`, `foe_r3`, `foe_los`, `foe_any`, `foe_or_ally_adj`, `node_adj`, `node_move`,
`node_r2`, `node_r3`, `node_tele`.

## Writing a verb

A verb is one effect of a recipe, carried out on the land. The whole of `shield`, from the starter:

```js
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
```

It shows the pattern: *who* the effect reaches is settled on the land (here, allies within `allyRange` spaces);
*what* it does is left to the engine wherever the engine's own code is right for one named recipient
(`ctx.engine`).

`ctx`:

| Field | Meaning |
|---|---|
| `m`, `src` | the mission and the pilot who acts |
| `face`, `card`, `fk`, `kind` | what is played: the face, basic, ability or vehicle card; the trait card and face key; `'face' \| 'basic' \| 'gear' \| 'vcard'` |
| `P`, `E` | the card's levels (0 for basics, gear and vehicle cards) |
| `tx`, `tz`, `ty` | the ground point aimed at (the pilot's own place when the play chooses none) |
| `flow`, `point` | the target flow; whether it chooses a ground point |
| `target`, `ally` | the unit aimed at and the ally chosen: **units**, or `null` |
| `last` | the unit the previous effect of this play touched |
| `choice` | `'push' \| 'pull'` for a face that asks |
| `met` | did this effect's condition hold? (false only for an effect with `elseVal`) |
| `mag(x)`, `flag(x)` | a magnitude or a yes/no: `x(P, E)` if it is a function, else `x` |
| `val(fx, key)` | `mag(fx[key])`, or `mag(fx.elseVal)` when the condition did not hold |
| `each(list, fn)` | `fn(unit)` for every unit of the list still standing; notes it as `last`; stops if the mission ends |
| `engine(fx, o)` | hand the effect to `T.applyEffect` for one recipient: `o = { as, target, ally }` are units |
| `run(fx)` | run another effect through the registry (an `onKill`) |
| `pendingFreeMove`, `pendingReroll` | add to these to grant free Dashes or a reroll |

Rules: distances are the land's; damage through `LF.hurt`, pushes and pulls through `LF.shoveUnit`, land through
`LF.castLand`; conditions are already judged, do not test them again; a shot along a line checks `LF.sees` itself
and misses into the ground; no DOM, no `Math.random`, nothing stored outside `m`. `docs/samples/verbs-needed.md`
lists every verb the cards use, most used first.

## Writing a foe policy

A policy is how one kind of foe spends a beat. Its name is the bestiary's (`T.ENEMIES[type].policy`). The core
calls it at four moments:

```js
LF.policy('name', {
  choose(m, e) -> intent,   // beat start: what it means to do and where it means to walk
  steer(m, e),              // optional, each tick of the move window: move the goal
  plant(m, e),              // at PLANT_AT: lock the ground the blow will land on
  resolve(m, e),            // the downbeat: land the blow
});
```

The smallest real one is the heart of `rush`, from the starter (the helpers `nearest`, `intent`, `targetOf` and
`abilityKey` are a few lines each, at the top of `lf-foes.js`):

```js
choose(m, e) {
  const key = abilityKey(e, name, ['melee', 'area']);
  const t = nearest(m, e);
  if (!key || !t) return null;
  const ab = g.T.ENEMIES[e.type].abilities[key];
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
  const off = e.lf.r + BITE_R;
  I.lf.zone = LF.zone(m, e.uid, 'disc', { x: e.lf.x + d.x * off, z: e.lf.z + d.z * off, r: BITE_R }).id;
},
resolve(m, e) {
  const I = e.intent;
  const ab = g.T.enemyAbility(e, I.key);
  const zone = I.lf.zone != null ? LF.zoneOf(m, I.lf.zone) : null;
  if (!ab || !zone) return;
  const inIt = candidates(m).filter((c) => LF.inZone(zone, c.lf.x, c.lf.z, c.lf.r));
  const t = inIt.find((c) => c.uid === I.target) || inIt.sort((a, b) => LF.dist(zone, a) - LF.dist(zone, b) || a.uid - b.uid)[0];
  if (!t) return LF.emit(m, { t: 'miss', src: e.uid, tgt: I.target, x: zone.x, z: zone.z });
  LF.Foes.hit(m, e, ab, t);
},
```

(The file's own version also says a line in the log, falls back to the foe's facing when it stands on its
target, and handles an ambush from hiding.)

- The intent is the engine's shape (`{ key, target, targetName, label, dmg, kind }`) plus
  `lf: { goalX, goalZ, stop, zone }`, all plain data. The core walks the foe; a policy never moves a body itself
  in the move window.
- **The rule of the planted blow**: a melee, aimed or area blow lands on the ground locked at the plant and hits
  whoever stands there at the downbeat. Only a shot along a line tracks its target, and the land stops it
  (`shooter` tests `LF.sees` again at the resolve). The check shows both: a pilot who jogs out of a Biter's disc
  after the plant is missed, and a pilot behind a mound raised after the plant is missed by a Stinger.
- `LF.Foes.hit(m, e, ab, t, opt)` is one blow of an ability on one unit: the damage through `LF.hurt`, then its
  push, Anchor or Weaken on a pilot still standing, and its heal.
- Order between foes is `m.enemies` order; ties between targets break by uid. If a policy needs chance, draw from
  `T.stream(m.rngs, 'lf-foes')`.
- `LF.policy('*', def)` is what a foe does when its own policy is not written: the starter makes it a rusher with
  the foe's first damaging ability. The missing policy is still named once in `m.lf.warn`.

## Writing an objective

An objective is what the mission asks, on the land. Its state is the engine's own `m.objective`; add to it what
the land needs, as plain data. The whole of `kill`, from the starter:

```js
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
```

| Hook | Called | For |
|---|---|---|
| `setup(m)` | once, when the mission is sited | set the props' first `state` |
| `tick(m)` | every tick, after bodies have moved and Fields have sprung | sightings, docks, things walked onto |
| `downbeat(m)` | step 9 of the round end | what the engine counts at the round end (`hold` counts a beat) |
| `interact(m, h, prop) -> bool` | a pilot's Interact channel has completed on this prop | do the work and return true (the core then takes the cost and emits `prop`), or false |
| `check(m)` | every tick, last | set `m.won` or `m.lost`; `T.checkEnd` turns that into `m.over` |
| `hud(m) -> [lines]` | by the HUD | what to show, most important first |
| `usable(m, h, prop) -> bool` | optional; `LF.can` for `interact` | may this pilot work this prop now? (default: any prop but a burrow) |
| `cost(m, h, prop) -> { ap, elt, eln }` | optional | what the Interact costs (default `T.RULES.INTERACT_AP`) |
| `down(m, h)` | optional; `LF.hurt`, when a pilot goes down | a carried crate falls; `free` stands the pilot back up |
| `reveal(m, x, z, r, by)` | optional; `LF.reveal` | caches and veiled marks within `r` map units |

Props are the site's: `m.lf.site.props`, each `{ id: 'kind:node', kind, node, x, z, y, state }`; `state` is the
objective's to change, with a `prop` event when it does. `hold` measures a pilot within `K.HOLD_R` (plus its
radius) of the beacon at the downbeat. A mission whose objective kind is not registered runs with no objective
and `'objective:<kind>'` in `m.lf.warn`.

## Hooks into files not written yet

The core calls these only if they exist; without them it does the plain thing named.

| Hook | Called with | When | Without it |
|---|---|---|---|
| `LF.Play.can(m, cmd)`, `LF.Play.exec(m, cmd)` | the command | a `face`, `basic`, `gear` or `vcard` command | refused: `'not built'` |
| `LF.Play.dusk(m, d)` | an entry of `m.dusk` | step 1 of the round end | dusk faces do not land |
| `LF.Shaper.can(m, cmd) -> { ok, why }` | the `shape` command | `LF.can` and before the cast | allowed if `cast` exists |
| `LF.Shaper.cast(m, cmd) -> { ok, why }?` | the `shape` command | a `shape` command | refused: `'not built'` |
| `LF.Shaper.mark(ctx, fx)` | the verb's `ctx` and the effect | after each effect of a play that ran (its condition held, or it has an `elseVal`), whether or not its verb exists | nothing |
| `LF.Vehicles.can(m, cmd)` | the command | `board`, `leave`, `drive` | allowed if the action exists |
| `LF.Vehicles.board(m, cmd)`, `.leave(m, cmd)`, `.drive(m, cmd)` | the command | those commands | refused: `'not built'` |
| `LF.Vehicles.tick(m)` | the mission | each tick, after pilots and foes have moved and before riders are set on their vehicles | vehicles stand still |
| `LF.Vehicles.wreck(m, v)` | the vehicle | its hull reached 0 in `LF.hurt` | `LF.wreck`: the vehicle is removed and its riders set down where it stood |
| `LF.Foes.roundEnd(m)` | the mission | step 14 of the round end | `LF.foesRoundEnd(m)` (a port of the engine's lines) |
| `LF.Foes.hybrid(m, e, intent) -> intent?` | the foe and the intent its policy chose | beat start, for every foe | the policy's intent stands |

A handed command's `exec` may return `{ ok: false, why }` and the core emits `no` for it; `can` must change
nothing. The core keeps what it must for these files already: a rider's place follows `v.lf`, a rider's damage
goes to the hull, vehicle cards come back each beat, a hybrid's cooldown counts down a beat at a time and is set
when its card resolves (`intent.hy`).

## What is not built

The starters are starters. From the check's run of every sample (400 idle ticks each), `m.lf.warn` names:

- **verbs** (seen when the scripted player plays its kit): `weaken`, `empower`, `blink`, `execute`,
  `stripShield`, `mark`; and every other verb in `docs/samples/verbs-needed.md` but `strike`, `shield`, `move`
  and `force`. In `strike`: `stripShield`, `revealTarget` and a striking form's own push. In `move`: `trample`,
  `carryAlly`, `exact`.
- **policies**: `kiter`, `brute`, `binder`, `lurker`, `guardian`, `bulwark`, `heart`, `spawner` (each behaves as
  a rusher meanwhile).
- **objectives**: `valve`, `survey`, `find`, `salvage`, `vault` (the mission runs, and cannot be won).
- `lf-vehicles.js`, `lf-shaper.js`, `lf-bot.js` do not exist: their commands are refused with `'not built'`.

## Where the core differs from the contract

`ARCHITECTURE.md` has been amended for each of these.

**State**
1. `m.lf` gains `landUntil`, `nz`, `flown`, `proving`. `landUntil` is what makes a copy settle its bodies on the
   same ticks: it cannot be derived from the `DeepSet` without making the runtime decide something.
2. `m.lf.fields` does not exist. Fields are the engine's `m.fields` records with `lf: { x, z, in }` added, so the
   engine code that ages and reads them still works.
3. `u.lf` gains `fall`. A pilot may carry `h.lf.reroll` for a while.
4. The acts' shapes are fixed: `dash` carries `per` and `free`; `shoved` carries `per, want, moved, src, hurt,
   crash`; `channel` carries `prop`.
5. `rt` is `{ set, world, ev, live, down }`.

**The tick**
6. A seventh step: while the land moves it is framed at the new tick at the end of the step and every body is
   set back on it. Nobody else may frame the `DeepSet`.
7. Fields "on enter" spring before `objective.tick`, and `T.checkEnd` follows `objective.check`.
8. `LF.step` returns the tick's events.

**The API**
9. `LF.castLand` takes Landfall's axes and a cast's name (`{ cast, x, z, y, r, p, dx, dy, dz, mat }`), not a TL
   intent. The TL intent is what it stores.
10. `LF.shoveUnit` takes a seventh argument, `opt { pull }`, and returns the spaces begun, not the distance
    moved: the move happens over the next ticks.
11. `LF.hurt` does not call `T.checkEnd`.
12. More is exported than the contract listed (`LF.exec`, `LF.lookup`, `LF.warn`, `LF.gap`, `LF.units`,
    `LF.standing`, `LF.unmoved`, `LF.eye`, `LF.sees`, `LF.onHazard`, `LF.sheltered`, `LF.dashBody`, `LF.place`,
    `LF.zone`, `LF.zoneOf`, `LF.inZone`, `LF.field`, `LF.inField`, `LF.springField`, `LF.reveal`,
    `LF.objectiveOf`, `LF.policyOf`, `LF.foesRoundEnd`, `LF.wreck`, `LF.drain`, `LF.flanked`, `LF.V`, `LF.BODY`,
    `LF.STRICT`) and fourteen constants were added to `LF.K`.

**Commands and events**
13. A `drive` command is handed to `LF.Vehicles.drive`. `gear` and `vcard` take an index or an id. The four plays
    take `ally` and `choice`. `channel` keys are `valve`, `asAP`, `dump`, `reroll`.
14. `LF.aim` also returns `why` and `ally`; it brings a ground point back to the reach rather than refusing it;
    with no unit under the cursor it falls back to the nearest in reach, in front of the pilot first.
15. `foe_melee` can pick a Hidden foe within touch, as on the board; the ranged flows cannot unless it is Located.
16. Events added: `shielded`, `dash`, `shove`, `channel`, `trap`, `fx`. Events with more fields: `roll.kinds`,
    `play.kind/x/y/z/target`, `flood.step`, `wind.dx/dz/moved`, `miss.src/x/z`, `spawn.uid/x/y/z`, `no.cmd`.
    A `say` is emitted for every line the engine logs.

**Registries**
17. A verb's `ctx.target` (and `ally`, `last`) is a unit, not a uid, and `ctx` has more on it (see the table).
18. A policy may have `steer`; `intent.lf` gains `stop`; `LF.policy('*')` is the catch-all.
19. An objective may have `usable`, `cost`, `down`, `reveal`.

**Rules on the land** (choices the contract left open)
20. A rusher's planted bite hits one unit in its disc: the one it meant if still there, else the one nearest the
    disc's centre.
21. On a site that floods, a unit is in the hazard when its feet are under the water plane, wherever it stands
    (the check: in the pool from the first beat, not on the terrace above the water until the water reaches it).
    A scour disc stops being hazard once its ground has been raised by `SCOUR_LIFT`.
22. The site takes one more flood step than the engine's graph has spreads (`site.md`); the check compares the
    wet pads with the engine's hazard nodes beat by beat and allows exactly that one.
23. A wave is set down on its burrow whether or not something stands there (bodies part), and a Spawner's brood
    beside the Spawner; the engine's graph filtered occupied nodes.
24. Pets are not fielded (`m.pets` is emptied).
25. A pilot who is downed keeps its body where it fell; a Rally reaches it from `K.MELEE`.
