# Little Tab — GamePix conversion notes

GamePix build: `dist/html5/Little Tab/` + upload pack
`dist/gpx-upload/` (zip 3,620,913 bytes, cover 1360x850, icon 256x256,
description/instructions/tags). GamePix SDK v3, manual lifecycle.
Little Tab has NO GameDistribution portal entry yet (game_id was
PLACEHOLDER; the GD pack in `dist/gd-upload/` is ready but unlisted),
so the GD lane for this game is just the local pack — untouched here.

## What the conversion changed (GamePix SDK v3, no native extension)

- `main/gpx.lua` + `tools/inject_gamepix.py`: copied verbatim from
  Rumor Rail (diff-verified identical). Pure-Lua bridge over `html5.run`
  (`pcall(require, "html5")`, so the game runs fully without the SDK).
  `loaded()` (once: `lifecycle.loading(100)` + `loaded()`, sets
  `window.__gpx_loaded_called=1`), `game_start()` (once, sets
  `window.__gpx_started=1`), `show_interstitial()` (fire-and-forget
  `GamePix.ads.interstitial()`), `happy_moment(kind)` /
  `sad_moment(kind)`, `poll_paused()` (true when `__gpx_paused` or
  `__gpx_hidden` is 1), `sdk_present()`. All calls guarded.
- `main/game.script`: GD listener block (`gd_ads.init` with the
  SDK_GAME_PAUSE / SDK_GAME_START callbacks) removed; NEW `update()`
  added (the game had none) polling `gpx.poll_paused()` once per
  frame and applying ad-pause transitions (mute + `ad_pause` /
  `ad_resume` GUI messages); `gpx.show_interstitial()` for the pre-roll
  on first Play tap and on Next Level / Next Court;
  `gpx.loaded()` in `show_title` (once-only guard inside);
  `gpx.game_start()` in `start_level`;
  `happy_moment("level_complete")` on `ui_level_won`;
  `sad_moment("game_over")` (endless) / `"level_failed"` (normal) on
  `ui_level_lost`. No message rename was needed: the GUI already
  handles `ad_pause` / `ad_resume`.
- `main/gd_ads.lua`: deleted (nothing references it after the
  game.script edit).
- `game.project`: `[library] include_dirs = gamedistribution` and
  `[gamedistribution] game_id = PLACEHOLDER` removed.
- `gamedistribution/` folder moved OUT of the project to sibling backup
  `~/workspace/defold/projects/little-tab-gd-extension/` (Defold
  discovers extensions by scanning for `ext.manifest`; removing the
  game.project lines alone does NOT stop bob from using it). The backup
  holds the extension contents at its top level (`api/`,
  `ext.manifest`, `include/`, `lib/`, `manifests/`, `src/`), matching
  the earlier conversions' layout. The folder was tracked in git, so
  history preserves it too.
- `tools/inject_gamepix.py`: post-processes the built `index.html` —
  inserts `window.GamePixConfig = { lifecycle: 'manual' }` + the SDK
  script (`https://integration.gamepix.com/sdk/v3/gamepix.sdk.js`) +
  glue JS as the first scripts in `<head>`; glue registers
  pause/resume handlers setting `window.__gpx_paused`, tracks
  visibility in `window.__gpx_hidden`, calls `lifecycle.loading(0)`;
  adds `body{touch-action:none}`; verifies SDK present and NO
  GameDistribution residue; idempotent. Run after every rebuild.
- Ads: pre-roll interstitial on first Play tap, interstitial on
  Next Level / Next Court (level complete). Pause during ads is
  automatic (SDK calls our pause handler before the ad, resume after);
  the game also mutes audio while paused. No rewarded ads (no reward
  flow in the game).
- `main/gui.gui_script`: the document.title state string gained an
  `unlocked=` field (tracked in show_title/show_levels) so the verify
  harness can assert the save unlock; no gameplay change.

## Audits: banner fix already in place, no missing-self calls

- The mission banner (2.5s timer) was ALREADY fixed before this
  conversion: the banner node is tracked as `self.banner_node` and
  deleted directly on timer expiry, paused or not (the old
  `clear_overlay` path was gated on not-paused, so a pre-roll ad in
  the first 2.5s would have left it covering the court for the
  whole level — the same latent bug found in the first GamePix
  batch). Verify confirms it in the GamePix build: the pre-roll
  paused the game during the banner window (paused=1 in the level-1
  state, sawPause=true), and shot 05 shows NO banner.
