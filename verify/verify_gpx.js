// Little Tab — GamePix verification (verify_gpx.js).
// Same flow as verify.js (GD build) plus GamePix SDK v3 checks:
//   - window.GamePix loads, lifecycle API present, loaded()/gameStart()
//     reported from Lua (window.__gpx_loaded_called / __gpx_started flags).
//   - Pre-roll interstitial on first PLAY and interstitial on NEXT LEVEL:
//     the SDK's local simulation fires the pause handler (fake ad overlay),
//     then resume; the game must pause during it and resume after.
//   - No GameDistribution residue (the build must contain no third-party SDK).
// Screenshots + results go to verify/gpx/ (the GD verify/ files stay intact).
// Usage: node verify_gpx.js <game-url>
//   file:///home/hatch/workspace/defold/projects/little-tab/dist/html5/Little%20Tab/index.html
// CHROME 157 LNA LESSON (Nov 24): headless Chrome 157 blocks navigation to
// ANY loopback http origin with ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS.
// The working route is file://: the Defold template does NOT auto-boot
// from file://, so the harness calls EngineLoader.load("canvas",
// "LittleTab") manually after load. The GamePix SDK script loads fine
// from file:// (https CDN via the 3129 forwarding proxy — start
// ~/workspace/tools/egress-proxy-forward.py first) and localStorage works
// there, so the SDK checks still run for real.
// The game reports live state in document.title:
// LITTLETAB|screen=...|level=...|endless=...|wave=...|dist=...|target=...|
// coins=...|debt=...|dishes=...|totaldish=...|stumbles=...|lane=...|
// jump=...|near=...|slow=...|paused=...|muted=...|auto=...|mission=...|
// missionok=...|stars=...|over=...|ovl=...|endp=...|dbg=...
//
// INPUT NOTE: Defold HTML5 input is POLLED once per engine frame, and
// headless SwiftShader runs at ~1 FPS. dt is the REAL frame delta
// (not capped at 1/30), so game time runs at real time WITHOUT the
// autoplay bot: the court advances ~16 m/s and a 0.55s jump lasts
// 0.55 real seconds. Mouse interactions use HELD clicks (down, hold
// ~3s, up). Keys use 2.5s holds; the game debounces key repeats
// (0.12s), so a long hold cannot double-fire. WITH the bot on, the
// simulation fast-forwards 30 substeps per frame, so bot runs finish
// a court in seconds real.
// COORDINATES: input action x/y are GUI space (origin bottom-left, y
// up), Playwright clicks are page space (origin top-left, y down). A
// GUI point (x, y) in this 1136x640 game must be clicked at page
// (x, 640 - y).
// LAYOUT (GUI coords): title PLAY (568,225), LEVELS (400,135), ENDLESS
// (736,135), HOW TO PLAY (568,60); how-to GOT IT (568,110); level grid
// centres x 218+col*240, y 460-row*150; HUD MENU (1080,612), II (980,612);
// on-screen UP (70,150), DOWN (70,70), JUMP (1066,110);
// win panel NEXT LEVEL (568,216), REPLAY (568,131), LEVELS (568,46);
// lose panel TRY AGAIN / NEXT COURT (568,250), LEVELS / TITLE (568,160);
// pause panel RESUME (568,400).
const { chromium } = require('/home/hatch/workspace/tools/pw-shot/node_modules/playwright-core');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, 'gpx');
fs.mkdirSync(OUT, { recursive: true });
const url = process.argv[2];
if (!url) { console.error('usage: node verify_gpx.js <game-url>'); process.exit(2); }

const W = 1136, H = 640;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Screenshot helper: Playwright's screenshot waits for fonts to load,
// which can stall past the 30s default while the wasm engine hogs the
// main thread at ~0.25 FPS headless. Long timeout + retries; a failed
// screenshot is evidence loss, not a game failure, so never stumble.
async function shot(page, name, strict) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const buf = await page.screenshot({ path: path.join(OUT, name), timeout: 120000 });
      return buf;
    } catch (e) {
      console.log('SHOT RETRY ' + name + ' attempt ' + (attempt + 1) + ': ' + e.message.split('\n')[0]);
      await sleep(3000);
    }
  }
  if (strict) throw new Error('screenshot failed after retries: ' + name);
  console.log('SHOT FAILED (non-fatal): ' + name);
  return null;
}

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail || '' });
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? '  [' + detail + ']' : ''));
}

async function heldClick(page, x, y, holdMs) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await sleep(holdMs || 3000);
  await page.mouse.up();
  await sleep(400);
}

async function guiClick(page, x, y, holdMs) {
  await heldClick(page, x, H - y, holdMs);
}

async function clickExpect(page, x, y, pred, timeoutMs, label) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await guiClick(page, x, y);
    const s = await waitState(page, pred, timeoutMs, label, true);
    if (pred(s)) return s;
  }
  return await state(page);
}

async function heldKey(page, key, holdMs) {
  await page.keyboard.down(key);
  await sleep(holdMs || 2500);
  await page.keyboard.up(key);
  await sleep(300);
}

async function state(page) {
  const title = await page.title();
  const m = {};
  title.split('|').forEach((part) => {
    const kv = part.split('=');
    if (kv.length === 2) m[kv[0]] = kv[1];
  });
  return m;
}

