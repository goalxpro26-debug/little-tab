# Little Tab - GameDistribution (HTML5) notes

## Status
- SDK: gd-defold (https://github.com/GameDistribution/gd-defold, main
  branch), vendored locally under `gamedistribution/` (upstream folder,
  verbatim, copied from the cheer-chase project) with
  `[library] include_dirs = gamedistribution` in `game.project`. The URL
  dependency line was removed: bob cannot fetch the zip through the
  egress proxy.
- `[gamedistribution] game_id = PLACEHOLDER` - the parent fills the
  real HEX Game ID from the portal Upload tab before upload. The
  bundle's index.html already carries `GD_OPTIONS` (verified present in
  `dist/html5/Little Tab/`).
- Game: original side-view food court runner, Defold 1.14.0.
  **12 courts** with missions (deliver N dishes, coins target,
  no stumbles) and 1-3 stars per court by coins, progress saved;
  plus an endless mode (courts keep coming, 3 stumbles end the run).
  You push a tiny bamboo cart through an Iranian food court at dusk.
  Coins earn toward the tab you owe the stall owners (+50, gold +150);
  dishes (kebab plate, noodle bowl) are +100 and count as deliveries.
  High coins need a jump. Spills slow you (x0.5 for 1s) but hide 100
  coins inside. Hard obstacles (chair leg, dropped tray, stall
  counter) stumble you: +1 stumble, slowdown, and 3 stumbles end the
  run. Jumping over an obstacle earns +40 smooth coins, a close pass
  in the next lane +15. Win a court by reaching the end with at least
  the debt target in coins; fall short and the tab stays unpaid.
  Controls: W/S or arrows to switch lane, Space to jump, on-screen
  UP/DOWN/JUMP buttons, P pause, M mute. Hidden verification aids:
  press **A** (quick tap) to toggle an auto-play bot (steers to the
  nearest coin/dish/spill, jumps close obstacles, prefers coin lanes);
  press **U** on the title screen to unlock all levels (QA aid, not a
  player feature).
- Audio: 12 synthesized SFX (incl. a spill splash) + 2 music loops,
  all generated locally by `tools/synth_audio.py` (numpy, no AI audio,
  no downloads). Art: all sprites drawn in code by `tools/make_art.py`
  (PIL, no AI images, no copied assets). Dusk food court: cool blue
  evening sky, warm stall lights, string lights, terracotta tile
  floor, giant chair legs and bowls relative to the tiny cart.

