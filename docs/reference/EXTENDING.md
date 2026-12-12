# Extending the game (engineering guide)

The game ships as one HTML file built from a handful of plain scripts; everything outside the UI also runs in Node with no DOM. The design rule from v1.0 holds in code: **content is data, rules are verbs.**

## Files

| file | role |
|---|---|
| `src/data/cards.js` | the 99 trait cards — two faces each, P/E formulas as functions, verb recipes |
| `src/data/world.js` | rules constants, zones, gear, bestiary, events, pre-made heroes, flavor |
| `src/engine/generators.js` | board generators, mission archetypes (titles, blurbs, generators), the Tide Map |
| `src/engine/engine.js` | dice economy, track, damage pipeline, the verbs (`T.applyEffect`), movement and force, reveal, Fields and decoys, objectives, hazards, round structure |
| `src/engine/ai.js` | enemy intent selection and execution per policy; the heuristic hero autoplayer |
| `src/engine/lookahead.js` | actions as plain data (`T.legalActions`, `T.applyAction`), the evaluation shared by every mission, and the look-ahead player — see [`PLAYERS.md`](PLAYERS.md) |
| `src/engine/run.js` | draft, UP allocation, Tide Map, rewards, haven, events, the run's random streams, save/load and save versions |
| `src/ui/core.js`, `src/ui/mission.js`, `src/ui/style.css` | screens, SVG board, panels, targeting, animations, tiny synth |
| `src/manifest.json`, `src/index.template.html` | load order and the HTML shell the build fills in |
| `tools/` | build, dev server, headless harness, simulators, card catalog and ability audit generators, UI driver |
| `test/` | `node --test` suites: data integrity, engine rules, missions, runs, build, UI smoke |

All scripts attach to one global namespace, `T` (`window.T` in the browser, `global.T` in Node). Load order is `src/manifest.json`; a new source file must be added there.

A run and its mission are plain data, and every random draw comes from a named stream kept in that data — read [`STATE_AND_SAVES.md`](STATE_AND_SAVES.md) before adding state or randomness.

**After any change:** `npm run check` (build + tests). After changing cards, enemies or missions also run `npm run docs` to regenerate `CARDS.md` and `ABILITY_AUDIT.md`, and `node tools/sim.js 20` to see what moved.

## Adding a card

```js
C('owl','owl_newcard','Card Name','S', 0,
  { n:'Phys Name', ap:1, el:0, cd:1, dur:0, tgt:'foe_melee',
    fx:[{v:'strike', kind:'melee', dmg:(P,E)=>2+P}],
    txt:(P,E)=>`Melee ${2+P}.` },
  { n:'Eth Name', ap:2, el:1, cd:3, dur:0, tgt:'node_tele',
    fx:[{v:'teleport', reach:(P,E)=>1+E, height:true}],
    txt:(P,E)=>`Blink up to ${1+E}, height included.` },
  'Flavor line.');
```

Rules of the grammar: the P face scales a physical magnitude (`base + P`); the E face unlocks a capability that scales with E (P may scale a mundane sub-part). An Ethereal face cannot be played until its card has E 1 (`T.RULES.ETHEREAL_MIN_E`, since 2.4.0), so its text never needs to make sense at E 0: write it so that it is worth its etherion at E 1 and grows from there. Magnitudes are functions so tooltips show resolved numbers. `el` is the card's etherion; a face may override with `elt`. `tgt` picks the targeting flow (`self`, `party`, `ally`, `foe_melee`, `foe_los`, `foe_any`, `foe_r2`, `foe_r3`, `foe_or_ally_adj`, `node_adj`, `node_r2`, `node_r3`, `node_move`, `node_tele`, `node_climb`, `ally_throw`). The **litmus test** still applies: if you can only describe the card by naming an enemy ability, it's a key — redesign it as a general verb. The full ability rules are in `docs/design/00-pillars.md`; `test/data.test.js` enforces the mechanical ones (physical faces cost no etherion, ethereal faces cost at least one, every face fires, text resolves at every P/E).

