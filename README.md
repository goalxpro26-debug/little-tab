# Little Tab

An original side-view food court racer for GameDistribution
(HTML5), built with Defold 1.14.0. Game 19 of the GD factory queue.
Landscape 1136x640. Category: Racing.

## The game

A food court at dusk in Iran, warm stall lights against cool
evening blue. You push a tiny bamboo cart down the court - and the
cart is so small that the court's everyday mess IS the track: a
spilled drink is a lake, a chair leg is a wall, a dropped tray is
a ramp. The race is against a DEBT, not a rival: every delivery
earns coins toward the tab you owe the stall owners.

- **Coins**: plain coins float over the lanes (+50), gold coins
  are worth +150. High coins float above the lane and need a jump
  to reach.
- **Dishes**: kebab plates and noodle bowls sit on the court floor
  (+100 each) and count as deliveries. Jumping over one misses it.
- **Spills**: spilled drinks slow the cart, but dropped coins hide
  inside them (+100). Cutting through a spill is risk/reward:
  jump over it to stay fast, or wade through it for the coins.
- **Obstacles**: chair legs, dropped trays and stall counters.
  Hitting one is a stumble: a brief slowdown, and 3 stumbles tip
  the cart over and end the run. Jumping over an obstacle earns
  +40 smooth coins; a close pass in the next lane earns +15.
- **Win**: reach the end of the court with at least the level's
  debt target in coins. **Lose**: reach the end below the target,
  or take 3 stumbles.
- **12 courts**, each with its own mission (deliver N dishes, earn
  a coins target, finish with no stumbles). Stars by coins.
  Progress saved. Courts ramp: longer, faster, more spills and
  obstacles, a bigger debt.
- **Endless mode**: courts keep coming, the debt grows, 3 stumbles
  end the run.
- **Controls**: W/S or Up/Down to switch lane, Space to jump,
  on-screen UP/DOWN/JUMP buttons, P pause, M mute. Hidden
  verification aids: quick-tap **A** to toggle an auto-play bot
  (steers to the nearest coin or dish, jumps close obstacles,
  cuts through spills only when coins hide inside); **U** on the
  title screen unlocks all levels.
- **Audio**: 12 synthesized SFX + 2 music loops, all generated
  locally by `tools/synth_audio.py` (numpy, no AI audio, no
  downloads).
- **Art**: all sprites drawn in code by `tools/make_art.py` (PIL, no
  AI images, no copied assets). Dusk food court: cool blue sky,
  warm stall lights, lanterns and string lights, terracotta floor,
  stall counters with dishes. Stencil-letter title treatment.
- **Animations**: cart bounce, coin bob + sparkle, spill splash,
  diners waving, confetti on win, button squash, mission banner
  slide-in, dust puffs.

## Antialgorithm rationale