## Ads
- `main/gd_ads.lua` wraps `gdsdk` with pcall guards (copied verbatim
  from Cheer Chase's gd_ads.lua), so the game runs fine with no SDK /
  no network. Listener registered in `game.script` init() via
  `gd_ads.init(pause_cb, resume_cb)`.
- Pre-roll interstitial on the **first Play tap only** (`ui_play`,
  gated by the saved `played_once` flag, persisted so it fires once
  ever). Never on load, never on a timer.
- Interstitial when the player taps **Next** on a level-complete screen
  (`ui_next` -> `show_interstitial`).
- `SDK_GAME_PAUSE` sets `ad_paused`, mutes audio and posts `ad_pause`
  to the GUI, which sets `paused = true` and blocks gameplay input.
  `SDK_GAME_START` / `CONTENT_RESUME_REQUESTED` clears the ad pause,
  restores the player's own mute preference and posts `ad_resume`,
  which restores `paused` to the user's own pause state
  (`user_paused or false`). `SDK_ERROR` / `AD_ERROR` /
  `AD_SDK_CANCELED` also resume if ad-paused (ad-error resume fix:
  with a PLACEHOLDER id every ad errors instantly, and a failed
  interstitial must not freeze the game).
- `show_play` resets `user_paused` (stale-pause-flag fix: after
  pause -> quit-to-title -> new game, the next gd_resume would
  otherwise re-pause the game). `show_title` also resets it.

## Animations
- `main/gui.gui_script` - cart bounce, coin sparkle, spill splash,
  diners waving, dust puffs behind the cart, win confetti, mission
  banner slide-in, button squash. All tweens are callback-free where
  nodes can be deleted mid-tween.

## Lessons applied from the start
- Forward-declared EVERY local function referenced in an earlier
  closure (One Pan serve_slot lesson).
- Mission banner: deleted DIRECTLY on timer expiry even when paused
  (banner-stuck-behind-ads bug).
- Overlay panels gate play-screen input with the `overlay_up` panel
  flag only (Second Glance input-overlay fix - never gate on
  screen ~= "play" alone).
- Every `function(self, ...)` call site audited for a missing `self`
  (Pigeon Post DELIVER-did-nothing lesson).
- GD_OPTIONS gameId is the UNQUOTED literal PLACEHOLDER (quoted gets
  HTML-escaped to &quot;).
- Headless SwiftShader runs the engine at ~1 FPS, and dt is the REAL
  frame delta (not capped at 1/30): game time runs at real time, so
  a court advances ~16 m/s even with the bot off. The autoplay bot
  fast-forwards: while the bot is on, the model runs 30 substeps per
  frame (bot act + update each), so L1 wins in ~1s of fast-forward
  after the bot turns on. Game-time budgets (speeds, jump arcs) are
  unchanged, so the bot still has to win inside the same race a
  player faces. Human play is never fast-forwarded.
- Endless stumbles persist across courts: the controller carries the
  running stumble total into each new endless wave, so 3 stumbles end
  the run even across a won court.
- Dishes sit on the court floor: jumping over a dish misses it, so
  the bot never jumps while chasing a dish in its own lane.
- PIL alpha pitfall: `ImageDraw` on an RGBA image REPLACES pixels,
  never blends, even with `Draw(img, 'RGBA')`. Semi-transparent
  fills over opaque pixels punch see-through holes. Pre-blend fills
  over opaque bases into opaque colors (`blend()` in
  `tools/make_art.py`).

## Verification (verify/verify.js, headless Chromium)
- Final run on build 4 (Dec 5, 2026): **55/55 checks passed** (exit 0).
  Earlier runs found and fixed: impossible dish missions (L1/L4),
  the PIL alpha black band, the title subtitle overlap, the clipped
  STUMBLES HUD, the clipped win/lose panel text, the goto-timeout
  under load, and the EDQUOT disk-quota hard-block (see README
  verification notes for the full history). Debt targets were left
  unchanged after the sweep (bot beats every debt by 39-90%); stars
  calibrated to ~55/75/92% of bot sweep scores.
- Sweep (verify/sweep_levels.js, Dec 5, 2026): **12/12 levels won by
  autoplay** (exit 0, build 4). Scores (coins vs debt, all 3 stars,
  all missions complete): L1 1945/1400, L2 2590/1600, L3 2650/1800,
  L4 3525/2100, L5 4550/2400, L6 4165/2700, L7 4335/3000,
  L8 5270/3300, L9 5725/3600, L10 6905/3900, L11 7375/4200,
  L12 7345/4500. L7 and L11 each had 1 stumble (their missions were
  dishes/score, not no-stumble).

## Pack (dist/gd-upload/)
- Zip: `Little Tab-gd-upload.zip` (3.46 MB, index.html at root,
  testzip clean).
- 5 thumbnails from real gameplay, all viewed clean (bold unclipped
  "LITTLE TAB" on the main sizes, no text or buttons on 200x120 and
  1280x550).
- description.txt (423 chars), instructions.txt (435 chars),
  description-long.txt, see docs/gd-listing.md; tags:
  arcade, physics, logic, relaxing, thinking. Zero em-dashes or
  en-dashes in all listing copy.

## Repo
- Intended: https://github.com/goalxpro26-debug/little-tab (public,
  main). **NOT yet created** (owner go-ahead required; no git commands
  run in the project directory).

## Rebuild
Use the exact command from the project README.md (extender reverse
proxy on 127.0.0.1:8080 + egress truststore + run-bob.sh wasm-web
build+bundle). Under a COOP/COEP server the GD SDK script is blocked
by COEP - verify SDK presence over a PLAIN http server, not the COOP one.
