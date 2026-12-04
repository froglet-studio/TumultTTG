# Landfall — code contract

How the files in `game/` fit together. `DESIGN.md` says what the game is; this says what each file may assume
about the others. If code and this file disagree, fix one of them in the same change.

## Ground rules

- Plain scripts, one global `LF` (plus the engine's `T`, the land's `TL`, the renderer's `LFR`). Each file is an
  IIFE that does `const LF = (g.LF = g.LF || {})` with `g = typeof window !== 'undefined' ? window : global`.
- **Sim files** (`lf-core, lf-site, lf-play, lf-verbs, lf-foes, lf-objectives, lf-vehicles, lf-shaper, lf-bot, lf-run`)
  never touch the DOM, never call `Math.random()` or read a clock, and load in Node in this order after
  `tumult-engine.js` and `land.js`. `LF.SIM_FILES` in `lf-core.js` lists them; `checks/load.js` loads them.
- **State is plain data.** The mission is the engine's own mission object `m` (from `T.startMission`) with one
  added key, `m.lf`, and one added key on each unit, `u.lf`. No functions, no `undefined`, no typed arrays, no
  references shared between two places. `JSON.parse(JSON.stringify(m))` then `LF.attach(m)` must continue the
  mission exactly (a check proves it).
- **Runtime that is not state** (the land's `DeepSet`, the base height grid, caches, this tick's events) lives
  in `LF.rt(m)`, rebuilt by `LF.attach(m)` from `m.lf.site` and `m.lf.casts`.
- **Randomness**: only `T.stream(m.rngs, name)` with Landfall's own stream names (`'lf-site'`, `'lf-foes'`,
  `'lf-bot'`), or the engine's own calls. The engine's dice and hybrid streams are drawn only by engine code.
- **Engine first.** If the engine has a function for it and `engine-mission-api.md` lists it under CALL AS IS or
  CALL WITH CARE, call it. Port only what is listed under RE-IMPLEMENT, and keep its numbers.
- **Registries, not switches.** Verbs, foe policies, objectives, vehicles and screens register themselves, so
  files can be written in parallel: `LF.verb(name, fn)`, `LF.policy(name, def)`, `LF.objective(kind, def)`,
  `LF.screen(name, def)`. Core calls through the registry and reports a missing entry once in `m.lf.warn`
  instead of throwing.
- Units: map units everywhere in the sim (x east, z north, y up; 1 = 100 m). Time in ticks; `LF.HZ = 30`.

## Constants (`LF.K`, in `lf-core.js`)

`SPACE 0.08`, `JOG 0.04` (map units a second), `DASH_LEN 0.10`, `DASH_TICKS 8`, `MELEE 0.036`, `RANGE 0.256`,
`FOG_RANGE 0.16`, `AREA 0.08`, `BEAT_S 6`, `MOVE_FROM 0.10`, `PLANT_AT 0.65`, `PILOT_H 0.018`, `PILOT_R 0.006`,
`STEP_UP 0.004`, `SLOPE_FREE 0.35` (rise over run walked at full speed), `SLOPE_MAX 1.4` (at or past this,
`CLIMB 0.2` of speed), `LEDGE_H 0.035`, `FLOOD_STEP 0.012`, `SCOUR_R 0.036`, `FENCE 0.12`, `INTERACT_TICKS 45`,
`SIGHT 0.08` (caches, veiled marks), `HOLD_R 0.08`, `WIND_SHELTER 0.12`, `EYE 0.014` (height of a line of sight).

## State

