-- Little Tab: level definitions for a food court at dusk in Iran.
-- 12 courts + endless. Side view, 3 lanes. The cart is tiny, so
-- the court's everyday mess IS the track: coins and dishes earn
-- toward the tab you owe the stall owners; spills slow you but hide
-- coins; chair legs, dropped trays and stall counters stumble you.
-- Win = reach the end of the court with at least the debt target in
-- coins. Lose = reach the end below the target, or 3 stumbles.
--
-- Layout (shared with main/model.lua and main/gui.gui_script):
-- lanes at GUI y 430 (top), 320 (middle), 210 (bottom). Cart
-- x = 220. Entities are placed by distance (metres) along the
-- court; 14 px per metre on screen. A court is 400m (L1) rising
-- to ~1000m (L12).
local M = {}

M.LANES = { 430, 320, 210 }
M.CAR_X = 220
M.PX_PER_M = 14

M.COURT_NAMES = {
  "Stall Row", "Noodle Alley", "Kebab Corner",
  "Dumpling Lane", "Soup Row", "Spice Court",
  "Grill Walk", "Tea House Row", "Sweet Stall Lane",
  "Lantern Court", "Night Market Row", "Grand Food Court",
}

-- Missions rotate: deliver N dishes, earn a coins target,
-- finish with no stumbles.
M.MISSIONS = {
  { type = "dishes", target = 6, text = "Deliver 6 dishes" },
  { type = "score", target = 1600, text = "Earn 1600 coins or more" },
  { type = "nostumble", target = 0, text = "Finish with no stumbles" },
  { type = "dishes", target = 7, text = "Deliver 7 dishes" },
  { type = "score", target = 2400, text = "Earn 2400 coins or more" },
  { type = "nostumble", target = 0, text = "Finish with no stumbles" },
  { type = "dishes", target = 12, text = "Deliver 12 dishes" },
  { type = "score", target = 3200, text = "Earn 3200 coins or more" },
  { type = "nostumble", target = 0, text = "Finish with no stumbles" },
  { type = "dishes", target = 15, text = "Deliver 15 dishes" },
  { type = "score", target = 4000, text = "Earn 4000 coins or more" },
  { type = "dishes", target = 18, text = "Deliver 18 dishes" },
}

-- Star thresholds by coins. Set from the autoplay sweep scores at
-- roughly 55% / 75% / 92% of the bot score for each level (see
-- verify/sweep_results.json). Placeholder values here are replaced
-- after the first sweep run.
M.STARS = {
  { 1125, 1535, 1880 }, { 1425, 1945, 2385 }, { 1460, 1990, 2440 },
  { 1940, 2645, 3245 }, { 2420, 3300, 4050 }, { 2330, 3180, 3900 },
  { 2385, 3250, 3990 }, { 2940, 4005, 4915 }, { 3150, 4295, 5265 },
  { 3820, 5205, 6385 }, { 4085, 5570, 6830 }, { 3890, 5305, 6505 },
}

-- Debt targets: the coins you must earn by the end of the court to
-- pay the tab. Placeholder values, retuned after the first sweep
-- (bot scores set the scale; debt stays well under the bot score so
-- a clean run wins, while a sloppy run falls short).
M.DEBTS = {
  1400, 1600, 1800, 2100, 2400, 2700,
  3000, 3300, 3600, 3900, 4200, 4500,
}

-- Per-level ramp: court length (m), base speed (m/s), coin spacing
-- (m), dish spacing (m), spill spacing (m), obstacle spacing (m),
-- gold coin chance, high coin chance.
M.RAMP = {
  { target = 400, speed = 16.0, cspace = 19, dspace = 38, sspace = 55, ospace = 30, gold = 0.18, high = 0.25 },
  { target = 455, speed = 16.5, cspace = 19, dspace = 37, sspace = 53, ospace = 29, gold = 0.18, high = 0.28 },
  { target = 510, speed = 17.0, cspace = 18, dspace = 36, sspace = 51, ospace = 28, gold = 0.20, high = 0.30 },
  { target = 565, speed = 17.5, cspace = 18, dspace = 35, sspace = 49, ospace = 27, gold = 0.20, high = 0.30 },
  { target = 620, speed = 18.0, cspace = 18, dspace = 34, sspace = 47, ospace = 26, gold = 0.22, high = 0.32 },
  { target = 675, speed = 18.5, cspace = 17, dspace = 33, sspace = 45, ospace = 25, gold = 0.22, high = 0.32 },
  { target = 730, speed = 19.0, cspace = 17, dspace = 32, sspace = 43, ospace = 24, gold = 0.24, high = 0.34 },
  { target = 785, speed = 19.5, cspace = 17, dspace = 32, sspace = 41, ospace = 24, gold = 0.24, high = 0.34 },
  { target = 840, speed = 20.0, cspace = 16, dspace = 31, sspace = 39, ospace = 23, gold = 0.25, high = 0.36 },
  { target = 895, speed = 20.5, cspace = 16, dspace = 31, sspace = 38, ospace = 22, gold = 0.25, high = 0.36 },
  { target = 950, speed = 21.0, cspace = 16, dspace = 30, sspace = 37, ospace = 22, gold = 0.26, high = 0.38 },
  { target = 1005, speed = 21.5, cspace = 15, dspace = 30, sspace = 36, ospace = 21, gold = 0.26, high = 0.38 },
}

