-- Little Tab: pure game model. No GUI, no Defold APIs - the GUI
-- and the autoplay bot both drive through this module.
--
-- Side-view auto-runner through an Iranian food court at dusk. You
-- push a tiny bamboo cart; the cart stays at x = 220 and the court
-- scrolls past; 3 lanes at GUI y 430 / 320 / 210. W/S or Up/Down
-- switches lane, Space jumps. The cart is TINY, so the court's
-- everyday mess IS the track: a spilled drink is a lake, a chair
-- leg is a wall, a dropped tray is a ramp.
--
-- Coins float over the lanes (+50, gold +150); dishes (kebab plates,
-- noodle bowls) are worth +100 and count as deliveries. Spilled
-- drinks slow the cart but hide dropped coins inside them (+100):
-- cutting through a spill is risk/reward. Hard obstacles (chair
-- legs, dropped trays, stall counters) stumble the cart if you do
-- not dodge or jump over them: 1 stumble, a brief slowdown, and 3
-- stumbles end the run.
--
-- The race is against a DEBT, not a rival: every delivery earns
-- coins toward the tab you owe the stall owners. Win a level by
-- reaching the end of the court having earned at least the level's
-- debt target. Lose by reaching the end below the target, or by
-- taking 3 stumbles. In endless mode the courts keep coming and 3
-- stumbles end the run.
local levels = require("main.levels")

local M = {}

M.LANES = levels.LANES
M.CAR_X = levels.CAR_X
M.PX_PER_M = levels.PX_PER_M
M.JUMP_TIME = 0.55
M.JUMP_HEIGHT = 95
M.JUMP_CLEAR = 40 -- jump height above which an obstacle is cleared
M.STUMBLE_SLOW_TIME = 1.2
M.STUMBLE_SLOW_MULT = 0.4
M.SPILL_SLOW_TIME = 1.0
M.SPILL_SLOW_MULT = 0.5
M.SPILL_COINS = 100 -- dropped coins hidden inside every spill
M.NEARMISS_ADJ = 15
M.NEARMISS_JUMP = 40
M.LANE_SPEED = 620 -- px/s lane-change speed

function M.new(def)
  local s = {
    def = def,
    endless = def.endless or false,
    dist = 0,
    target = def.target,
    speed = def.speed,
    debt = def.debt,
    lane = 2,
    lane_y = M.LANES[2],
    jump_t = 0,
    jump_h = 0,
    jumping = false,
    coins = 0,
    dishes = 0,
    -- Endless only: stumbles persist across courts (3 stumbles end
    -- the run). The controller passes the running total in def.
    stumbles = def.initial_stumbles or 0,
    near_misses = 0,
    slow_t = 0,
    slow_mult = 1,
    over = false,
    won = false,
    reason = nil,
    mission_ok = false,
    stars = 0,
    time = 0,
    events = {},
    ent_i = 1,
  }
  s.ents = {}
  for i, e in ipairs(def.entities) do
    s.ents[i] = {
      kind = e.kind, dist = e.dist, lane = e.lane,
      gold = e.gold, high = e.high, value = e.value,
      otype = e.otype, dish = e.dish, done = false,
    }
  end
  s.total_dishes = 0
  s.total_coins = 0
  for _, e in ipairs(s.ents) do
    if e.kind == "dish" then s.total_dishes = s.total_dishes + 1 end
    if e.kind == "coin" then s.total_coins = s.total_coins + 1 end
  end
  return s
end

-- Screen x of an entity at the current distance.
function M.screen_x(s, e)
  return M.CAR_X + (e.dist - s.dist) * M.PX_PER_M
end

function M.switch_lane(s, dir)
  if s.over then return end
  local nl = s.lane + dir
  if nl >= 1 and nl <= 3 then
    s.lane = nl
  end
end

