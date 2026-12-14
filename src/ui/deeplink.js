/* ============================================================================
   TUMULT — LINKS INTO THE GAME (browser only)
   A link can open the game straight on one part of it, so the Froglet Atlas can show
   each part of Windrift live inside its circle and play it in place (Shombith,
   2026-12-14: "any part of Tumult, you can go in and see it"):

     #play=mission/<type>/<tier>/<seed>   a mission, as the playtest panel's jump starts one
                                          (types: T.MISSIONS; tier 1-3; the same seed, the same board)
     #play=screen/<name>                  a screen of the game: cards, pilots, codex, help, canon
     #play=home                           the title screen

   and, after it, any of:
     &heroes=0,1     the pre-made pilots who fly it (T.PREBUILTS, by index)
     &kit=tier       the kit for the tier (default: the starting six)
     &watch=1        nobody plays: the look-ahead player flies the mission on its own, a move
                     every second, and starts the next seed when it ends. Silent, takes no input.
     &embed=1        only the game: no app frame around the board

   A visit from a link is a visit: it never saves over the player's own expedition, and a
   watched mission sends no play data. In a sentence a table could follow: the link is a
   setup card, and nothing played from it counts.
   ========================================================================== */
(function (T) {
  const U = (T.UI = T.UI || {});
  const SCREENS = ['cards', 'pilots', 'codex', 'help', 'canon'];
  const WATCH_MS = 1000;

  /** Parse the page's hash; null when it is not a link into the game. Values are checked, never passed on. */
  U.parseDeepLink = function (hash) {
    const q = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    const play = q.get('play');
    if (!play) return null;
    const parts = play.split('/').filter(Boolean);
    const link = {
      watch: q.get('watch') === '1',
      embed: q.get('embed') === '1' || q.get('watch') === '1',
    };
    if (parts[0] === 'mission') {
      const type = parts[1];
      if (!T.MISSIONS || !T.MISSIONS[type]) return null;
      const tier = Math.max(1, Math.min(3, parseInt(parts[2], 10) || 1));
      const seed = parseInt(parts[3], 10);
      const n = (T.PREBUILTS || []).length;
      const heroes = (q.get('heroes') || '0,1')
        .split(',')
        .map((x) => parseInt(x, 10))
        .filter((i) => i >= 0 && i < n);
      return Object.assign(link, {
        kind: 'mission',
        type,
        tier: type === 'boss' ? 3 : tier,
        seed: seed > 0 ? seed % 0x7fffffff : 7,
        heroes: heroes.length >= 1 ? heroes.slice(0, 5) : [0, 1],
        kit: q.get('kit') === 'tier' ? 'tier' : 'start',
      });
    }
    if (parts[0] === 'screen' && SCREENS.includes(parts[1]))
      return Object.assign(link, { kind: 'screen', screen: parts[1] });
    if (parts[0] === 'home') return Object.assign(link, { kind: 'home' });
    return null;
  };

  /** A visit: nothing it plays is saved over the player's own run, and a watched one sends no play data. */
  function visit(link) {
    T.saveRun = () => true;
    if (link.watch) {
      U.sound = false;
      if (U.TL) U.TL.track = () => {};
      if (T.Telemetry) T.Telemetry.track = () => {};
    }
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('wr-embed', link.embed);
      document.documentElement.classList.toggle('wr-watch', link.watch);
    }
  }

  function startMission(link) {
    const run = T.quickMission({
      seed: link.seed,
      heroes: link.heroes,
      type: link.type,
      tier: link.tier,
      kit: link.kit,
    });
    U.run = run;
    U.screen = 'mission';
    U.tut = null;
    U.enterMission();
  }

  /* ───────────── watching: the look-ahead player flies it ───────────── */
  let timer = null;
  let plan = [];
  function watchStep(link) {
    const run = U.run;
    const m = run && run.mission;
    if (U.screen !== 'mission' || !m) return;
    if (m.over) {
      // the next seed: the circle keeps playing
      link.seed = (link.seed % 0x7ffffff0) + 1;
      startMission(link);
      U.render();
      return;
    }
    if (m.phase !== 'hero') return; // the foes are acting
    if (!plan.length) plan = T.planHeroPhase(m);
    const a = plan.shift();
    if (a && T.applyAction(m, a).ok && !m.over) {
      U.ms.undo = [];
      U.updateMission();
      return;
    }
    plan = [];
    if (!m.over) U.exec({ op: 'ready' });
    U.updateMission();
  }
  U.watchStep = () => U.deepLink && watchStep(U.deepLink);

  /** Open the game where the link says. Returns true when it did. */
  U.openDeepLink = function (link) {
    if (!link) return false;
    U.deepLink = link;
    visit(link);
    if (link.kind === 'mission') startMission(link);
    else if (link.kind === 'screen') U.screen = link.screen;
    else U.screen = 'title';
    if (link.watch && link.kind === 'mission' && typeof setInterval !== 'undefined') {
      clearInterval(timer);
      timer = setInterval(() => watchStep(link), WATCH_MS);
    }
    return true;
  };

  // Before the first render (src/ui/core.js renders once the scripts have run).
  if (typeof location !== 'undefined' && U.openDeepLink(U.parseDeepLink(location.hash))) {
    if (typeof document !== 'undefined') {
      // a watched game takes no input: the Atlas's Play button opens the playable one
      document.addEventListener(
        'click',
        (e) => {
          if (U.deepLink && U.deepLink.watch) {
            e.stopPropagation();
            e.preventDefault();
          }
        },
        true,
      );
    }
  }
})((window.T = window.T || {}));