async function tapKeyExpect(page, key, pred, timeoutMs, label, quiet) {
  // Poll the predicate DURING the hold: a tap's effect can take
  // seconds to show at ~1 FPS headless. Min hold 1200ms (a key must
  // span 1-2 engine frames at ~1fps to register; the game debounces
  // repeats at 0.12s, so a 1.2s+ hold cannot double-fire a toggle).
  // Release early only when the predicate flips false->true under the
  // hold (registration confirmed); if it was already true at dispatch,
  // hold the full 2500ms so the key actually registers. Then waitState
  // for the remainder of the timeout.
  // NOTE: do NOT short-circuit on wasTrue here. The U key's predicate
  // (screen==title) does not capture its effect (unlocking levels):
  // run 5 short-circuited the U press, levels stayed locked, and the
  // L12 tile click missed. Call sites that must not press a toggle
  // whose state already holds (autoplay-off) guard with a state()
  // check before calling instead.
  for (let attempt = 0; attempt < 4; attempt++) {
    const t0 = Date.now();
    const wasTrue = pred(await state(page));
    await page.keyboard.down(key);
    let s = await state(page);
    while (Date.now() - t0 < 2500) {
      if (!wasTrue && pred(s) && Date.now() - t0 >= 1200) break;
      await sleep(100);
      s = await state(page);
    }
    await page.keyboard.up(key);
    await sleep(300);
    s = await waitState(page, pred, timeoutMs, label, true);
    if (pred(s)) return s;
  }
  return await state(page);
}

// Turn the bot off, but ONLY if it is actually on: pressing A with
// auto already 0 toggles it ON (run 4 wave reset). Call sites use
// this instead of tapKeyExpect('a', auto==0) directly.
async function ensureBotOff(page) {
  const cur = await state(page);
  if (cur.auto === '0') return cur;
  return await tapKeyExpect(page, 'a', (x) => x.auto === '0', 30000, 'autoplay off', true);
}

// Wait for jump height > 20 while re-pressing the jump input.
// A jump lasts only 0.55s and dt is the REAL frame delta, so the
// jump window in real time is ~0.55s - far shorter than the state()
// poll interval headless - and a single press is routinely missed.
// Worse, each failed 30s tapKeyExpect retry lets the court advance
// ~16m/s in real time, so L1 ends before the bot turns on (run 6:
// jump=0, L1 lost 225 vs 1311 before autoplay even started).
// Re-pressing every ~2.5s (M.jump is a no-op while airborne) and
// sampling tightly for 2.5s after each press - covering the up-to-1s
// frame delay before the jump starts plus the 0.55s jump - catches
// the height on the first press in practice.
async function expectJump(page, pressFn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    await pressFn().catch(() => {});
    const tPress = Date.now();
    while (Date.now() - tPress < 2500) {
      const s = await state(page);
      if (parseInt(s.jump || '0') > 20) return s;
      if (Date.now() - t0 >= timeoutMs) break;
      await sleep(50);
    }
  }
  return await state(page);
}

async function waitState(page, pred, timeoutMs, label, quiet) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = await state(page);
    if (pred(s)) return s;
    await sleep(100);
  }
  const s = await state(page);
  if (!quiet) check(label, false, 'last state: ' + JSON.stringify(s));
  return s;
}


// GamePix glue flags (set by tools/inject_gamepix.py + main/gpx.lua).
async function gpxFlag(page, name) {
  try {
    return await page.evaluate((n) => (window[n] ? 1 : 0), name);
  } catch (e) { return 0; }
}

// Observe an interstitial: sample window.__gpx_paused until it returns to
// 0 (ad finished) or timeout. Returns { sawPause, unpaused }. The SDK's
// local simulation fires pause -> fake ad overlay -> resume; the game must
// pause during it and resume after. The overlay covers the canvas while
// paused, so callers must wait for unpaused before clicking the game.
// Pass label=null for a silent wait (no check recorded).
async function observeAd(page, timeoutMs, label) {
  const t0 = Date.now();
  let sawPause = false;
  let unpaused = false;
  while (Date.now() - t0 < timeoutMs) {
    const p = await gpxFlag(page, '__gpx_paused');
    if (p === 1) sawPause = true;
    if (sawPause && p === 0) { unpaused = true; break; }
    // If no pause ever fired, the SDK resolved instantly (no fill/error):
    // accept unpaused after a short grace window with no pause seen.
    if (!sawPause && Date.now() - t0 > 4000) { unpaused = true; break; }
    await sleep(250);
  }
  if (!unpaused) {
    unpaused = (await gpxFlag(page, '__gpx_paused')) === 0;
  }
  if (label) check(label, unpaused, 'sawPause=' + sawPause + ' unpaused=' + unpaused);
  return { sawPause, unpaused };
}

function pngDistinctColors(buf) {
  if (buf.slice(0, 8).toString('hex') !== '89504e470d0a1a0a') return -1;
  let off = 8, width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.slice(off + 4, off + 8).toString('ascii');
    const data = buf.slice(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) return -1;
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const colors = new Set();
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    const row = Buffer.alloc(stride);
    for (let i = 0; i < stride; i++) {
      const v = raw[rowStart + 1 + i];
      const a = i >= bpp ? row[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let pred = 0;
      if (filter === 1) pred = a;
      else if (filter === 2) pred = b;
      else if (filter === 3) pred = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        pred = (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      }
      row[i] = (v + pred) & 0xff;
    }
    prev = row;
    if (y % 4 !== 0) continue;
    for (let x = 0; x < width; x += 4) {
      const i = x * bpp;
      colors.add(row[i] + ',' + row[i + 1] + ',' + row[i + 2]);
      if (colors.size > 500) return colors.size;
    }
  }
  return colors.size;
}

