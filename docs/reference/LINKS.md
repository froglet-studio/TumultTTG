# Links into the game

`src/ui/deeplink.js` (2026-12-14). A link can open Windrift straight on one part of it, so the Froglet Atlas can show
each part live inside its circle and play it in place.

| Link (after `#`) | Opens |
| --- | --- |
| `play=mission/<type>/<tier>/<seed>` | that mission, as the playtest panel's jump starts one (`T.quickMission`); types are `T.MISSIONS`'s keys, tier 1-3 (a boss is always 3) |
| `play=screen/<name>` | `cards`, `pilots`, `codex`, `help` or `canon` |
| `play=home` | the title screen |

Add any of `&heroes=0,1` (the pre-made pilots, `T.PREBUILTS` indices), `&kit=tier` (the kit for the tier instead of
the starting six), `&watch=1` (the look-ahead player flies the mission a move a second, silent, taking no input, and
the next seed starts when it ends) and `&embed=1` (no frame around the game).

Example: `https://www.froglet.games/tumult/play/#play=mission/vault/2/7&watch=1`.

A visit from a link never saves over the player's own expedition, and a watched mission sends no play data. Every
value is checked; anything that is not a known mission or screen opens the game as usual. Tests:
`test/deeplink.test.js`.