local OB_TYPES = { "chair_leg", "tray", "counter" }
local DISH_TYPES = { "kebab", "noodle" }

-- Deterministic spawn schedule for a level, seeded by level number
-- so every replay (and every sweep run) sees the same court.
-- A local LCG is used (not math.random) so the schedule is identical
-- on every device and every run.
local function build_entities(n, r)
  local seed = (n * 2654435761) % 4294967296
  local function rnd()
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  end
  local ents = {}
  -- Coins first, spaced along the court from 25m in.
  local d = 25
  while d < r.target - 15 do
    local lane = 1 + math.floor(rnd() * 3)
    local gold = rnd() < r.gold
    local high = rnd() < r.high
    ents[#ents + 1] = {
      kind = "coin", dist = d, lane = lane,
      gold = gold, high = high,
      value = gold and 150 or 50,
    }
    d = d + r.cspace * (0.8 + rnd() * 0.5)
  end
  -- Dishes, kept at least 6m from any coin in the same lane so a
  -- dish grab never forces a missed coin, and never on a high coin.
  d = 40
  while d < r.target - 10 do
    local lane = 1 + math.floor(rnd() * 3)
    local ok = true
    for _, e in ipairs(ents) do
      if e.kind == "coin" and e.lane == lane
          and math.abs(e.dist - d) < 6 then
        ok = false
        break
      end
    end
    if ok then
      ents[#ents + 1] = {
        kind = "dish", dist = d, lane = lane,
        dish = DISH_TYPES[1 + math.floor(rnd() * #DISH_TYPES)],
        value = 100,
      }
    end
    d = d + r.dspace * (0.8 + rnd() * 0.5)
  end
  -- Spills: slow the cart but hide coins inside. Kept at least 10m
  -- from any hard obstacle placed later in the same lane (checked
  -- below), and at least 8m from coins/dishes in the same lane so
  -- the slow never forces a missed grab.
  d = 60
  while d < r.target - 10 do
    local lane = 1 + math.floor(rnd() * 3)
    local ok = true
    for _, e in ipairs(ents) do
      if (e.kind == "coin" or e.kind == "dish") and e.lane == lane
          and math.abs(e.dist - d) < 8 then
        ok = false
        break
      end
    end
    if ok then
      ents[#ents + 1] = { kind = "spill", dist = d, lane = lane }
    end
    d = d + r.sspace * (0.8 + rnd() * 0.5)
  end
  -- Hard obstacles, kept at least 8m from any coin or dish in the
  -- same lane so a grab never forces a stumble, at least 12m from
  -- any spill in the same lane so a spill slow never forces a
  -- stumble, and at least one lane free at every obstacle distance
  -- (single obstacles only, never walls).
  d = 45
  while d < r.target - 10 do
    local lane = 1 + math.floor(rnd() * 3)
    local ok = true
    for _, e in ipairs(ents) do
      if e.lane == lane and math.abs(e.dist - d) < 8
          and (e.kind == "coin" or e.kind == "dish") then
        ok = false
        break
      end
      if e.kind == "spill" and e.lane == lane
          and math.abs(e.dist - d) < 12 then
        ok = false
        break
      end
    end
    if ok then
      ents[#ents + 1] = {
        kind = "ob", dist = d, lane = lane,
        otype = OB_TYPES[1 + math.floor(rnd() * #OB_TYPES)],
      }
    end
    d = d + r.ospace * (0.8 + rnd() * 0.5)
  end
  -- Sort by distance so the model can sweep them in order.
  table.sort(ents, function(a, b) return a.dist < b.dist end)
  return ents
end

function M.level_def(n)
  local r = M.RAMP[n]
  return {
    number = n,
    name = M.COURT_NAMES[n],
    target = r.target,
    speed = r.speed,
    debt = M.DEBTS[n],
    entities = build_entities(n, r),
    mission = M.MISSIONS[n],
    stars = M.STARS[n],
  }
end

M.LEVELS = {}
for i = 1, 12 do M.LEVELS[i] = M.level_def(i) end

-- Endless: courts keep coming. Wave k is a 300m + 20m*k court,
-- spacing tightens, debt grows. 3 stumbles end the run.
function M.endless_def(wave)
  local target = 300 + wave * 20
  local r = {
    target = target,
    speed = math.min(24, 17 + wave * 0.6),
    cspace = math.max(14, 19 - wave * 0.4),
    dspace = math.max(28, 38 - wave * 0.8),
    sspace = math.max(34, 52 - wave * 1.0),
    ospace = math.max(19, 28 - wave * 0.7),
    gold = 0.22,
    high = 0.32,
  }
  local debt = 600 + wave * 150
  local mission = { type = "dishes", target = 6 + wave,
    text = "Deliver " .. (6 + wave) .. " dishes" }
  if wave % 3 == 0 then
    mission = { type = "score", target = debt,
      text = "Earn " .. debt .. " coins or more" }
  elseif wave % 3 == 2 then
    mission = { type = "nostumble", target = 0,
      text = "Finish with no stumbles" }
  end
  return {
    number = wave,
    name = M.COURT_NAMES[((wave - 1) % #M.COURT_NAMES) + 1],
    target = target,
    speed = r.speed,
    debt = debt,
    entities = build_entities(100 + wave, r),
    mission = mission,
    stars = { 600, 900, 1200 },
    endless = true,
  }
end

return M