function M.jump(s)
  if s.over or s.jumping then return end
  s.jumping = true
  s.jump_t = 0
  s.events[#s.events + 1] = "jump"
end

local function mission_met(s)
  local m = s.def.mission
  if not m then return true end
  if m.type == "score" then return s.coins >= (m.target or 0) end
  if m.type == "dishes" then return s.dishes >= (m.target or 0) end
  if m.type == "nostumble" then return s.stumbles == 0 end
  return true
end

function M.stars_for(s)
  local th = s.def.stars or { 0, 0, 0 }
  if (th[3] or 0) > 0 and s.coins >= th[3] then return 3 end
  if (th[2] or 0) > 0 and s.coins >= th[2] then return 2 end
  return 1
end

local function finish(s, won, reason)
  if s.over then return end
  s.over = true
  s.won = won
  s.reason = reason
  if won then
    s.mission_ok = mission_met(s)
    s.stars = M.stars_for(s)
  end
end

local function check_end(s)
  if s.over then return end
  if s.stumbles >= 3 then
    finish(s, false, "Three stumbles - the cart tips over!")
    return
  end
  if s.dist >= s.target then
    if s.coins >= s.debt then
      finish(s, true, nil)
    else
      finish(s, false,
        "The tab is still short by " ..
        math.floor(s.debt - s.coins) .. " coins.")
    end
  end
end

-- Resolve one entity as it passes the cart (dist crossed).
local function resolve_entity(s, e)
  e.done = true
  if e.kind == "coin" then
    if e.lane == s.lane and (not e.high or s.jump_h >= 45) then
      s.coins = s.coins + e.value
      s.events[#s.events + 1] = e.gold and "gold" or "pop"
    else
      s.events[#s.events + 1] = "missed"
    end
    return
  end
  if e.kind == "dish" then
    if e.lane == s.lane and s.jump_h < M.JUMP_CLEAR then
      -- Dishes sit on the court floor: jumping over one misses it.
      s.coins = s.coins + e.value
      s.dishes = s.dishes + 1
      s.events[#s.events + 1] = "dish"
    else
      s.events[#s.events + 1] = "missed"
    end
    return
  end
  if e.kind == "spill" then
    if e.lane == s.lane then
      if s.jump_h >= M.JUMP_CLEAR then
        -- Jumped clean over the spill: no slow, no hidden coins.
        s.events[#s.events + 1] = "spilljump"
      else
        -- Cutting through the spill: it slows the cart, but the
        -- dropped coins hidden inside are yours.
        s.coins = s.coins + M.SPILL_COINS
        s.slow_t = M.SPILL_SLOW_TIME
        s.slow_mult = M.SPILL_SLOW_MULT
        s.events[#s.events + 1] = "splash"
      end
    end
    return
  end
  -- Hard obstacle (chair leg, dropped tray, stall counter).
  if e.lane == s.lane then
    if s.jump_h >= M.JUMP_CLEAR then
      s.coins = s.coins + M.NEARMISS_JUMP
      s.near_misses = s.near_misses + 1
      s.events[#s.events + 1] = "stylish"
    else
      s.stumbles = s.stumbles + 1
      s.slow_t = M.STUMBLE_SLOW_TIME
      s.slow_mult = M.STUMBLE_SLOW_MULT
      s.events[#s.events + 1] = "crash"
      check_end(s)
    end
  elseif math.abs(e.lane - s.lane) == 1 then
    s.coins = s.coins + M.NEARMISS_ADJ
    s.near_misses = s.near_misses + 1
    s.events[#s.events + 1] = "nearmiss"
  end
end

-- Autoplay bot (verification aid): steer to the lane with the
-- nearest coin or dish, jump when a hard obstacle is directly ahead
-- and close, prefer near-miss lines when safe, and cut through a
-- spill only when it hides coins (every spill does).
function M.bot_act(s)
  if s.over then return nil end
  local ahead = nil
  local ahead_d = nil
  for i = s.ent_i, #s.ents do
    local e = s.ents[i]
    if not e.done then
      local d = e.dist - s.dist
      if d < 0 then
        -- Entity already passed without resolution (should not
        -- happen, but resolve it now rather than strand the bot).
        resolve_entity(s, e)
        s.ent_i = i + 1
      else
        ahead = e
        ahead_d = d
        break
      end
    else
      s.ent_i = i + 1
    end
  end
  if not ahead then return nil end
  -- Nearest hard obstacle in our lane.
  local ob = nil
  local ob_d = nil
  for i = s.ent_i, #s.ents do
    local e = s.ents[i]
    if not e.done and e.kind == "ob" and e.lane == s.lane then
      local d = e.dist - s.dist
      if d >= 0 and (not ob_d or d < ob_d) then
        ob, ob_d = e, d
      end
      break
    end
  end
  -- Jump over a close hard obstacle in our lane when there is no
  -- collectible pulling us elsewhere first.
  if ob and ob_d < 6.5 and not s.jumping then
    M.jump(s)
    return nil
  end
  if ob and ob_d < 16 then
    -- Look for a free lane with a collectible in it; otherwise any
    -- free lane. A lane is free if no hard obstacle sits within 12m
    -- of the obstacle's distance in that lane.
    local best_lane = nil
    local best_score = nil
    for lane = 1, 3 do
      local blocked = false
      for i = s.ent_i, #s.ents do
        local e = s.ents[i]
        if not e.done and e.kind == "ob" and e.lane == lane
            and math.abs(e.dist - ob.dist) < 12 then
          blocked = true
          break
        end
      end
      if not blocked then
        local score = 0
        for i = s.ent_i, #s.ents do
          local e = s.ents[i]
          if not e.done and e.lane == lane and e.dist - s.dist < 40 then
            if e.kind == "coin" then score = score + (e.gold and 3 or 1)
            elseif e.kind == "dish" then score = score + 2
            elseif e.kind == "spill" then score = score + 2 end
          end
        end
        if lane == s.lane then score = score - 0.5 end
        if not best_score or score > best_score then
          best_lane, best_score = lane, score
        end
      end
    end
    if best_lane and best_lane ~= s.lane then
      -- Lane numbers grow downward (lane 1 is the top lane), so
      -- moving to a higher-numbered lane is dir +1.
      M.switch_lane(s, best_lane > s.lane and 1 or -1)
      return nil
    end
    -- No free lane: stay and jump at the last moment (handled above).
    return nil
  end
  -- No close obstacle: chase the nearest collectible (coin, dish,
  -- or a spill with hidden coins).
  local tgt = nil
  local tgt_d = nil
  for i = s.ent_i, #s.ents do
    local e = s.ents[i]
    if not e.done and (e.kind == "coin" or e.kind == "dish"
        or e.kind == "spill") then
      local d = e.dist - s.dist
      if d >= 0 and (not tgt_d or d < tgt_d) then
        tgt, tgt_d = e, d
      end
      break
    end
  end
  if tgt then
    if tgt.lane ~= s.lane then
      -- Only switch if no hard obstacle in the target lane within 14m.
      local blocked = false
      for i = s.ent_i, #s.ents do
        local e = s.ents[i]
        if not e.done and e.kind == "ob" and e.lane == tgt.lane
            and e.dist - s.dist >= 0 and e.dist - s.dist < 14 then
          blocked = true
          break
        end
      end
      if not blocked then
        -- Lane numbers grow downward (lane 1 is the top lane), so
        -- moving to a higher-numbered lane is dir +1.
        M.switch_lane(s, tgt.lane > s.lane and 1 or -1)
      end
    elseif tgt.kind == "coin" and tgt.high and tgt_d < 7 and not s.jumping then
      M.jump(s)
    end
  end
  return nil
end

function M.update(s, dt)
  if s.over then return end
  s.time = s.time + dt
  -- Slowdown (stumble or spill).
  local mult = 1
  if s.slow_t > 0 then
    s.slow_t = s.slow_t - dt
    mult = s.slow_mult
  end
  s.dist = s.dist + s.speed * mult * dt
  -- Lane movement (smooth).
  local target_y = M.LANES[s.lane]
  local dy = target_y - s.lane_y
  local step = M.LANE_SPEED * dt
  if math.abs(dy) <= step then
    s.lane_y = target_y
  else
    s.lane_y = s.lane_y + (dy > 0 and step or -step)
  end
  -- Jump arc.
  if s.jumping then
    s.jump_t = s.jump_t + dt
    if s.jump_t >= M.JUMP_TIME then
      s.jumping = false
      s.jump_t = 0
      s.jump_h = 0
    else
      s.jump_h = math.sin(math.pi * s.jump_t / M.JUMP_TIME) * M.JUMP_HEIGHT
    end
  end
  -- Resolve entities as they pass the cart.
  while s.ent_i <= #s.ents do
    local e = s.ents[s.ent_i]
    if e.done then
      s.ent_i = s.ent_i + 1
    elseif e.dist <= s.dist then
      resolve_entity(s, e)
      s.ent_i = s.ent_i + 1
      if s.over then return end
    else
      break
    end
  end
  check_end(s)
end

return M
