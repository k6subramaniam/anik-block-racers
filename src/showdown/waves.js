// The new challenge family shares its own seed. Existing sd1 and sd2 runs never
// enter the wave rules, so a shared classic score is still reproducible.
export const WAVE_LENGTH = 1200
export const COMBO_TICKS = 300
export const BOSS_HP = 160
export const isWaves = code => /^sw1-c[0-9a-f]{8}$/.test(code)
export const waveAt = ticks => Math.min(3, 1 + Math.floor(Math.max(0, ticks - 1) / WAVE_LENGTH))
export const waveNames = ['Warm up', 'Gold rush', 'Boss fight']

export function waveBots(bots, wave) {
  return bots.map(bot => {
    const boss = wave === 3 && bot.index === 7
    const gold = wave >= 2 && [0, 3, 4, 6, 10, 13, 14].includes(bot.index)
    const maxHp = boss ? BOSS_HP : 65
    return {
      ...bot, boss, gold, health:maxHp, maxHp, hitCooldown:0, burst:0, respawn:0,
      rate:boss ? .55 : gold ? bot.baseRate * 1.8 : bot.baseRate,
      orbit:boss ? 4 : bot.index===0 ? .55 : bot.orbit,
    }
  })
}

// Mark a reachable target. A ramp only qualifies from its low end, and the
// pointer follows the target from the driver's perspective, even behind them.
export function targetCue(state, arena) {
  const p = state.player, sin = Math.sin(p.yaw), cos = Math.cos(p.yaw)
  let best = null
  function consider(target, kind, weight, y) {
    const dx = target.x - p.x, dz = target.z - p.z
    const distance = Math.hypot(dx, dz)
    const forward = -sin * dx - cos * dz
    const angle = Math.atan2(cos * dx - sin * dz, forward)
    const cost = (distance + Math.abs(angle) * 13) * weight
    if (!best || cost < best.cost) {
      best = {id:target.id, kind, x:target.x, z:target.z, y, angle, distance:Math.round(distance), cost}
    }
  }
  for (const bot of state.bots) {
    if (bot.health === 0 || bot.respawn > 0 || (bot.hitCooldown > 0 && !bot.boss)) continue
    if (bot.boss) consider(bot, 'Boss', 0, 7.8)
    else if (bot.gold) consider(bot, 'Gold', .48, 4.5)
    else consider(bot, 'Bot', 1, 3.7)
  }
  if (p.grounded) for (const ramp of arena.ramps) {
    const sx = Math.sin(ramp.yaw), cz = Math.cos(ramp.yaw)
    const dx = p.x - ramp.x, dz = p.z - ramp.z
    if (dx*sx + dz*cz < ramp.length/2 || sin*sx + cos*cz < .6) continue
    if (Math.abs(dx*cz - dz*sx) > ramp.width) continue
    consider(ramp, 'Ramp', 1, ramp.height + 1.4)
  }
  return best
}

export function comboRemaining(state) {
  return Math.min(COMBO_TICKS, Math.max(0, state.comboUntil - state.ticks))
}

export function nextGoal(result) {
  if (!result.smashes) return 'Line up a robot and hit it head-on at speed. Blue pads give you a turbo boost.'
  if (isWaves(result.code) && !result.bossDefeated) return 'Beat the boss with two fast hits or one full-speed turbo hit.'
  if (!result.jumps) return 'Drive up the low end of an orange ramp to score a landing.'
  if (result.bestCombo < 5) return `Reach a ${result.bestCombo+1}× combo. Smash or land again within five seconds.`
  return `Keep the chain going and aim for ${(Math.floor(result.score/500)*500+500).toLocaleString()} points.`
}