Seed roll: verb "queue", constraint "the tab is owed", scale "a
food court", pressure "a debt", setting "an Iranian food court",
region "Iran", anchor "bamboo cart". The default pick was a racer
where you drive fast, dodge chairs and beat the clock ("Bamboo
Racer" / "Food Court Rush"). The move kept the court, the cart
and the mess, and dropped "first across the line wins": the cart
is TINY, so the court's everyday mess IS the track, and the race
is against the DEBT you owe the stall owners, not a rival or a
clock. Spills became risk/reward instead of plain hazards: they
slow you, but they hide dropped coins.

## GameDistribution SDK

- Extension vendored locally under `gamedistribution/` (bob cannot
  fetch the zip through the egress proxy) + `[library] include_dirs =
  gamedistribution` in `game.project`.
- `game.project` has `[gamedistribution] game_id = PLACEHOLDER` - the
  parent fills the real HEX Game ID from the portal Upload tab before
  upload.
- Ads only on user input: pre-roll interstitial on the first Play tap,
  interstitial when the player taps Next on a level-complete screen.
- `SDK_GAME_PAUSE` pauses the game + mutes audio; `SDK_GAME_START` /
  `CONTENT_RESUME_REQUESTED` resumes + unmutes; `SDK_ERROR` / `AD_ERROR`
  / `AD_SDK_CANCELED` also resume if ad-paused (ad-error resume fix).
  `show_play` resets `user_paused` (stale-pause fix). All `gdsdk` calls
  are guarded (`if gdsdk then pcall(...) end`) so the game runs fine
  with no SDK / no network.

## Verification results (Dec 5, 2026, final build 4)
- `verify/verify.js`: **55/55 checks passed** (exit 0) on the shipped
  build. SDK 4/4 (gdsdk object, GD_OPTIONS PLACEHOLDER, GD_DEFOLD.onEvent,
  SDK_READY v1.43.63); lane switch, jump, coin collect, dish delivery,
  spill splash, near-miss coins, stumble, win-by-debt, lose path, TRY
  AGAIN, pause/resume incl. endless, mute, autoplay wins L1/L5/L12,
  NEXT LEVEL, MENU to title, level select both ways, endless ends
  after 3 stumbles, no page/console errors beyond favicon 404s and
  known GD ad-network noise.
- `verify/sweep_levels.js`: **12/12 levels won by autoplay** (exit 0)
  on the shipped build. All missions complete, all 3 stars. Bot scores
  (coins vs debt target) from `verify/sweep_results.json`:

  | L | Court | Bot coins | Debt | Dishes | Stumbles | Stars |
  |---|-------|-----------|------|--------|----------|-------|
  | 1 | Stall Row | 1945 | 1400 | 6/8 | 0 | 3 |
  | 2 | Noodle Alley | 2590 | 1600 | 8/9 | 0 | 3 |
  | 3 | Kebab Corner | 2650 | 1800 | 9/10 | 0 | 3 |
  | 4 | Dumpling Lane | 3525 | 2100 | 11/11 | 0 | 3 |
  | 5 | Soup Row | 4550 | 2400 | 11/13 | 0 | 3 |
  | 6 | Spice Court | 4165 | 2700 | 13/16 | 0 | 3 |
  | 7 | Grill Walk | 4335 | 3000 | 12/15 | 1 | 3 |
  | 8 | Tea House Row | 5270 | 3300 | 15/16 | 0 | 3 |
  | 9 | Sweet Stall Lane | 5725 | 3600 | 17/20 | 0 | 3 |
  | 10 | Lantern Court | 6905 | 3900 | 25/25 | 0 | 3 |
  | 11 | Night Market Row | 7375 | 4200 | 19/23 | 1 | 3 |
  | 12 | Grand Food Court | 7345 | 4500 | 21/24 | 0 | 3 |

  Star thresholds in `main/levels.lua` are ~55/75/92% of the first
  sweep's bot scores (2045, 2590, 2650, 3525, 4400, 4240, 4335, 5340,
  5725, 6940, 7425, 7070). Debt targets were left unchanged: the bot
  beats every debt by 39-90%, so a clean run wins and a sloppy run
  falls short.

## Verification notes (Dec 5, 2026)
- Headless SwiftShader runs the engine at ~1 FPS, and dt is the REAL
  frame delta (not capped at 1/30): game time runs at real time, so a
  court advances ~16 m/s even with the bot off, and a 0.55s jump
  lasts 0.55 real seconds. The autoplay bot fast-forwards: while the
  bot is on, the model runs 30 substeps per engine frame (bot act +
  update each), so L1 wins in ~1s of fast-forward after the bot turns
  on. Game-time budgets (speeds, jump arcs) are unchanged, so the bot
  still has to win inside the same race a player faces. Human play is
  never fast-forwarded.
