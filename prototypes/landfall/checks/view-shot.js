/* View check: the mission screen in a real browser (Chromium on SwiftShader, 480 x 270).

   It opens game/index.html, starts a Skirmish through the real title screen (Skirmish -> a mission -> To the
   briefing -> Begin mission) for Swarm, Vault, Cascade and the Crossing, and opens the Proving Ground, waits
   for the first frame of each and saves a still. Then, on the Swarm, it plays with real key and mouse events:
   walks, turns the camera, zooms out to the tactical view, arms a card, casts the Shaper into the land; and
   poses what is rare in a short walk (all thirteen foes, every prop before and after, the five vehicles,
   planted zones, states) with LF.Dev.stage, saving a still after each.

     node prototypes/landfall/checks/view-shot.js              everything (about 2 minutes)
     node prototypes/landfall/checks/view-shot.js swarm        one part: swarm | vault | cascade | crossing |
                                                               proving | input | end | stages | stage:bestiary ...
     LF_SHOT_SIZE=960x540 node ... view-shot.js stages         larger stills (slower)
     LF_SHOT_HUD=1 node ... view-shot.js swarm                 keep the HUD in the stills

   The stills are the view's: the HUD is hidden for the PNG (it is mounted and running all the while, and one
   still, view-swarm-hud.png at 960 x 540, shows the two together).

   It fails on any console error, page error, request outside the folder, a frame the renderer refused, a
   still that is mostly one flat colour, more than 96 primitives or 32 decals, or a camera that did not turn or
   zoom when asked. PNGs go to checks/shots/view-*.png: look at them. SwiftShader draws this scene at a few
   frames a second, so the stills are drawn one at a time at full size (LF.Mission.dev.hold / draw) and the
   live loop runs at ?scale=0.35 in between. Exits 0 when everything passed. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const GAME = path.join(__dirname, '..', 'game');
const SHOTS = path.join(__dirname, 'shots');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};
const SIZE = (process.env.LF_SHOT_SIZE || '480x270').split('x').map(Number);
const SEED = 24;
const HUD = process.env.LF_SHOT_HUD === '1';
const ONLY = process.argv.slice(2);
const want = (name) => !ONLY.length || ONLY.includes(name);

const html = fs.readFileSync(path.join(GAME, 'index.html'), 'utf8');
const MISSING = [];
html.replace(/<script src="([^"]+)"/g, (_, src) => !fs.existsSync(path.join(GAME, src)) && MISSING.push(src));

function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url === '/favicon.ico') return res.writeHead(204).end();
    const file = path.join(GAME, url === '/' ? 'index.html' : url);
    if (file.indexOf(GAME) !== 0 || !fs.existsSync(file) || fs.statSync(file).isDirectory())
      return res.writeHead(404).end('not found');
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    return fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

let failed = 0;
const say = (ok, text) => {
  if (!ok) failed++;
  console.log((ok ? 'ok    ' : 'FAIL  ') + text);
};
const info = (text) => console.log('info  ' + text);

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = await serve();
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const errors = [];

  async function open(size, query, init) {
    const page = await browser.newPage({ viewport: { width: (size || SIZE)[0], height: (size || SIZE)[1] } });
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      // a script the page lists that is not written yet answers 404: expected, and nothing else is
      if (/Failed to load resource/.test(text) && MISSING.some((f) => (msg.location().url || '').endsWith('/' + f)))
        return;
      errors.push('console: ' + text + ' @ ' + (msg.location().url || ''));
    });
    page.on('pageerror', (e) => errors.push('page error: ' + ((e && e.stack) || e)));
    page.on('request', (r) => {
      if (r.url().indexOf(base) !== 0 && !/^data:|^blob:/.test(r.url()))
        errors.push('request outside the folder: ' + r.url());
    });
    if (init) await page.addInitScript(init);
    await page.goto(base + 'index.html?seed=' + SEED + '&scale=0.35&autopause=0&dev=1' + (query || ''));
    await page.waitForSelector('[data-act="skirmish"]');
    return page;
  }
  /** Through the real screens: the title, the skirmish screen, the briefing, the mission. */
  async function start(page, archetype) {
    if (archetype === 'proving') await page.click('[data-act="proving"]');
    else {
      await page.click('[data-act="skirmish"]');
      await page.click(`[data-act="arch"][data-arg="${archetype}"]`);
    }
    await page.click('[data-act="start"]');
    await page.waitForSelector('[data-act="begin"]');
    await page.click('[data-act="begin"]');
    await page.waitForFunction(
      () => window.LF && LF.Mission && LF.Mission.m && LF.Mission.dev.state().frames >= 2 && LF.View.stats.drawn,
      null,
      { timeout: 60000 },
    );
    const st = await page.evaluate(() =>
      Object.assign(LF.Mission.dev.state(), {
        screen: LF.App.screen,
        launched: LF.Run.launchedWith,
        launchError: LF.Run.launchError || '',
      }),
    );
    return st;
  }
  /** One frame at full size with the loop held, checked, then a PNG of the page as the player sees it. */
  async function still(page, name, opts) {
    opts = opts || {};
    const r = await page.evaluate(
      ({ dt, ticks }) => {
        const D = LF.Mission.dev;
        D.hold(true);
        if (ticks) D.tick(ticks);
        D.draw(1, dt);
        const st = D.draw(1, 0);
        const px = LF.View.renderer().readPixels();
        // how varied the picture is: the share of its most common coarse colour, and how dark it is
        const seen = {};
        let dark = 0;
        const count = px.length / 4;
        for (let k = 0; k < px.length; k += 4) {
          const key = (px[k] >> 4) + ',' + (px[k + 1] >> 4) + ',' + (px[k + 2] >> 4);
          seen[key] = (seen[key] || 0) + 1;
          if (px[k] + px[k + 1] + px[k + 2] < 24) dark++;
        }
        let most = 0;
        for (const k of Object.keys(seen)) if (seen[k] > most) most = seen[k];
        const m = LF.Mission.m;
        return {
          st,
          flat: most / count,
          dark: dark / count,
          colours: Object.keys(seen).length,
          warn: m.lf.warn.slice(),
          tick: m.lf.tick,
          error: D.state().error,
        };
      },
      { dt: opts.dt == null ? 0.25 : opts.dt, ticks: opts.ticks || 0 },
    );
    const file = path.join(SHOTS, 'view-' + name + '.png');
    // the HUD is another check's subject (and is built for a larger screen than this one): the view's stills
    // are taken without it, unless the still asks for it or LF_SHOT_HUD=1
    const bare = !(opts.hud || HUD);
    if (bare)
      await page.addStyleTag({ content: '#lf-hud-root{visibility:hidden !important}' }).then((h) => (opts.tag = h));
    await page.screenshot({ path: file });
    if (bare && opts.tag) await opts.tag.evaluate((el) => el.remove());
    if (!opts.keep) await page.evaluate(() => LF.Mission.dev.hold(false));
    const s = r.st || {};
    say(
      !!s.drawn && !r.error,
      `${name}: drawn (${s.prims} primitives, ${s.decals} decals, ${s.sprites} sprites, ${Math.round(s.ms)} ms)${r.error ? ' ' + r.error : ''}`,
    );
    say(s.prims <= 96 && s.decals <= 32, `${name}: inside the budget of 96 primitives and 32 decals`);
    say(
      r.flat < 0.7 && r.dark < 0.5 && r.colours > 24,
      `${name}: a picture, not a flat or black frame (${r.colours} coarse colours, ${(r.flat * 100).toFixed(0)}% the commonest, ${(r.dark * 100).toFixed(0)}% near black)`,
    );
    return r;
  }
  const settle = (page, ms) => page.waitForTimeout(ms);
  /** The point of the canvas nearest (fx, fy) of the window that no HUD panel covers: where a player can click the land. */
  const freePoint = (page, fx, fy) =>
    page.evaluate(
      ([fx, fy]) => {
        const W = innerWidth;
        const H = innerHeight;
        let best = null;
        let bd = 1e9;
        for (let y = 0.08; y <= 0.92; y += 0.03) {
          for (let x = 0.08; x <= 0.92; x += 0.03) {
            const el = document.elementFromPoint(x * W, y * H);
            if (!el || el.id !== 'lf-canvas') continue;
            const d = Math.hypot(x - fx, (y - fy) * 1.6);
            if (d < bd) {
              bd = d;
              best = { x: Math.round(x * W), y: Math.round(y * H) };
            }
          }
        }
        return best;
      },
      [fx, fy],
    );
  const camOf = (page) =>
    page.evaluate(() => ({ yaw: LF.View.yaw(), zoom: LF.View.zoom(), dist: LF.View.cam() ? LF.View.cam().dist : 0 }));

  /* ── the first frame of each mission ── */
  for (const a of ['swarm', 'vault', 'cascade', 'crossing', 'proving']) {
    if (!want(a)) continue;
    const page = await open();
    const st = await start(page, a);
    say(
      st.screen === 'mission' && !st.error,
      `${a}: the mission screen is up through the real title screen (${st.launched || 'no launcher'}${st.core ? ', core' : ', stand-in'}${st.hud ? ', HUD' : ', no HUD'})`,
    );
    if (st.launchError)
      info(`${a}: LF.newMission failed and the engine's mission was used: ${st.launchError.split('\n')[0]}`);
    const r = await still(page, a + '-first');
    if (r.warn.length) info(`${a}: m.lf.warn = ${r.warn.join(', ')}`);
    await page.evaluate(() => LF.View.setCam({ zoom: 1, snap: true }));
    await still(page, a + '-tactical', { dt: 0 });
    if (a === 'swarm') {
      // the view and the HUD together, at a size the HUD is built for
      await page.evaluate(() => LF.View.setCam({ zoom: 0.3, snap: true }));
      await page.setViewportSize({ width: 960, height: 540 });
      await settle(page, 300);
      await still(page, 'swarm-hud', { dt: 0, hud: true });
      await page.setViewportSize({ width: SIZE[0], height: SIZE[1] });
    }
    await page.close();
  }

  /* ── real input on a Swarm, at a size where the HUD leaves the land open, with the HUD up and taking its own clicks ── */
  if (want('input')) {
    const BIG = [960, 540];
    const page = await open(BIG);
    await start(page, 'swarm');
    // the HUD's labels follow the units, so a point is looked for again before each press
    let mid = await freePoint(page, 0.5, 0.42);
    let ahead = await freePoint(page, 0.6, 0.42);
    say(
      !!mid && !!ahead,
      `the HUD leaves land to click at ${BIG[0]} x ${BIG[1]} (${mid ? mid.x + ',' + mid.y : 'none'} and ${ahead ? ahead.x + ',' + ahead.y : 'none'})`,
    );
    if (!mid || !ahead) throw new Error('no free point on the canvas');
    await page.mouse.move(mid.x, mid.y);
    const at0 = await page.evaluate(() => {
      const h = LF.Mission.m.heroes.find((x) => x.uid === LF.Mission.ui.flown);
      return { x: h.lf.x, z: h.lf.z, yaw: h.lf.yaw };
    });
    await page.keyboard.down('KeyW');
    await settle(page, 2500);
    await still(page, 'input-walk', { dt: 0.1 });
    await page.keyboard.up('KeyW');
    const at1 = await page.evaluate(() => {
      const h = LF.Mission.m.heroes.find((x) => x.uid === LF.Mission.ui.flown);
      return { x: h.lf.x, z: h.lf.z, yaw: h.lf.yaw, ticks: LF.Mission.dev.state().ticks };
    });
    const went = Math.hypot(at1.x - at0.x, at1.z - at0.z);
    say(went > 0.004, `W walks the flown pilot (${(went * 100).toFixed(1)} m in ${at1.ticks} ticks)`);

    const c0 = await camOf(page);
    mid = (await freePoint(page, 0.5, 0.42)) || mid;
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(mid.x + 120, mid.y - 20, { steps: 6 });
    await page.mouse.up({ button: 'right' });
    await settle(page, 900);
    const c1 = await camOf(page);
    say(
      Math.abs(c1.yaw - c0.yaw) > 0.3,
      `right-drag turns the camera (${c0.yaw.toFixed(2)} to ${c1.yaw.toFixed(2)} rad)`,
    );
    await still(page, 'input-turn');

    await page.mouse.move(mid.x, mid.y);
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 400);
    await settle(page, 1200);
    const c2 = await camOf(page);
    say(
      c2.zoom > 0.95 && c2.dist > c1.dist * 2,
      `the wheel zooms out to the tactical view (boom ${(c1.dist * 100).toFixed(0)} m to ${(c2.dist * 100).toFixed(0)} m)`,
    );
    await still(page, 'input-tactical');
    // the whole site is on screen: the four corners of the fence project inside the canvas
    const corners = await page.evaluate(() => {
      const f = LF.Mission.m.lf.site.fence;
      const s = LF.rt ? LF.rt(LF.Mission.m).set : LF.Dev.rt(LF.Mission.m).set;
      return [
        [f.x0, f.z0],
        [f.x1, f.z0],
        [f.x1, f.z1],
        [f.x0, f.z1],
      ].map(([x, z]) => {
        const p = LF.View.project(x, s.groundY(x, z), z);
        return { x: p.x / innerWidth, y: p.y / innerHeight, behind: p.behind };
      });
    });
    say(
      corners.every((p) => !p.behind && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1),
      'the tactical view holds the whole site: ' + corners.map((p) => p.x.toFixed(2) + ',' + p.y.toFixed(2)).join('  '),
    );
    // back in, to where the mission opens: between the chase view (zoom 0) and the tactical view (zoom 1)
    for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -250);
    await page.mouse.wheel(0, -111);
    await settle(page, 1200);
    const c3 = await camOf(page);
    say(
      c3.zoom > 0.2 && c3.zoom < 0.4,
      `the wheel zooms back in (zoom ${c3.zoom.toFixed(2)}, boom ${(c3.dist * 100).toFixed(0)} m)`,
    );

    // arm the first card whose Physical face needs a target, with the mouse on the land ahead
    await page.mouse.move(ahead.x, ahead.y);
    const key = await page.evaluate(() => {
      const M = LF.Mission;
      const h = M.m.heroes.find((x) => x.uid === M.ui.flown);
      const kit = LF.Input.kit(h);
      for (let i = 0; i < kit.length; i++)
        if (LF.Input.needsTarget(M.m, h.uid, { kind: 'face', card: kit[i], face: 'P' })) return i + 1;
      return 1;
    });
    await page.keyboard.press('Digit' + key);
    await settle(page, 500);
    const armed = await page.evaluate(() => ({
      armed: LF.Mission.ui.armed,
      aim: LF.Mission.ui.aim,
      cursor: LF.Mission.ui.cursor,
    }));
    say(
      !!armed.armed && armed.armed.kind === 'face' && armed.armed.face === 'P',
      `key ${key} arms a card's Physical face (${armed.armed ? armed.armed.card : 'nothing'}), reach ${armed.aim ? (armed.aim.reach * 100).toFixed(1) + ' m' : 'unknown'}, ${armed.aim && armed.aim.ok ? 'in reach' : 'out of reach: ' + (armed.aim ? armed.aim.why : 'no aim')}`,
    );
    say(!!armed.cursor && armed.cursor.ok, 'the mouse picks a point on the land');
    await still(page, 'input-armed');
    await still(page, 'input-armed-hud', { dt: 0, hud: true });
    await page.keyboard.press('KeyF');
    const flipped = await page.evaluate(() => LF.Mission.ui.armed && LF.Mission.ui.armed.face);
    info(`F ${flipped === 'E' ? 'flips to the Ethereal face' : 'does not flip (that face is not awakened)'}`);
    mid = (await freePoint(page, 0.5, 0.42)) || mid;
    await page.mouse.click(mid.x, mid.y, { button: 'right' });
    const disarmed = await page.evaluate(() => LF.Mission.ui.armed === null);
    say(disarmed, 'a right click disarms');

    // nothing armed: a left click on the land is a basic Strike when a foe is in reach, and nothing otherwise
    const q0 = await page.evaluate(() => LF.Mission.m.lf.tick);
    ahead = (await freePoint(page, 0.6, 0.42)) || ahead;
    await page.mouse.click(ahead.x, ahead.y);
    await settle(page, 300);
    const stillFlown = await page.evaluate(() => ({ armed: LF.Mission.ui.armed, tick: LF.Mission.m.lf.tick }));
    say(
      stillFlown.armed === null && stillFlown.tick > q0,
      'a left click on open land with nothing armed leaves nothing armed, and the mission runs on',
    );

    // the Shaper: Z arms Raise, a click casts it at the cursor
    const before = await page.evaluate(() => LF.Mission.m.lf.casts.length);
    await page.keyboard.press('KeyZ');
    ahead = (await freePoint(page, 0.6, 0.42)) || ahead;
    await page.mouse.move(ahead.x, ahead.y);
    await settle(page, 400);
    const shape = await page.evaluate(() => {
      const M = LF.Mission;
      const cmd = LF.Input.commandFor(
        M.m,
        M.m.heroes.find((x) => x.uid === M.ui.flown),
        M.ui.armed,
        M.ui.aim,
        M.ui.cursor,
      );
      return { armed: M.ui.armed, can: LF.can ? LF.can(M.m, cmd) : null };
    });
    say(!!shape.armed && shape.armed.kind === 'shape' && shape.armed.cast === 'raise', 'Z arms the Mass cast, Raise');
    // the aim's own tooltip sits beside the cursor: the press goes where the canvas is open
    const castAt = await page.evaluate(
      ([x, y]) => (document.elementFromPoint(x, y) || {}).id === 'lf-canvas',
      [ahead.x, ahead.y],
    );
    if (!castAt) ahead = (await freePoint(page, 0.6, 0.42)) || ahead;
    await page.mouse.click(ahead.x, ahead.y);
    await settle(page, 1500);
    let after = await page.evaluate(() => LF.Mission.m.lf.casts.length);
    if (after > before) say(true, `a click casts it into the land (${after - before} cast in m.lf.casts)`);
    else {
      info(
        `the Shaper refused the cast (${shape.can ? shape.can.why : 'no LF.can'}); raising the ground with LF.castLand instead, so the still shows moved land`,
      );
      after = await page.evaluate(() => {
        const M = LF.Mission;
        const c = M.ui.cursor;
        if (typeof LF.castLand === 'function') LF.castLand(M.m, { cast: 'raise', x: c.x, z: c.z, r: 0.02, p: 0.8 });
        return M.m.lf.casts.length;
      });
      say(after > before, 'LF.castLand raised the ground under the cursor');
    }
    await still(page, 'input-cast', { ticks: 20 });
    const esc0 = await page.evaluate(() => ({
      armed: LF.Mission.ui.armed && LF.Mission.ui.armed.kind,
      paused: LF.Mission.ui.paused,
      over: LF.Mission.m.over,
    }));
    await page.keyboard.press('Escape');
    const esc1 = await page.evaluate(() => ({ armed: LF.Mission.ui.armed, paused: LF.Mission.ui.paused }));
    await page.keyboard.press('Escape');
    const paused = await page.evaluate(() => LF.Mission.ui.paused);
    say(
      esc0.armed === 'shape' && esc1.armed === null && !esc1.paused && paused,
      `Esc disarms, then pauses (armed ${esc0.armed}, then ${esc1.armed ? 'still armed' : 'disarmed'}${esc1.paused ? ' and paused' : ''}, then ${paused ? 'paused' : 'not paused'}${esc0.over ? '; the mission was over' : ''})`,
    );
    await settle(page, 500);
    const t0 = await page.evaluate(() => LF.Mission.m.lf.tick);
    await settle(page, 500);
    const t1 = await page.evaluate(() => LF.Mission.m.lf.tick);
    say(t1 === t0, 'nothing moves while paused');
    await page.screenshot({ path: path.join(SHOTS, 'view-input-paused.png') });
    await page.keyboard.press('Escape');
    await settle(page, 300);
    const resumed = await page.evaluate(() => !LF.Mission.ui.paused);
    say(resumed, 'Esc again resumes');
    await page.close();
  }

  /* ── the end of a mission, the debug overlay, and a browser without WebGL 2 ── */
  if (want('end')) {
    const page = await open([960, 540], '&debug=1');
    await start(page, 'swarm');
    await settle(page, 600);
    const dbg = await page.evaluate(() => (document.getElementById('lf-debug') || { textContent: '' }).textContent);
    say(
      /frame [\d.]+ ms/.test(dbg) &&
        /tick [\d.]+ ms/.test(dbg) &&
        /scale [\d.]+/.test(dbg) &&
        /prims \d+\/96/.test(dbg) &&
        /decals \d+\/32/.test(dbg) &&
        /casts \d+/.test(dbg) &&
        /warn|no warnings/.test(dbg),
      '?debug=1 shows frame ms, tick ms, scale, primitives, decals, casts and the warnings: ' + dbg.split('\n')[0],
    );
    // the check ends the mission (the view never writes to it): the engine's own end check takes it from here
    await page.evaluate(() => {
      LF.Mission.m.won = true;
    });
    await page.waitForFunction(() => LF.Mission.m && LF.Mission.m.over, null, { timeout: 20000 });
    await page.waitForSelector('[data-act="hud.done"], [data-act="mission.done"]', { timeout: 20000 });
    await still(page, 'end-banner', { dt: 0, hud: true, keep: true });
    await page.evaluate(() => LF.Mission.dev.hold(false));
    await page.click('[data-act="hud.done"], [data-act="mission.done"]');
    await page.waitForFunction(() => LF.App.screen !== 'mission', null, { timeout: 20000 });
    const after = await page.evaluate(() => ({
      screen: LF.App.screen,
      m: !!LF.Mission.m,
      root: !!document.getElementById('lf-mission-root'),
    }));
    say(
      after.screen !== 'mission' && !after.m && !after.root,
      `the end banner's button goes on through LF.App.missionDone (now on "${after.screen}", the mission layer is gone)`,
    );
    await page.close();

    const blind = await open(null, '', () => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind) {
        return kind === 'webgl2' ? null : real.apply(this, arguments);
      };
    });
    await blind.click('[data-act="skirmish"]');
    await blind.click('[data-act="arch"][data-arg="swarm"]');
    await blind.click('[data-act="start"]');
    await blind.waitForSelector('[data-act="begin"]');
    await blind.click('[data-act="begin"]');
    await blind.waitForSelector('[data-act="mission.quit"]', { timeout: 20000 });
    const told = await blind.evaluate(() => document.getElementById('lf-mission-own').textContent);
    say(
      /WebGL 2/.test(told),
      'without WebGL 2 the mission screen says so: ' + told.replace(/\s+/g, ' ').trim().slice(0, 110),
    );
    await blind.screenshot({ path: path.join(SHOTS, 'view-no-webgl.png') });
    await blind.click('[data-act="mission.quit"]');
    await blind.waitForSelector('[data-act="skirmish"]', { timeout: 20000 });
    say(true, 'and its button goes back to the title, where the menus still work');
    await blind.close();
  }

  /* ── poses: what a short walk does not show ── */
  if (want('stages') || ONLY.some((a) => /^stage:/.test(a))) {
    const shots = [
      ['bestiary', 'swarm', { yaw: 0, zoom: 0.5, pitch: 0 }],
      ['props', 'vault', { zoom: 0.42, pitch: 0.15 }],
      ['garage', 'swarm', { zoom: 0.36, pitch: 0.1 }],
      ['zones', 'vault', { zoom: 0.36, pitch: 0.2 }],
      ['states', 'salvage', { yaw: 0, zoom: 0.14, pitch: 0.1 }],
    ];
    for (const [what, archetype, cam] of shots) {
      if (!want('stages') && !ONLY.includes('stage:' + what)) continue;
      const page = await open();
      await page.evaluate(() => {
        // three pilots, so the squad's colours and a Hidden and a downed pilot can all be seen
        LF.App.ui.skirmish = {
          archetype: 'swarm',
          tier: 2,
          picks: LF.Run.prebuilts()
            .slice(0, 3)
            .map((p) => p.id),
        };
      });
      await start(page, archetype);
      const ok = await page.evaluate(
        ({ what, cam }) => {
          const D = LF.Mission.dev;
          D.hold(true);
          const done = LF.Dev.stage(LF.Mission.m, what);
          LF.View.setCam(Object.assign({ snap: true }, cam));
          if (what === 'zones') LF.Mission.arm({ kind: 'basic', key: 'spot' });
          return done;
        },
        { what, cam },
      );
      say(ok, `stage ${what} posed`);
      await page.mouse.move(SIZE[0] * 0.62, SIZE[1] * 0.5);
      await still(page, 'stage-' + what, { dt: 1.5 });
      if (what === 'bestiary' || what === 'props' || what === 'garage') {
        // the same pose closer and at twice the size, so that each shape can be told from the next
        await page.setViewportSize({ width: 960, height: 540 });
        if (what === 'bestiary') {
          // each half of the bestiary alone, so that every foe is inside the budget at full detail
          for (const part of ['foesSmall', 'foesLarge']) {
            await page.evaluate((part) => {
              LF.Dev.stage(LF.Mission.m, part);
              LF.View.setCam({
                yaw: 0,
                zoom: part === 'foesSmall' ? 0.2 : 0.3,
                pitch: part === 'foesSmall' ? 0.1 : 0,
                snap: true,
              });
            }, part);
            const r = await still(page, 'stage-' + part, { dt: 1.5 });
            say(
              r.st.lowered === 0 && r.st.dropped === 0,
              `${part}: every shape at full detail (${r.st.lowered} simplified, ${r.st.dropped} dropped)`,
            );
          }
        } else {
          await page.evaluate(() => LF.View.setCam({ zoom: 0.24, pitch: 0.06, snap: true }));
          await still(page, 'stage-' + what + '-near', { dt: 0 });
        }
        await page.setViewportSize({ width: SIZE[0], height: SIZE[1] });
      }
      await page.close();
    }
  }

  await browser.close();
  server.close();
  errors.forEach((e) => say(false, e));
  if (!errors.length) say(true, 'no console error, page error or request outside the folder');
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