- Colon-defined functions: NONE in the project (`grep 'function
  [A-Za-z_]*:' main/` empty) — all module calls are dot-style, so no
  missing-self call site of the Pigeon Post DELIVER kind exists.
  No conversion defects were found in the game code.
- SAVE-PATH FIX (Dec 11, sibling finding): `SAVE_FILE` was the bare
  filename `"little_tab"`, which writes outside the persistent mount
  on HTML5, so progress/mute were lost on reload. Now
  `sys.get_save_file("little_tab", "little_tab.save")`. Proven by
  `verify/gpx/probe_save.js`: muted=1 forced, IndexedDB FILE_DATA
  holds `/data/.little_tab/little_tab.save`, and after a full page
  reload boot2 reports muted=1 (PROBE PASS). The same latent bug is
  in the GD pack's code; a GD rebuild would be needed to fix it there.

## Build (canonical, proven Nov 24, 2026)

From the project dir, with the egress truststore in JAVA_TOOL_OPTIONS:

```
export JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true -Djavax.net.ssl.trustStore=$HOME/workspace/tools/egress-truststore.jks -Djavax.net.ssl.trustStorePassword=changeit"
export _JAVA_OPTIONS="-Djava.io.tmpdir=$HOME/workspace/tmp-bob"
~/workspace/defold/run-bob.sh --platform wasm-web --variant release --archive --bundle-output dist/html5 resolve build bundle
python3 tools/inject_gamepix.py "dist/html5/Little Tab"
```

No `--build-server` needed (no native extensions in the GamePix build).
The `resolve build bundle` verbs are REQUIRED (without them bob exits 0
and writes no bundle). `build/`, `.internal/` and `dist/html5/` were
cleaned before this build (extension removed — bob's incremental build
reuses the cached GD template otherwise). Always confirm the bundle
timestamp before injecting.

## Verify — Chrome 157 LNA lesson (Nov 24, 2026)