## The verbs (fx.v) the engine understands

`strike` (melee/los/area/zone_all/nodeArea; pierce, trueDmg, nearest, onKill, stripShield, revealTarget) · `execute` · `stripShield` · `wound` (n, area, healOwner, kind) · `move` (n, climb, ignoreFoes, trample, exact, toward, free, carryAlly) · `blink` (reach, height, dest:'adjTarget', carryAlly) · `swap` (foe: trade places with a foe within `reach`) · `throw` (reach, height; target `ally_throw`: the ally beside you) · `guide` (n: move an ally, now) · `force` (push/pull/choose, n, area, radius) · `reveal` (radius, dur, target, nearest, findObjective, hintObjective) · `mark` (n, dur, pierce, nearest/area) · `hidden` (dur, canMove, party+radius) · `shield` (val, dur, all, party, allyRange, min, next, reflect, reposition) · `anchor` (who: self/foe/ally/target, adjacent) · `weaken` (area: adj/all/lane/radius/adjParty) · `empower` (val, uses, kind (one strike kind or a list), pierce, party, target:'ally', dur, stack: a second adds to the first) · `thorns` (val, dur, next, push) · `stasis` · `hover` (dur) · `hazardImmune` (dur, party) · `morph` · `rest` · `field` (on: enter/end, around, ring, radius, trips, dur, remote; fx: strike/weaken/anchor/mark/hidden/reveal) · `heal` (party, target: ally/chosenAlly/downedAdj, ward, doubleIfLow) · `cleanse` (party; ward: and for N no foe can Weaken or Anchor you; field: clear hazards and foe Fields within N) · `mint` · `draw` · `reroll` · `haste` (n, who, clock, free, dur) · `engine` (regen/draw/ap) · `decoy` (here, strike) · `interact` (range, height) · `link` (within, dur) · `spring` (radius: every Field, hazard and Wound around you goes off now, unspent) · `rewind` (cap: at round end, regain what you lost since, up to cap) · `hold` (dur: the foe beside you is dragged along when you walk) · `fix` (dur: the foe repeats this round's intent for dur rounds) · `aim` (radius: the foe's attack this round, and the attack of every foe within radius of it, is Aimed at the space its target stands on now; an enemy ability with `aimed: true` always is) · `morph` also takes `push` (melee strikes knock back) and `crash` (a foe you push that is stopped short takes it, and so does what stopped it).

Conditions work on every verb: `ifAnchored`, `ifAdjacent`, `ifFlanked` (the squad stands on two different spaces beside it, `T.isFlanked`) and `ifHpBelow: n` look at the target (which must still be standing), `ifOnHazard` at where the actor stands, `ifE: n` at the card's E. An unmet condition skips the effect — unless the effect carries `elseVal`, in which case it runs at that magnitude instead (`strike` and `heal` read it). "Strike" in card text means the `strike` verb: only a strike spends an Empower, gains a form's bonus or counts as the first strike of the round.

A face with `burn: true` sends its card off the track until the mission ends once it resolves (a track entry with phase `burnt`, which `T.slideTrack` and Haste pass over; the track starts empty at each mission). A `wound` with `stay` holds that many round ends before it drops. A face with `dusk: true` is placed when it is played (paid, sent to the track, its target or space chosen) and lands at round end, once the foes have acted: `m.dusk` keeps who placed it, the face, its P and E and the space, and `T.roundEnd` runs its effects first thing. A `nodeArea` strike or wound takes `radius` (default 1; 0 is the chosen space alone).

Every option on a recipe must be read by the engine, and every formula evaluated. `test/recipes.test.js` fires each card face, gear ability and consumable in several situations and fails on any option the engine ignores, so a new option needs engine code, and a new branch may need a new situation in that test. Adding a verb = one `case` in `T.applyEffect` and, if it's a lasting state, a `describeState` line for tooltips and (optionally) a tick rule in `roundEnd`.