- Because the court advances in real time, the harness must be fast
  and race-aware: (a) the jump test re-presses Space every ~2.5s and
  samples tightly after each press (`expectJump`), because a single
  press is routinely missed and each failed 30s retry lets the court
  end before the bot turns on; (b) the bot is turned OFF before any
  navigation whose predicate is transient (NEXT LEVEL, NEXT COURT,
  level-tile clicks), because with the bot on the level is won inside
  the click poll and the play-screen sample is missed; (c) `tapKeyExpect`
  never short-circuits on an already-true predicate for one-shot keys
  (the U press was skipped in cheer-chase run 5 and levels stayed
  locked); autoplay-off call sites guard with a state check instead
  (`ensureBotOff`), because pressing A with the bot already off
  toggles it ON.
- Key-repeat debounce in `gui.gui_script` (`on_input`, 0.12s on frame
  time): a held key's repeated keydowns can land in one engine frame
  and double-fire toggles. Also a real-player fix (holding a key no
  longer double-toggles).
- State is reported to `document.title` every frame (0.1s threshold
  removed: the title is set every frame) so the harness observes
  flips within one engine frame.
- Lose path: the hidden X key latches the bot's steering OFF (same
  class of QA aid as A/U) while the fast-forward keeps running. The
  latch must be engaged BEFORE the bot is turned on, while the game
  advances in slow real time; latching after bot-on loses a race and
  the bot plays the level freely and wins it. A held S key was tried
  first (in cheer-chase runs 1-2) and proved unreliable through the
  headless CDP boundary. With the latch on, the cart sits in lane 3
  from dist 0 and the debt verdict at the end of the court is a loss.
- Endless run-over: 3 stumbles end the run; stumbles persist across
  endless courts (the controller carries the total forward).
- Dishes sit on the court floor: jumping over a dish misses it, so
  the bot never jumps while chasing a dish in its own lane.
- First sweep caught two impossible missions before shipping: L1
  spawned only 5 dishes for a 6-dish mission, and L4 spawned 8 for
  a 9-dish mission. Dish spacing was tightened (48m to 38m on L1)
  and the L4 mission retuned to 7 dishes.
- PIL alpha pitfall (cost a rebuild): `ImageDraw` on an RGBA image
  REPLACES pixels, it never blends, even with `Draw(img, 'RGBA')`.
  Semi-transparent fills drawn over opaque pixels punch see-through
  holes (the dusk background's bottom lane rendered as a black band
  showing the dark GUI background through it). Fix: pre-blend any
  semi-transparent fill over an opaque base into an opaque color
  (`blend()` in `tools/make_art.py`), or draw on a separate layer and
  `Image.alpha_composite`. Semi-transparent fills on a TRANSPARENT
  background are fine (shadows, steam) because the game composites
  the sprite's own alpha at runtime.
- Star-calibration edit bug: replacing the `M.STARS` table with
  `s.index('}', start)` matched the first ROW's closing brace, not
  the table's, leaving 11 stale placeholder rows behind the new
  block and breaking the Lua parse. Replace a Lua table by line
  range, never by first-brace search.
- Verify harness: `page.goto` now uses a 120s timeout (was the 30s
  default) because parallel ffmpeg renders from other lanes can
  push Chrome startup past 30s under load.
- Disk quota (btrfs qgroup, EDQUOT): home writes can hard-block even
  with 44G free on `df`, including `mkdir` and symlinks. The build
  failed twice this way (build 4, Dec 5). Workaround that works:
  run the verify/sweep harness from `/tmp/lt-verify/` (tmpfs) and
  wait for the quota to flap clear, then rebuild immediately.
  `bob -o` requires a path relative to the project root, so the
  build dir cannot be redirected to /tmp.

## Building (this VM)