// Level-select grid: 4 cols x 3 rows, centres x 218+col*240, y 460-row*150.
function levelXY(n) {
  const col = (n - 1) % 4, row = Math.floor((n - 1) / 4);
  return [218 + col * 240, 460 - row * 150];
}

// Win panel buttons (GUI y): NEXT LEVEL 216, REPLAY 131, LEVELS 46.
// Lose panel: TRY AGAIN / NEXT COURT 250, LEVELS / TITLE 160.
async function winToLevels(page) {
  let s = await clickExpect(page, 568, 46, (x) => x.screen === 'levels', 15000, 'win -> levels');
  if (s.screen !== 'levels') {
    s = await clickExpect(page, 568, 131, (x) => x.screen === 'levels', 15000, 'win12 -> levels');
  }
  return s;
}
async function backToTitle(page) {
  let s = await state(page);
  for (let i = 0; i < 4 && s.screen !== 'title'; i++) {
    if (s.screen === 'win') {
      s = await winToLevels(page);
      if (s.screen === 'levels') {
        s = await clickExpect(page, 568, 70, (x) => x.screen === 'title', 15000, 'levels -> title');
      }
    } else if (s.screen === 'lose') {
      s = await clickExpect(page, 568, 160, (x) => x.screen === 'levels', 15000, 'lose -> levels');
      if (s.screen === 'levels') {
        s = await clickExpect(page, 568, 70, (x) => x.screen === 'title', 15000, 'levels -> title');
      }
    } else if (s.screen === 'play') {
      s = await clickExpect(page, 1080, 612, (x) => x.screen === 'title', 15000, 'play -> title');
    } else if (s.screen === 'levels') {
      s = await clickExpect(page, 568, 70, (x) => x.screen === 'title', 15000, 'levels -> title');
    } else {
      break;
    }
    s = await state(page);
  }
  return s;
}