Headless Chrome 157 blocks navigation to ANY loopback http origin with
`ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS`. The working route is
**file://**: serve nothing, load
`file:///.../dist/html5/Little Tab/index.html` directly. The Defold
template does NOT auto-boot from file://, so the harness calls
`EngineLoader.load("canvas", ...)` manually after load. The GamePix
SDK script loads fine from file:// (https CDN via the 3129
forwarding proxy — start `~/workspace/tools/egress-proxy-forward.py`
first) and localStorage works there, so the SDK checks still run for
real. Harness: `verify/verify_gpx.js` (adapted from the GD
`verify.js` plus the GamePix checks from Rumor Rail's harness),
with a full 12-level autoplay sweep in `verify/gpx/sweep_gpx.js`
(adapted from the GD `sweep_levels.js`, URL now the GamePix bundle
instead of the GD redirect page). Harness lessons kept: 3s
held mouse clicks, 2.5s key holds (headless runs ~0.25-1 FPS; the
game debounces key repeats at 0.12s, so a long hold cannot
double-fire), state-driven waits (tapKeyExpect, up to 4 attempts,
never a blind second tap), observeAd after every interstitial tap
(the fake-ad overlay covers the canvas and steals DOM focus until
the ad ends; silent observeAd waits in the endless run-over loop).
The WebGL policy file lives in `verify/gpx/webgl-policy-all.txt`
(copied from `verify/` — Chrome rejects the flag when the file is
missing).

Verify (Dec 11, 2026, save-fixed build): **60/60 PASS** (beats GD's
55/55) — all GamePix SDK checks pass (SDK loads, loaded()/gameStart()
from Lua, pre-roll + level-complete + endless interstitials pause
then resume with sawPause=true, no GD residue, no errors);
gameplay: lane switch W/S, Space + on-screen JUMP, coin/dish collect,
near-miss coins, autoplay wins L1 (1995 vs debt 1400, 3 stars,
mission complete), NEXT LEVEL to L2, save persisted in-session
(unlocked=2 after L1 win) and across reload (probe above), lose
path (debt verdict) + TRY AGAIN, endless court 1 won + NEXT COURT
court 2, pause/resume + mute in endless, endless ends after 3
stumbles, L5/L8/L12 spot-checks won, manual lane switch on L8,
level select, mute on title. See verify/gpx/results.json. (Run 1
crashed on a harness bug — observeAd helper truncated during
harness adaptation; fixed in the harness, no game change, run 2
and the save-fixed run 3 both 60/60.)

Sweep (Dec 11, 2026): **12/12 levels won by autoplay, all 3 stars,
all missions complete** — L1 1945/1400, L2 2590/1600, L3 2700/1800,
L4 3525/2100, L5 4550/2400, L6 4090/2700, L7 4435/3000 (1 stumble),
L8 5205/3300, L9 5800/3600, L10 7055/3900, L11 7360/4200
(1 stumble), L12 7245/4500 (GD sweep within ~100 coins; near-miss/
pickup timing variance headless, not a defect). See
verify/gpx/sweep_results.json.

## Assets (all from real GamePix-build gameplay, verify/gpx/)

- Cover 1360x850 (`dist/gpx-upload/cover_1360x850.jpg`, 183,751
  bytes) and icon 256x256 (`dist/gpx-upload/icon_256x256.jpg`,
  18,943 bytes), built with
  `~/workspace/defold/projects/tools/make_gpx_assets.py little-tab`
  (scoped run — the tool takes a project argument so one game's
  asset build never re-writes another game's loose files; the
  little-tab job was appended to the tool in this conversion). Shot 05
  (cart mid-court, spill, coins, dish, dusk stalls); bold title
  matches the listing title.

## Listing (GamePix dashboard)

- Title: "Little Tab" (no colon; check the title is not taken globally
  on GamePix — "Tile Garden" was taken by another developer).
- Description: `dist/gpx-upload/description.txt` (423 chars, fits
  the 100-500 char field, no em-dashes) — reused verbatim from the GD
  listing copy. Instructions: `dist/gpx-upload/instructions.txt`
  (435 chars, fits the ≤500 char How to Play field) — also reused
  verbatim from GD. Tags: `dist/gpx-upload/tags.txt` — racing (main),
  driving, arcade, jumping, casual. All extras are from the verified
  GamePix tag vocabulary; GD tags that do not exist on GamePix
  (physics/logic/relaxing/thinking) were dropped.
- Orientation: Landscape (game is 1136x640). Engine: HTML5-JS. SDK
  integration: checked. Desktop + Mobile friendly: both checked.
- "Allow Distribution": ON (owner maximises distribution; non-exclusive).
- REVIEW LOCK: once submitted for review the build is LOCKED (no
  withdraw/cancel; Build tab hides Browse) — the Review tab DOES have a
  "Cancel review" button, so it is not literally irreversible, but
  submit only the verified final build.
- Owed preview tests: the dashboard preview still gets its normal
  play-test (title loads, L1 plays, SDK log clean). Cross-reload save
  persistence is proven headless over file:// (probe above); a quick
  unlock-survives-reload glance in the preview is still worthwhile
  on the real https origin.

## Re-enable GameDistribution (GD lane, do NOT do this for GamePix)

1. Copy the contents of
   `~/workspace/defold/projects/little-tab-gd-extension/` back into
   the project as `gamedistribution/` (api/, ext.manifest, include/,
   lib/, manifests/, src/).
2. Restore `game.project` from git: `[library] include_dirs =
   gamedistribution` + `[gamedistribution] game_id = PLACEHOLDER`
   (no GD portal entry exists yet — get the real HEX ID from the
   portal Upload tab when one is created).
3. Restore `main/gd_ads.lua` and the GD listener block in
   `main/game.script` from git (the GamePix edit replaced the
   `gd_ads.init` block with the `update()` poll and deleted gd_ads.lua).
4. Rebuild with the extender reverse proxy + `--build-server
   http://127.0.0.1:8080` (GD extension needs the extender), verbs
   `resolve build bundle`, then re-zip into `dist/gd-upload/`.
5. The GamePix files (`main/gpx.lua`, injector, verify_gpx.js) stay in
   the repo unused by the GD build.
