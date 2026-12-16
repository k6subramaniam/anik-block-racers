import test from 'node:test'
import assert from 'node:assert/strict'
import {
  challengeFromSearch, dailyChallenge, initialShowdown, makeArena, makeChallengeUrl,
  newChallenge, resultFor, ROUND_TICKS, stepShowdown, validChallenge, waveChallenge,
} from '../showdown/rules.js'
import { comboRemaining, nextGoal, targetCue } from '../showdown/waves.js'
import { bestMoment, createReplay, recordReplay, snapshot } from '../showdown/replay.js'
import { validResult } from '../showdown/storage.js'

const code = 'sw1-c12345678'
const arena = makeArena(code)
function advance(s, ticks, input = {}) {
  const layout = makeArena(s.code)
  for(let n=0;n<ticks;n++) s = stepShowdown(s, input, layout)
  return s
}

// Arrange a clean frontal contact, without bypassing the collision or scoring rules.
function hit(state, index, speed = 20, boostTimer = 0) {
  return stepShowdown({
    ...state,
    player:{...initialShowdown(code).player,speed,boostTimer},
    bots:state.bots.map((n,i) => i===index
      ? {...n,x:0,z:31.6,homeX:0,homeZ:31.6,orbit:0,hitCooldown:0,respawn:0}
      : {...n,respawn:90}),
  }, {forward:true}, arena)
}

test('Waves links round-trip without changing the daily or remix families',()=>{
  const day = '2026-12-15T17:50:00Z'
  const waves = waveChallenge(day)
  assert.match(waves,/^sw1-c[0-9a-f]{8}$/)
  assert.equal(waveChallenge('2026-12-15T23:59:59Z'),waves)
  assert.notEqual(waveChallenge('2026-12-16T00:00:00Z'),waves)
  for(const invalid of ['sw1-d20261215','sw1-c00000','sw2-c00000000']) assert.equal(validChallenge(invalid),false)
  const link = makeChallengeUrl('https://example.org/game?old#hash', waves, 900)
  assert.deepEqual(challengeFromSearch(new URL(link).search), {code:waves,target:900,invalid:false,invited:true})
  assert.equal(dailyChallenge(day),'sd2-d20261215')
  for(const old of ['sd1-d20261215',dailyChallenge(day),newChallenge(123)]) {
    const s = advance(initialShowdown(old),2401)
    assert.equal(s.wave,undefined)
    assert.ok(s.bots.every(n=>n.maxHp===65 && !n.gold && !n.boss))
  }
})

test('pre-held gas gets the first warm-up smash across all four weather offsets',()=>{
  const weather = new Set()
  for(let n=0;n<8;n++) {
    const seed = 'sw1-c'+String(n).padStart(8,'0')
    weather.add(makeArena(seed).weatherOffset)
    const s = advance(initialShowdown(seed),120,{forward:true})
    assert.equal(s.smashes,1)
    assert.equal(s.score,200)
  }
  assert.equal(weather.size,4)
})

test('three distinct 20-second waves finish at 60 seconds with no idle points',()=>{
  let s = advance(initialShowdown(code),1200)
  assert.equal(s.wave,1)
  s = stepShowdown(s,{},arena)
  assert.equal(s.wave,2)
  assert.equal(s.events[0].kind,'wave')
  assert.equal(s.bots.filter(n=>n.gold).length,7)
  assert.equal(s.bots.some(n=>n.boss),false)
  s = advance(s,1199)
  assert.equal(s.wave,2)
  s = stepShowdown(s,{},arena)
  assert.equal(s.wave,3)
  assert.equal(s.bots.filter(n=>n.boss).length,1)
  assert.equal(targetCue(s,arena).kind,'Boss')
  s = advance(s,1199)
  assert.equal(s.score,0)
  assert.equal(s.ticks,ROUND_TICKS)
  const result = resultFor(s)
  assert.ok(validResult(result))
  assert.equal(result.bossDefeated,false)
  assert.equal(result.goldSmashes,0)
  assert.match(nextGoal(result),/speed/)
})

test('gold bot bonus, combo refresh, hit exclusion and expiry use simulation time',()=>{
  const gold = stepShowdown({...initialShowdown(code),ticks:1200},{},arena)
  const first = hit(gold,3)
  assert.equal(first.score,500)
  assert.equal(first.goldSmashes,1)
  assert.equal(comboRemaining(first),300)
  const glance = hit(first,1,8)
  assert.equal(glance.events[0].kind,'hit')
  assert.equal(comboRemaining(glance),299)
  const second = hit(glance,4)
  assert.equal(second.score,500+20+2*500)
  assert.equal(second.goldSmashes,2)
  assert.equal(comboRemaining(second),300)
  const expired = advance({...second,player:{...second.player,speed:0}},301)
  assert.equal(expired.combo,1)
  assert.equal(comboRemaining(expired),0)
  const driving = advance(initialShowdown(code),270,{forward:true})
  assert.ok(driving.jumps>0 && driving.bestCombo>=2 && comboRemaining(driving)>0)
})

test('boss takes two strong hits or a full turbo hit and stays down in the replay and result',()=>{
  const start = stepShowdown({...initialShowdown(code),ticks:2400},{},arena)
  const first = hit(start,7)
  assert.equal(first.bossDefeated,false)
  assert.equal(first.bots[7].health,60)
  const second = hit(advance(first,60),7)
  assert.equal(second.bossDefeated,true)
  assert.equal(second.score,20+1500)
  const turbo = hit(start,7,29,1)
  assert.equal(turbo.score,1500)
  assert.equal(snapshot(turbo).bots[7].boss,true)
  const replay = createReplay()
  recordReplay(replay,turbo)
  const finished = advance(turbo,ROUND_TICKS-turbo.ticks)
  recordReplay(replay,finished)
  assert.equal(bestMoment(replay).label,'BOSS DEFEATED')
  assert.equal(finished.bots[7].health,0)
  assert.equal(resultFor(finished).bossDefeated,true)
})

test('target cue rotates with the kart, skips respawns and points up ramps only on approach',()=>{
  const s = initialShowdown(code)
  const bot = {...s.bots[0],x:10,z:33}
  s.bots = [bot]
  const flat = {ramps:[]}
  assert.equal(targetCue(s,flat).angle,Math.PI/2)
  s.player.yaw = -Math.PI/2
  assert.ok(Math.abs(targetCue(s,flat).angle)<1e-8)
  bot.respawn = 1
  assert.equal(targetCue(s,flat),null)
  s.player.yaw = 0
  assert.equal(targetCue(s,arena).kind,'Ramp')
  s.player.yaw = Math.PI
  assert.equal(targetCue(s,arena),null)
})