```
m.lf = {
  v: 1,
  tick,                 // sim ticks since the mission began
  beatTicks,            // length of a beat in ticks (BEAT_S * HZ, or the tempo setting)
  bt,                   // ticks into the current beat; m.round is the beat number (1-based), as at the table
  planted,              // true once this beat's foes have planted
  site: {               // everything needed to rebuild the land and the pads, small
    seed, cx, cz,       // land seed; map position of the board's centre
    pads: { [nodeId]: { x, z, y, r, height, kind } },   // kind: 'open'|'rough'|'water'|'gap'
    waterY, flood: { step, on },                        // water plane height now; flood steps taken
    scour: [ { x, z, r, y } ], fence: { x0, z0, x1, z1 },
    props: [ { id, kind, node, x, z, y, state } ],      // beacon, lever, vault, cache, valve, crate, dock, mark
    wind: { dx, dz } | null, fog, grav                  // from spec.place
  },
  casts: [ { s, m, x, y, h, dx, dy, dz, r, p, tick } ], // the land log, in cast order (TL intents)
  zones: [ { id, by, kind:'disc'|'band'|'ring', x, z, r, x2, z2, w, at, live } ],   // foe telegraphs this beat
  fields: [ ... ],      // placed ground zones (Fields), ported shape
  flags: { },           // tutorial/once-only notices already shown
  warn: [ ]             // missing registry entries and other soft errors, each once
}
u.lf = {                // on every hero, enemy, decoy and pet in play
  x, z, y,              // feet
  yaw,                  // facing, radians, 0 = +x
  vx, vz,               // wish velocity this tick (unit length at most), set by commands or AI
  act: null | { k, t, n, ... },   // the one thing the body is doing: 'dash', 'channel', 'cast', 'shoved', 'board'
  r, h,                 // body radius and height
  airY                  // height above ground while hovering or flying, else 0
}
v.lf = { x, z, y, yaw, speed } on every vehicle in m.vehicles
```