```bash
# extender reverse proxy (127.0.0.1:8080) + egress forwarder (127.0.0.1:3129)
# must both be listening; restart per this README if dead:
setsid nohup python3 ~/workspace/tools/extender-reverse-proxy.py \
  >/tmp/extender-rproxy.log 2>&1 &
setsid nohup python3 ~/workspace/tools/egress-proxy-forward.py \
  >/tmp/egress-proxy.log 2>&1 &
cd ~/workspace/defold/projects/little-tab
export JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true \
  -Djavax.net.ssl.trustStore=$HOME/workspace/tools/egress-truststore.jks \
  -Djavax.net.ssl.trustStorePassword=changeit"
~/workspace/defold/run-bob.sh --build-server http://127.0.0.1:8080 \
  --platform wasm-web --variant release --archive \
  --bundle-output dist/html5 resolve build bundle
# -> dist/html5/Little Tab/
```

HTML5 platform is `wasm-web` (not `js-web`). Engine artifacts are
pre-seeded in `~/workspace/defold/bob-root/wasm_pthread-web/`. The
egress-proxy CA rotates: rebuild `egress-truststore.jks` from
`/run/hatch/egress-tls/ca-bundle.pem` (last cert only, on top of the
JDK cacerts) if extender builds start failing with PKIX errors. A
runtime restart on Dec 5 wiped both proxies and rotated the CA, so
the truststore had to be rebuilt mid-task.

## Verifying

The game reports live state in `document.title`
(`LITTLETAB|screen=...|level=...|endless=...|wave=...|dist=...|
target=...|coins=...|debt=...|dishes=...|totaldish=...|totalcoin=...|
stumbles=...|lane=...|jump=...|near=...|slow=...|paused=...|muted=...|
auto=...|hold=...|mission=...|missionok=...|stars=...|over=...|
ovl=...|endp=...|dbg=...`)
which the verify script polls. Screenshots land in `verify/`.

```bash
# serve the bundle on port 8909 (PLAIN http server, not COOP/COEP,
# or the GD SDK script is blocked), then:
cd dist/html5/"Little Tab" && python3 -m http.server 8909 &
node verify/verify.js \
  "file:///home/hatch/workspace/defold/projects/little-tab/verify/redirect.html"
node verify/sweep_levels.js
```

**Headless-verification gotchas (carry over from the other games):**
1. Defold HTML5 input is **polled once per engine frame**; headless
   SwiftShader runs at ~1 FPS, so quick clicks fall between frames.
   Use **held inputs** (down, hold ~3s, up).
2. Input action x/y are in **GUI space (origin bottom-left, y up)**,
   but Playwright clicks in **page space (origin top-left, y down)**.
   A GUI point (x, y) in this 1136x640 game must be clicked at page
   (x, 640 - y).
3. Canvas blankness: decode the screenshot PNG and count distinct
   colors (drawImage returns blank without preserveDrawingBuffer).
4. `bob` without a command only **builds**; the bundle is written only
   when the `bundle` command is passed.
5. Keys are event-driven: a SHORT 150ms tap is reliable for toggles
   at normal FPS, but headless use 2.5s holds; the game debounces
   key repeats (0.12s), so a long hold cannot double-fire a toggle.
6. dt is the REAL frame delta (not capped at 1/30), so game time
   runs at real time headless: the court advances ~16 m/s and a
   0.55s jump lasts 0.55 real seconds even with the bot off. Manual
   checks must therefore be quick, or the court ends before they
   finish; the bot's fast-forward is what makes long levels testable.

## Files

- `main/` - `game.script` (controller/save/GD/music), `gui.gui_script`
  (all screens, court, cart, coins, dishes, spills, input,
  animations), `model.lua` (pure game model: lanes, jump, coins,
  dishes, spills, obstacles, debt verdict, bot), `levels.lua`
  (12 level defs + endless), `audio.lua`, `gd_ads.lua`
- `art/` - PIL-drawn PNGs + `atlas.atlas`
- `audio/` - synthesized WAVs + `.sound` files + `audio.go`
- `tools/` - `make_art.py`, `synth_audio.py`, `pack_gd_upload.py`,
  `make_thumbnails.py`
- `input/game.input_binding` - mouse + touch + keyboard
- `verify/` - Playwright verification script + level sweep + screenshots