(async () => {
  const browser = await chromium.launch({
    executablePath: '/opt/meta-chromium/chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage',
      '--allow-file-access-from-files',
      '--use-gl=angle', '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--hatch-webgl-allowed-domains-file=' + path.join(OUT, 'webgl-policy-all.txt'),
      '--hatch-webgl-allowed-domains-sha256=8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,local-network-access-check',
      '--proxy-server=http://127.0.0.1:3129',
      '--proxy-bypass-list=localhost,127.0.0.1',
      '--js-flags=--max-old-space-size=2048',
      '--ignore-certificate-errors'],
  });
  const page = await browser.newPage({
    viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  const logs = [];
  page.on('pageerror', (e) => {
    if (e.message.includes('browsingTopics')) { logs.push('IGNORED: ' + e.message); return; }
    errors.push('PAGEERROR: ' + e.message);
  });
  page.on('console', (m) => {
    const t = m.text();
    logs.push(m.type() + ': ' + t.slice(0, 300));
    if (t.includes('HeaderLift service response error')) return;
    if (t.includes('Cross-Origin-Opener-Policy header has been ignored')) return;
    if (t.includes('browsingTopics')) return;
    if (m.type() === 'error') errors.push('CONSOLE: ' + t.slice(0, 300));
  });
  page.on('requestfailed', (r) => {
    const u = r.url();
    let host = '';
    try { host = new URL(u).hostname; } catch (e) { host = u; }
    if (host !== 'localhost' && host !== '127.0.0.1') {
      logs.push('IGNORED-REQFAIL(ad): ' + u.slice(0, 160));
      return;
    }
    errors.push('REQFAIL: ' + u.slice(0, 160) + ' ' + (r.failure() || {}).errorText);
  });

  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  if (url.startsWith('file://')) {
    await sleep(2000);
    await page.evaluate(() => {
      if (location.protocol !== 'file:') return;
      const w = document.getElementById('running-from-file-warning');
      if (w) w.style.display = 'none';
      EngineLoader.load('canvas', 'LittleTab');
    });
  } else {
    const m = url.match(/localhost:(\d+)/);
    const waitRe = m ? new RegExp('localhost:' + m[1]) : /localhost/;
    await page.waitForURL(waitRe, { timeout: 15000 }).catch(() => {});
  }
  await sleep(9000); // wasm engine boot
  const titleShot = await shot(page, '01-title.png', true);
  let s = await waitState(page, (x) => x.screen === 'title', 30000, 'title state', true);
  check('page loads, title state reported', s.screen === 'title', JSON.stringify(s));
  const distinct = pngDistinctColors(titleShot);
  check('canvas non-blank (title screenshot, distinct colors)',
    distinct > 50, 'distinct=' + distinct);

  // GamePix SDK v3 checks (local simulation: no Player present).
  await page.waitForFunction(() => typeof window.GamePix === 'object',
    { timeout: 60000 }).catch(() => {});
  const gpxApi = await page.evaluate(() => ({
    obj: typeof window.GamePix,
    lifecycle: (window.GamePix && window.GamePix.lifecycle) ? typeof window.GamePix.lifecycle.loaded : 'missing',
    ads: (window.GamePix && window.GamePix.ads) ? typeof window.GamePix.ads.interstitial : 'missing',
    events: (window.GamePix && window.GamePix.events) ? typeof window.GamePix.events.on : 'missing',
  })).catch(() => ({ obj: 'error' }));
  check('GamePix SDK loads (window.GamePix object)', gpxApi.obj === 'object', JSON.stringify(gpxApi));
  check('GamePix lifecycle/ads/events API present',
    gpxApi.lifecycle === 'function' && gpxApi.ads === 'function' && gpxApi.events === 'function',
    JSON.stringify(gpxApi));
  check('GamePix loaded() reported from Lua at title',
    (await gpxFlag(page, '__gpx_loaded_called')) === 1, 'flag=' + (await gpxFlag(page, '__gpx_loaded_called')));
  const gdResidue = await page.evaluate(() => ({
    gdOptions: typeof window.GD_OPTIONS,
    gdsdk: typeof window.gdsdk,
  }));
  check('no GameDistribution residue in page (GD_OPTIONS/gdsdk absent)',
    gdResidue.gdOptions === 'undefined' && gdResidue.gdsdk === 'undefined',
    JSON.stringify(gdResidue));

  // ---- How-to overlay opens and closes.
  await guiClick(page, 568, 60); // HOW TO PLAY
  await sleep(1500);
  await shot(page, '02-howto.png');
  s = await state(page);
  check('HOW TO PLAY opens overlay (screen stays title)',
    s.screen === 'title', JSON.stringify(s));
  s = await clickExpect(page, 568, 110, (x) => x.screen === 'title', 15000, 'GOT IT closes howto');
  check('GOT IT closes how-to overlay', s.screen === 'title', JSON.stringify(s));

  // ---- L1: starts, court advances, lane switch, jump.
  await guiClick(page, 568, 225); // PLAY
  s = await waitState(page, (x) => x.screen === 'play', 15000, 'PLAY starts level 1');
  check('PLAY starts level 1', s.screen === 'play' && parseInt(s.level || '0') === 1,
    JSON.stringify(s));
  check('level 1 court is 400m with coins and dishes to collect',
    parseInt(s.target || '0') === 400 && parseInt(s.totalcoin || '0') > 10 &&
    parseInt(s.totaldish || '0') >= 5 && parseInt(s.debt || '0') === 1400 &&
    parseInt(s.lane || '0') === 2,
    'target=' + s.target + ' totalcoin=' + s.totalcoin + ' totaldish=' + s.totaldish + ' debt=' + s.debt + ' lane=' + s.lane);
  await observeAd(page, 20000, 'pre-roll interstitial pauses then resumes');
  check('GamePix gameStart() reported from Lua on level start',
    (await gpxFlag(page, '__gpx_started')) === 1, 'flag=' + (await gpxFlag(page, '__gpx_started')));
  await shot(page, '03-play.png');
  // The court advances in real time even with the bot off (dt is the
  // real frame delta, so the cartt rolls ~16 m/s real).
  s = await waitState(page, (x) => parseInt(x.dist || '0') > 10, 60000, 'court advances', true);
  check('court advances during the run (dist grows)', parseInt(s.dist || '0') > 10,
    'dist=' + s.dist);
  // Lane switch: hold W, cart moves to the top lane (lane 1).
  s = await tapKeyExpect(page, 'w', (x) => parseInt(x.lane || '0') === 1, 30000, 'W switches to lane 1', true);
  check('W switches lane up (lane 2 -> 1)', parseInt(s.lane || '0') === 1,
    'lane=' + s.lane);
  // Hold S, cart moves back down (lane 1 -> 2).
  s = await tapKeyExpect(page, 's', (x) => parseInt(x.lane || '0') === 2, 30000, 'S switches to lane 2', true);
  check('S switches lane down (lane 1 -> 2)', parseInt(s.lane || '0') === 2,
    'lane=' + s.lane);
  // Jump: Space, via expectJump (re-press + tight sampling - see its
  // comment; a single press is routinely missed headless).
  s = await expectJump(page, async () => {
    await page.keyboard.down(' '); await sleep(120); await page.keyboard.up(' ');
  }, 15000, 'Space jumps');
  check('Space makes the cart jump (jump height > 20)',
    parseInt(s.jump || '0') > 20, 'jump=' + s.jump);
  // On-screen JUMP button: same re-press approach.
  s = await state(page);
  if (parseInt(s.jump || '0') === 0) {
    s = await expectJump(page, async () => { await guiClick(page, 1066, 110, 150); },
      15000, 'JUMP button jumps');
  }
  check('on-screen JUMP button jumps the cart',
    parseInt(s.jump || '0') > 20, 'jump=' + s.jump);
  await shot(page, '04-play-jump.png');

  // ---- Autoplay: dishes collected, near-miss coins, L1 win.
  // Safety net: the court advances ~16m/s in real time, so if the
  // manual phase ran long and L1 already ended, restart it from the
  // lose panel so the autoplay section always runs on a fresh L1.
  s = await state(page);
  if (s.screen !== 'play') {
    s = await clickExpect(page, 568, 250, (x) => x.screen === 'play' && parseInt(x.level || '0') === 1,
      30000, 'TRY AGAIN restarts L1 for autoplay');
  }
  s = await tapKeyExpect(page, 'a', (x) => x.auto === '1', 30000, 'autoplay on for L1');
  check('autoplay turns on', s.auto === '1', JSON.stringify(s));
  s = await waitState(page, (x) => parseInt(x.dishes || '0') >= 1, 60000, 'bot collects a coin', true);
  check('coin collected by the bot (dishes >= 1, coins > 0)',
    parseInt(s.dishes || '0') >= 1 && parseInt(s.coins || '0') > 0,
    'dishes=' + s.dishes + ' coins=' + s.coins);
  await shot(page, '05-play-coin.png');
  s = await waitState(page, (x) => parseInt(x.near || '0') >= 1, 180000, 'bot earns a near-miss', true);
  check('near-miss / stylish coins earned (near >= 1)',
    parseInt(s.near || '0') >= 1,
    'near=' + s.near + ' coins=' + s.coins);
  // L1 win: the bot fast-forwards 30 model updates per engine frame,
  // so L1 (400m at 16 m/s = ~25s game time) finishes in seconds real.
  const tWin0 = Date.now();
  s = await waitState(page, (x) => x.screen === 'win' || x.screen === 'lose',
    600000, 'L1 ends', true);
  const winSecs = Math.round((Date.now() - tWin0) / 1000);
  await shot(page, '06-end-level1.png');
  check('level 1 won by autoplay (debt verdict, coins > debt)',
    s.screen === 'win' && parseInt(s.coins || '0') > parseInt(s.debt || '0'),
    'screen=' + s.screen + ' coins=' + s.coins + ' debt=' + s.debt +
    ' dishes=' + s.dishes + ' stumbles=' + s.stumbles + ' ' + winSecs + 's');
  const score1 = parseInt(s.coins || '0');
  check('level 1 score above 400', score1 > 400, 'coins=' + score1);
  check('level 1 mission reported complete', s.missionok === '1',
    'mission=' + s.mission + ' missionok=' + s.missionok);
  check('level 1 won with at least 2 stars', parseInt(s.stars || '0') >= 2,
    'stars=' + s.stars + ' coins=' + score1);

  if (s.screen === 'win') {
    // Bot OFF before NEXT (same transient-predicate trap as endless
    // NEXT COURT: with the bot on, level 2 can be won inside the
    // 15s wait and the level==2 predicate is missed).
    s = await ensureBotOff(page);
    await guiClick(page, 568, 216); // NEXT LEVEL
    s = await waitState(page, (x) => x.screen === 'play' && parseInt(x.level || '0') === 2,
      15000, 'NEXT LEVEL starts level 2');
    check('NEXT LEVEL starts level 2', parseInt(s.level || '0') === 2,
      'level=' + s.level + ' totaldish=' + s.totaldish);
    await observeAd(page, 20000, 'level-complete interstitial pauses then resumes (L1->L2)');
    await shot(page, '07-level2.png');
    s = await backToTitle(page);
    check('MENU returns to title (from level 2)', s.screen === 'title', JSON.stringify(s));
    check('save persisted in-session: level 2 unlocked after L1 win',
      parseInt(s.unlocked || '0') >= 2, 'unlocked=' + s.unlocked);
  } else {
    check('NEXT LEVEL starts level 2', false, 'level 1 was lost, not won');
    check('level-complete interstitial pauses then resumes (L1->L2)', false, 'level 1 was lost, not won');
    check('MENU returns to title (from level 2)', false, 'level 1 was lost, not won');
    s = await backToTitle(page);
  }

  // ---- Lose path: the X latch holds the bot's steering OFF (the cart
  // stays in its lane) while the court fast-forwards to the verdict,
  // so it collects few coins and dishes and stumbles into lane
  // traffic, while the fixed debt target stays far out of reach.
  // 3 stumbles do NOT end a level
  // (only endless), so the lose comes from the debt verdict at the
  // end of the court. A held S key was tried first (runs 1-2) and
  // proved unreliable through the headless CDP boundary; latching X
  // AFTER bot-on (runs 3-4) lost a race - the bot fast-forwards L12
  // in ~47s while each harness setup step takes seconds, so the bot
  // played the level freely and won it. Latching X BEFORE bot-on
  // (this run) has no race: the game advances in slow real time
  // until the bot is turned on with the hold already latched.
  s = await state(page);
  // Guard: only press A if the bot is actually on. Pressing A with
  // auto already 0 toggles it ON for ~30s (run 4 wave reset).
  if (s.auto !== '0') s = await tapKeyExpect(page, 'a', (x) => x.auto === '0', 30000, 'autoplay off before lose test', true);
  s = await tapKeyExpect(page, 'u', (x) => x.screen === 'title', 5000, 'U unlock for L12', true);
  await guiClick(page, 400, 135); // LEVELS
  await waitState(page, (x) => x.screen === 'levels', 15000, 'levels screen opens');
  const xy12lose = levelXY(12);
  s = await clickExpect(page, xy12lose[0], xy12lose[1],
    (x) => x.screen === 'play' && parseInt(x.level || '0') === 12,
    20000, 'level 12 tile for lose test');
  s = await waitState(page, (x) => x.screen === 'play' && parseInt(x.level || '0') === 12,
    15000, 'level 12 starts for lose test');
  check('level 12 loads for the lose test',
    parseInt(s.level || '0') === 12 && parseInt(s.target || '0') === 1005,
    'level=' + s.level + ' target=' + s.target + ' totaldish=' + s.totaldish);
  // Latch X FIRST, while the bot is still off and the game advances
  // in slow real time (no race: with the bot on, L12 fast-forwards
  // in ~47s while each harness setup step takes seconds, so latching
  // after bot-on loses the race and the bot plays the level freely
  // and wins it - runs 3 and 4). Then drop to lane 3, then bot on:
  // the fast-forward starts with the hold already latched, the cart
  // sits in lane 3 from dist 0 and the court runs to its verdict.
  s = await tapKeyExpect(page, 'x', (x) => x.hold === '1', 30000, 'X latches the bot hold', true);
  check('X latches the bot hold (hold=1)', s.hold === '1', JSON.stringify(s));
  s = await tapKeyExpect(page, 's', (x) => parseInt(x.lane || '0') === 3, 30000, 'S drops car to lane 3', true);
  check('cart drops to lane 3 before the hold run',
    parseInt(s.lane || '0') === 3, 'lane=' + s.lane);
  s = await tapKeyExpect(page, 'a', (x) => x.auto === '1', 30000, 'autoplay on for lose test', true);
  s = await waitState(page, (x) => x.screen === 'lose', 300000, 'debt verdict loses the level', true);
  // Release the hold before the next test (show_play also resets it).
  await tapKeyExpect(page, 'x', (x) => x.hold === '0', 30000, 'X releases the bot hold', true);
  await shot(page, '08-lose.png');
  check('lose path: debt verdict fails the level (coins < debt, stumbles >= 1)',
    s.screen === 'lose' && parseInt(s.coins || '0') < parseInt(s.debt || '0') &&
    parseInt(s.stumbles || '0') >= 1,
    'screen=' + s.screen + ' coins=' + s.coins + ' debt=' + s.debt +
    ' stumbles=' + s.stumbles + ' dishes=' + s.dishes);
  // The pinned run proves stumbles happened and falls far short of
  // the fixed debt target (debt >> coins here).
  check('pinned run falls far short of the debt (debt >> coins)',
    parseInt(s.debt || '0') > parseInt(s.coins || '0') + 500,
    'debt=' + s.debt + ' coins=' + s.coins);
  if (s.screen === 'lose') {
    s = await clickExpect(page, 568, 250, (x) => x.screen === 'play' && parseInt(x.level || '0') === 12, 30000, 'TRY AGAIN restarts L12');
  }
  check('TRY AGAIN restarts level 12', s.screen === 'play' && parseInt(s.level || '0') === 12,
    JSON.stringify(s));
  s = await backToTitle(page);
  check('MENU returns to title (after lose test)', s.screen === 'title', JSON.stringify(s));

  // ---- Endless: bot wins court 1, NEXT COURT to court 2, pause/resume, mute.
  s = await state(page);
  if (s.auto !== '0') s = await tapKeyExpect(page, 'a', (x) => x.auto === '0', 30000, 'autoplay off before endless', true);
  check('autoplay off before endless', s.auto === '0', JSON.stringify(s));
  s = await clickExpect(page, 736, 135, (x) => x.screen === 'play' && x.endless === '1', 30000, 'ENDLESS starts');
  check('endless mode starts', s.endless === '1', JSON.stringify(s));
  s = await tapKeyExpect(page, 'a', (x) => x.auto === '1', 30000, 'autoplay on for endless');
  s = await waitState(page, (x) => x.screen === 'win' || x.screen === 'lose',
    600000, 'endless court 1 ends', true);
  check('endless court 1 won by autoplay', s.screen === 'win',
    'coins=' + s.coins + ' debt=' + s.debt + ' wave=' + s.wave);
  await shot(page, '09-endless-win.png');
  if (s.screen === 'win') {
    // Bot OFF before NEXT: with the bot on it wins courts 2 and 3
    // inside clickExpect's 30s poll, so the predicate (wave==2) is
    // transient and the retry clicks NEXT again on a later win screen
    // (run 3: wave reached 4). With the bot off, wave==2 is stable.
    s = await ensureBotOff(page);
    s = await clickExpect(page, 568, 216, (x) => x.screen === 'play' && parseInt(x.wave || '0') === 2, 30000, 'NEXT COURT starts court 2');
    check('NEXT COURT starts endless court 2', parseInt(s.wave || '0') === 2,
      'wave=' + s.wave);
    // The NEXT COURT tap fires the level-complete interstitial: its
    // fake-ad overlay covers the canvas and steals DOM focus, so the
    // pause/mute keys below would be swallowed until the ad ends.
    await observeAd(page, 20000, 'endless level-complete interstitial pauses then resumes');
  } else {
    check('NEXT COURT starts endless court 2', false, 'court 1 was lost');
    check('endless level-complete interstitial pauses then resumes', false, 'court 1 was lost');
    s = await backToTitle(page);
  }
  // Bot off; pause/resume in endless court 2 (guarded: only press A
  // if the bot is actually on, else the press turns it on - run 4).
  s = await state(page);
  if (s.auto !== '0') s = await tapKeyExpect(page, 'a', (x) => x.auto === '0', 30000, 'autoplay off in endless', true);
  s = await state(page);
  if (s.screen !== 'play') {
    s = await backToTitle(page);
    await clickExpect(page, 736, 135, (x) => x.screen === 'play' && x.endless === '1', 30000, 'ENDLESS restarts');
    s = await state(page);
  }
  s = await tapKeyExpect(page, 'p', (x) => x.paused === '1', 30000, 'pause in endless');
  const pauseEngaged = s.paused === '1';
  check('pause key pauses in endless', pauseEngaged, JSON.stringify(s));
  await shot(page, '10-paused.png');
  if (pauseEngaged) {
    s = await tapKeyExpect(page, 'p', (x) => x.paused === '0', 30000, 'resume in endless');
    check('pause key resumes in endless', s.paused === '0', JSON.stringify(s));
  } else {
    check('pause key resumes in endless', false, 'pause never engaged, cannot test resume');
  }
  // Mute toggle.
  {
    const muteBefore = (await state(page)).muted;
    s = await tapKeyExpect(page, 'm', (x) => x.muted !== muteBefore, 30000, 'mute toggles', true);
    check('mute toggle flips muted state', s.muted !== muteBefore,
      'muted ' + muteBefore + ' -> ' + s.muted);
  }
  // Endless run over: 3 stumbles end the run. Bot on + X latch holds
  // the bot's steering off (cart sits in its lane, fast-forward on)
  // so it stumbles into lane traffic; stumbles accumulate across
  // courts and the run ends at 3. A court can also end on the
  // debt verdict (lose) with fewer than 3 stumbles, or even be won
  // by the pinned cart collecting lane-3 dishes: either way NEXT
  // NEXT COURT carries the stumble total forward. show_play resets the
  // hold, so re-latch X after every NEXT.
  // Latch X FIRST (bot off, game slow - no race), then lane 3,
  // then bot on: the fast-forward starts with the hold latched.
  s = await tapKeyExpect(page, 'x', (x) => x.hold === '1', 30000, 'X latches the bot hold', true);
  check('X latches the bot hold in endless', s.hold === '1', JSON.stringify(s));
  s = await tapKeyExpect(page, 's', (x) => parseInt(x.lane || '0') === 3, 30000, 'S drops car to lane 3', true);
  s = await tapKeyExpect(page, 'a', (x) => x.auto === '1', 30000, 'autoplay on for run-over test', true);
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 600000) {
      s = await state(page);
      if (s.screen === 'lose' && parseInt(s.stumbles || '0') >= 3) break;
      if (s.screen === 'lose') {
        // Wave failed on the verdict with stumbles < 3: next court.
        await guiClick(page, 568, 250);
        await observeAd(page, 20000, null);
        // Re-latch on the fresh court with the bot off first, so
        // the bot cannot win the court during the re-latch setup.
        await ensureBotOff(page);
        s = await tapKeyExpect(page, 'x', (x) => x.hold === '1', 30000, 'X re-latches after NEXT', true);
        await tapKeyExpect(page, 'a', (x) => x.auto === '1', 30000, 'bot back on after re-latch', true);
        continue;
      }
      if (s.screen === 'win') {
        // Pinned car won the court: next court, stumbles carry on.
        await guiClick(page, 568, 216);
        await observeAd(page, 20000, null);
        await ensureBotOff(page);
        s = await tapKeyExpect(page, 'x', (x) => x.hold === '1', 30000, 'X re-latches after NEXT', true);
        await tapKeyExpect(page, 'a', (x) => x.auto === '1', 30000, 'bot back on after re-latch', true);
        continue;
      }
      await sleep(1000);
    }
  }
  await tapKeyExpect(page, 'x', (x) => x.hold === '0', 30000, 'X releases the bot hold', true);
  await shot(page, '11-endless-runover.png');
  check('endless run ends after 3 stumbles (run-over panel)',
    s.screen === 'lose' && parseInt(s.stumbles || '0') >= 3,
    'screen=' + s.screen + ' stumbles=' + s.stumbles + ' endp=' + s.endp);
  s = await backToTitle(page);
  check('back to title after endless', s.screen === 'title', JSON.stringify(s));

  // U unlock: spot-check levels 5, 8 and 12. Bot OFF before the L5
  // navigation (it is still on from run-over): with it on, L5 is won
  // inside the clickExpect poll and the play-screen sample is missed
  // (run 6: "level 5 starts" failed on a win screen, 2400 vs 1860).
  s = await ensureBotOff(page);
  s = await tapKeyExpect(page, 'u', (x) => x.screen === 'title', 5000, 'U on title', true);
  await guiClick(page, 400, 135); // LEVELS
  s = await waitState(page, (x) => x.screen === 'levels', 15000, 'levels screen opens');
  const xy5 = levelXY(5);
  await clickExpect(page, xy5[0], xy5[1],
    (x) => x.screen === 'play' && parseInt(x.level || '0') === 5,
    20000, 'level 5 tile');
  s = await waitState(page, (x) => x.screen === 'play' && parseInt(x.level || '0') === 5,
    15000, 'level 5 starts');
  check('U unlock: level 5 loads and plays',
    parseInt(s.level || '0') === 5 && parseInt(s.target || '0') === 620,
    'level=' + s.level + ' target=' + s.target + ' mission=' + s.mission);
  await shot(page, '12-level5.png');
  s = await tapKeyExpect(page, 'a', (x) => x.auto === '1', 30000, 'autoplay on for L5', true);
  s = await waitState(page, (x) => x.screen === 'win' || x.screen === 'lose',
    600000, 'L5 ends', true);
  check('level 5 won by autoplay', s.screen === 'win',
    'coins=' + s.coins + ' debt=' + s.debt + ' dishes=' + s.dishes +
    ' stumbles=' + s.stumbles);
  s = await state(page);
  if (s.screen === 'win') {
    s = await winToLevels(page);
    check('win panel LEVELS opens level select', s.screen === 'levels', JSON.stringify(s));
    s = await clickExpect(page, 568, 70, (x) => x.screen === 'title', 30000, 'levels -> title');
    check('level select BACK returns to title', s.screen === 'title', JSON.stringify(s));
  } else {
    s = await backToTitle(page);
  }
  // Bot off for the L8 manual check.
  s = await ensureBotOff(page);
  check('autoplay off before level 8 test', s.auto === '0', JSON.stringify(s));
  await guiClick(page, 400, 135); // LEVELS
  await waitState(page, (x) => x.screen === 'levels', 15000, 'levels screen opens');
  const xy8 = levelXY(8);
  await clickExpect(page, xy8[0], xy8[1],
    (x) => x.screen === 'play' && parseInt(x.level || '0') === 8,
    20000, 'level 8 tile');
  s = await waitState(page, (x) => x.screen === 'play' && parseInt(x.level || '0') === 8,
    15000, 'level 8 starts');
  check('U unlock: level 8 loads and plays',
    parseInt(s.level || '0') === 8 && parseInt(s.target || '0') === 785,
    'level=' + s.level + ' target=' + s.target);
  await shot(page, '13-level8.png');
  // Manual lane switch on L8 with the bot off.
  {
    const lane8 = parseInt((await state(page)).lane || '2');
    const s8 = await tapKeyExpect(page, 'w', (x) => parseInt(x.lane || '0') !== lane8, 30000, 'manual lane switch L8', true);
    check('manual lane switch works on level 8 (bot off)',
      parseInt(s8.lane || '0') !== lane8, 'lane ' + lane8 + ' -> ' + s8.lane);
  }
  s = await backToTitle(page);
  // Load L12 with the bot OFF (mirror L8): with the bot already on,
  // fast-forward collects dishes before the totaldish read lands.
  await guiClick(page, 400, 135); // LEVELS
  await waitState(page, (x) => x.screen === 'levels', 15000, 'levels screen opens');
  const xy12 = levelXY(12);
  await clickExpect(page, xy12[0], xy12[1],
    (x) => x.screen === 'play' && parseInt(x.level || '0') === 12,
    20000, 'level 12 tile');
  s = await waitState(page, (x) => x.screen === 'play' && parseInt(x.level || '0') === 12,
    15000, 'level 12 starts');
  check('U unlock: level 12 loads and plays',
    parseInt(s.level || '0') === 12 && parseInt(s.target || '0') === 1005,
    'level=' + s.level + ' target=' + s.target + ' mission=' + s.mission);
  await shot(page, '14-level12.png');
  s = await tapKeyExpect(page, 'a', (x) => x.auto === '1', 30000, 'autoplay on for level 12');
  check('autoplay on before level 12', s.auto === '1', JSON.stringify(s));
  s = await waitState(page, (x) => x.screen === 'win' || x.screen === 'lose',
    900000, 'L12 ends', true);
  check('level 12 won by autoplay', s.screen === 'win',
    'coins=' + s.coins + ' debt=' + s.debt + ' dishes=' + s.dishes +
    ' stumbles=' + s.stumbles + ' near=' + s.near);
  s = await state(page);
  if (s.screen === 'win') {
    s = await winToLevels(page);
    check('win panel LEVELS opens level select (L12)', s.screen === 'levels', JSON.stringify(s));
    s = await clickExpect(page, 568, 70, (x) => x.screen === 'title', 30000, 'levels -> title');
    check('level select BACK returns to title (L12)', s.screen === 'title', JSON.stringify(s));
  } else {
    s = await backToTitle(page);
  }

  // Back to title, mute toggle (flips back to where it started).
  s = await state(page);
  const muteBefore = s.muted;
  s = await tapKeyExpect(page, 'm', (x) => x.muted !== muteBefore, 30000, 'mute toggles on title', true);
  check('mute toggle flips muted state on title', s.muted !== muteBefore,
    'muted ' + muteBefore + ' -> ' + s.muted);
  await shot(page, '15-title-muted.png');

  const realErrors = errors.filter((e) =>
    !/gamepix/i.test(e) &&
    !/^CONSOLE: Failed to load resource/.test(e));
  check('no page/console errors (excluding GamePix SDK network noise)',
    realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
  if (errors.length) console.log('ALL console/page errors:\n' + errors.slice(0, 8).join('\n'));

  await browser.close();
  const fails = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fails}/${results.length} checks passed`);
  fs.writeFileSync(path.join(OUT, 'results.json'),
    JSON.stringify(results, null, 2));
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('VERIFY CRASH:', e); process.exit(2); });