`u.pos` (the engine's node id) is kept at the nearest pad's id every tick, so engine code that reads it stays
sane. Nothing in Landfall decides anything from `u.pos`.

## Core API (`lf-core.js`)

```
LF.newMission(run, spec, opts)  -> m     the engine's mission, sited: land, pads, units placed, beat 1 begun
LF.attach(m)                    -> rt    rebuild runtime after a load or a copy; LF.rt(m) returns it
LF.step(m, cmds)                         advance one tick; cmds is this tick's list of commands
LF.rt(m) = { set, world, ev: [], ... }   set is the TL.DeepSet; ev is this tick's events, cleared each step
LF.ground(m, x, z, yHint)       -> y     height of the ground nearest yHint
LF.sight(m, ax, ay, az, bx, by, bz) -> bool   a clear line over the land
LF.dist(a, b), LF.near(m, x, z, r, filter) -> units, LF.unit(m, uid)
LF.emit(m, ev)                           add an event for the view, HUD and sound
LF.castLand(m, intent)                   append to m.lf.casts and to the DeepSet (the only way to change land)
LF.moveBody(m, u, dx, dz, dist, opt)     walk a body over the land with slope tax and the fence; returns moved
LF.shoveUnit(m, u, dx, dz, spaces, src)  a push or pull over the land (Anchored, riders, gravity rules inside)
LF.hurt(m, src, tgt, n, opt)             the one door to T.damage (see engine-mission-api.md)
```

A tick, in order: (1) apply commands; (2) bodies move (pilots by wish velocity, foes by their plan, vehicles);
(3) proximity rules (sightings, docks, Fields "on enter"); (4) if `bt` reached `PLANT_AT`, plant; (5) if `bt`
reached `beatTicks`: downbeat (foes resolve, then the round end in the engine's order), then, unless the
mission is over, the next beat start (spawns, intents, each pilot's track slide, Engines and dice);
(6) `objective.check`. `m.over`, `m.won`, `m.lost` are the engine's own flags.

### Commands (plain objects; `uid` is the acting pilot)

| `t` | Fields | Does |
|---|---|---|
| `move` | `uid, x, z` | sets the wish velocity (length 0..1); stays until the next `move` |
| `look` | `uid, yaw` | facing |
| `dash` | `uid, x, z` | 1 AP burst along a direction |
| `face` | `uid, card, face: 'P'|'E', tx, tz, ty, target` | play a trait face at a ground point and/or unit uid |
| `basic` | `uid, key, tx, tz, ty, target` | a `T.BASIC` action by its key |
| `gear` | `uid, gear, i, tx, tz, ty, target` | a gear ability |
| `interact` | `uid` | start the channel on the nearest usable prop |
| `rally` | `uid, target` | |
| `shape` | `uid, cast, tx, ty, tz, dx, dy, dz` | a Shaper cast by name |
| `board`, `leave` | `uid, vid` | vehicles |
| `vcard` | `uid, i, tx, tz, ty, target` | a vehicle card |
| `pick` | `uid, el` | the element die for the next roll |
| `channel` | `uid, key, ...` | the dice Channel actions (valve, dump, spend as AP...) by engine key |

Every command is validated by the sim; a refused command emits `{ t: 'no', uid, why }` and changes nothing.
`LF.can(m, cmd) -> { ok, why }` answers without doing (HUD greying and the autopilot use it).
`LF.aim(m, uid, kindOfAction, cursor) -> { ok, target, x, z, y, reach, zone }` resolves what a click would hit.

### Events (`LF.rt(m).ev`, one tick's worth)

`beat`, `plant`, `downbeat`, `roll { uid, dice }`, `play { uid, card, face, name }`, `hit { src, tgt, n, kind,
x, y, z }`, `miss`, `heal`, `state { uid, k, on }`, `down { uid }`, `up { uid }`, `die { uid }`, `spawn`,
`land { cast, x, y, z, r }`, `prop { id, state }`, `flood { y }`, `wind`, `say { text, tone }`, `no { uid, why }`,
`win`, `lose`. The view, HUD and sound read them; the sim never does.

## Playing things (`lf-play.js`)

One pipeline for a trait face, a basic action, a gear ability and a vehicle card: `LF.aim` resolves the target
flow (`self`, `foe_melee`, `foe_r2`, `foe_los`, `node_move`, `party`, ...) against the cursor; `LF.can` gates it
(in hand, awake, affordable, in reach, allowed from a seat); the engine takes the cost and commits the card;
then each effect of the recipe goes to its verb in the registry. `lf-verbs.js` holds only verbs.

## Registries

```
LF.verb('strike', (ctx, fx) => { ... })
  ctx = { m, src, face, P, E, tx, tz, ty, target, mag(fn) -> number, each(list, fn) }   // src is a hero, or a
                                                                                        // vehicle/gear card's rider
LF.policy('rush', { choose(m, e) -> intent, plant(m, e), resolve(m, e) })
  intent = the engine's intent shape plus lf: { goalX, goalZ, zone }   // stored on e.intent, plain data
LF.objective('hold', { setup(m), tick(m), downbeat(m), interact(m, h, prop) -> bool, check(m), hud(m) -> lines })
LF.vehicleKind('skiff', { canGo(m, v, x, z) -> bool, hover })
LF.screen('map', { enter(app), html(app) -> string, act(app, name, arg) })
```

## Run driver (`lf-run.js`)

`LF.Run` wraps the real run layer per `engine-run-api.md`: `LF.Run.start(opts) -> run`, `LF.Run.phase(run)`,
`LF.Run.choices(run)`, `LF.Run.choose(run, nodeId)`, `LF.Run.beginMission(run) -> m` (via `LF.newMission`),
`LF.Run.endMission(run, m)`, and thin passes for rewards, upgrades, havens, events, the garage and the summary.
It also guarantees a Crossing on the map and offers `LF.Run.skirmish(archetype, tier, squad)` and
`LF.Run.proving(squad)` for the title screen.

## Browser side

`lf-main.js` owns the frame loop: gather input -> commands -> `LF.step` zero or more times (fixed step, slowed
by Focus) -> `LF.View.frame(m, alpha)` -> `LFR` draw -> `LF.Hud.frame(m)`. `lf-view.js` owns the camera and
turns units, props, zones and events into primitives, decals and particles; it keeps its own interpolation
state and never writes to `m`. `lf-hud.js` is DOM over the canvas; `lf-screens.js` is every screen that is
not the mission; both use string templates and one delegated click handler on `data-act` / `data-arg`, as the
tabletop UI does.

## Checks (`checks/`, run by `node checks/all.js`)

Every check is `*.check.js`, exits non-zero on failure and prints one line per assertion. Nothing in this
folder is named so that the repo's `node --test` would collect it.