## Adding an enemy

Add a bestiary entry in `T.ENEMIES` (hp/dmg arrays by tier, speed, shield, hidden, anchored, spawnEvery) and a `policy` name; then a `case` in `T.chooseIntents` (what it declares) — execution is generic by ability `kind` (`melee`, `los`, `area`, `brace`, `hide`, `summon`, `teleStrike`, `move`) with optional `push`, `pull`, `anchor`, `weaken`, `heal`, `ambush`.

## Adding a mission archetype

Add a generator to `T.MISSIONS`: build a board with `boardFor(rng, page, cols, rows)` (the atlas page it is played on, or a grid when there is none; + `addHeight`), place things by their space names through `b.at['c,r']` (column A–E = 0–4, row 1–3 = 0–2), place `starts`, `enemies`, special nodes (`objective`, `spawn`, `hazard`), and return `{board, starts, enemies, objective, clock, spawns, hazardSpread, bonus}`. The entry itself also needs `title` (an array of names to pick from — `T.launchMission` throws without it) and `blurb`. Objective kinds the engine resolves: `hold`, `vault` (+lever/ramp), `find` (caches), `valve`, `kill`. New kinds need a branch in `doInteract`/`roundEnd`/`checkEnd`. Then add the archetype to `genTideMap`'s row tables, to the UI's `NODE_ICON/NODE_NAME`, and to `ARCHETYPES` in `tools/harness.js` so the simulators and tests cover it.

## Adding a clade's action and passive

Every clade other than human brings two things to a pilot of it (2.151), both in `src/data/instincts.js`:

- **Its passive** (the instinct, ✦): one always-on rule, an entry in `T.INSTINCTS` with a `hook` from `T.BOON_HOOKS`, its `val`, the sentence a player reads (`txt`) and the short line the log prints when it acts (`does`). `T.boonVals` reads gear, boons and instincts alike, so a new passive on an existing hook needs no engine code. The hooks added for clades in 2.151 are `forceBonus`, `healBonus`, `woundBonus`, `climb` and `hiddenStart`. A hook's site calls `instinctActs` so the passive announces itself.
- **Its action**: an extension of a basic action only that animal has, pushed into `T.BASIC` with `clade` (only a pilot of that clade may take it) and `once: true` (once a round, kept in `h.roundFlags.used`). It uses the same verb recipes as a card face, with an AP cost and optionally an element (`el`) to channel. `T.cladeAction(clade)` finds it; the mission screen lists it under the clade's own heading, after Human's basics.

Keep both small and a twist on a keyword: neither may be what a mission needs.

## Adding gear and events

Gear (ethereal technology, `docs/reference/KEYWORDS.md`): an entry in `T.GEAR` with two abilities using the same verb recipes (each free or `omni: n` banked Omni dice, never ◇; an ability with `cd` ≥ 1 is put on the gear's card in the nine automatically, `src/data/world.js`, and one with `cd: 0` must cost Omni) and one `passive` with a `hook` from `T.BOON_HOOKS` (`src/engine/engine.js` lists them and what each `val` means) and the sentence a player reads. The engine acts on the hook and the value, never on the id, so a new passive on an existing hook is one line of data and changing a `val` changes the game; only a new kind of hook needs engine code. Gear never strikes a unit directly: a gear strike goes through a Field (`test/boons.test.js`). Boons and consumables were folded into gear in 2.89; `T.BOONS` and `T.CONSUMABLES` stay, empty, so older saves load. Events: an entry in `T.EVENTS` with options whose `fx` keys the run layer already understands (`crystals`, `up`, `healAll`, `damageOne`, `nextElite`, `skipNext`, `bossBonusHp`, `audit`, `respec`, `cardPick`, `tradeCard`).

## Where to take it next

See `docs/ROADMAP.md`.
