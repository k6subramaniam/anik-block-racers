import assert from 'node:assert/strict'
import test from 'node:test'
import {recoveryPose} from '../game/recovery.js'
import {advanceKart, initialRaceState} from '../game/simulation.js'
import {trackPoint, CHECKPOINT_1_INDEX, CHECKPOINT_2_INDEX, FINISH_INDEX, GRID_LANES} from '../game/track.js'
import {playerProgress} from '../game/standings.js'
import {makeNpcs} from '../game/npcAI.js'
import {stepBattle, initialBattle} from '../battle/rules.js'
import {loadRaceBest, recordResult} from '../game/records.js'
import {ghostAt, packGhost, unpackGhost} from '../game/ghost.js'
import {grandPrixShareUrl, readGrandPrixChallenge} from '../game/shareResult.js'

test('recovery cannot convert an old safe point into a false lead after CP2',()=>{
  const p={...initialRaceState(),...trackPoint(105),checkpoint:2}
  const state={...initialBattle(),respawn:.01,lastSafe:trackPoint(33)}
  const result=stepBattle(state,p,[],.05)
  assert.equal(result.player.checkpoint,2)
  assert.ok(playerProgress(result.player)<=playerProgress(p))
  assert.ok(playerProgress(p)-playerProgress(result.player)<7)
  assert.ok(playerProgress({...p,...trackPoint(33)})<=playerProgress(p))
})

test('recovery stays within the current sector on both sides of every gate',()=>{
  for (const [gate,previous] of [[CHECKPOINT_1_INDEX,0],[CHECKPOINT_2_INDEX,1],[FINISH_INDEX,2]]) {
    for(const offset of [-2,-1,1,2]) for(const lane of GRID_LANES){
      const cp=offset<0?previous:(previous+1)%3
      const p={...trackPoint(gate+offset,lane),lap:2,checkpoint:cp}
      const pos=recoveryPose(p, [p], [])
      const after=playerProgress({...p,...pos}),before=playerProgress(p)
      assert.ok(after<=before+.001 && after>=before-7,`${gate}/${lane}/${offset}: ${before} -> ${after}`)
      if(offset>0) assert.ok(after>=playerProgress({...p,...trackPoint(gate)})-.001)
    }
  }
})

test('a controlled drift charges a boost, never a straight or stationary tap',()=>{
  let p={...initialRaceState(),...trackPoint(65),speed:14}
  for(let i=0;i<12;i++)p=advanceKart(p,{forward:true,right:true,drift:true},.05)
  assert.equal(p.driftCharge,1)
  assert.ok(p.slip>0)
  const release=advanceKart(p,{forward:true},.05)
  assert.ok(release.speed>p.speed+4)
  assert.ok(release.boostTimer>0)
  assert.equal(release.driftCharge,0)
  assert.equal(advanceKart(initialRaceState(),{drift:true,right:true},.05).driftCharge,0)
  assert.equal(advanceKart({...p,driftCharge:0},{drift:true},.05).driftCharge,0)
})

test('qualifying exchanges one grid slot and keeps all eight karts separate',()=>{
  const start=initialRaceState(true),rivals=makeNpcs('race',1,true)
  assert.ok(playerProgress(start)>playerProgress(initialRaceState()))
  assert.ok(rivals.every(n=>Math.hypot(n.x-start.x,n.z-start.z)>3))
})

test('personal records, fastest ghost and split timings stay with their own rules',()=>{
  const data=new Map(),store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
  const easy={difficulty:'easy',rules:'classic'}, hard={difficulty:'hard',rules:'classic'}
  recordResult({...easy,position:1,time:60,ghost:'A'},store)
  recordResult({...hard,position:2,time:48,ghost:'B'},store)
  recordResult({...hard,position:3,time:47,ghost:'C',splits:[7]},store)
  assert.equal(loadRaceBest(easy,store).ghost,'A')
  assert.equal(loadRaceBest(hard,store).position,2)
  assert.equal(loadRaceBest(hard,store).fastest,47)
  assert.equal(loadRaceBest(hard,store).ghost,'C')
  assert.deepEqual(loadRaceBest(hard,store).splits,[7])
  assert.equal(loadRaceBest({...hard,rules:'battle'},store),null)
  assert.equal(loadRaceBest({...hard,frontRow:true},store),null)
})

test('shared links restore the race, starting row, target, splits and ghost, never Explore',()=>{
  const samples=[{t:0,x:-5,z:6,yaw:3},{t:48,x:5,z:8,yaw:-3}]
  const ghost=packGhost(samples,48)
  assert.ok(ghost.length>0&&ghost.length<=1360)
  const splits=[6,12,16,22,28,32,38,44]
  const url=grandPrixShareUrl('https://example.test/game/?view=world&source=shortcut-explore#old',{time:48,difficulty:'hard',rules:'classic',frontRow:true,ghost,splits})
  assert.ok(url.includes('view=world')&&!url.includes('source='))
  const target=readGrandPrixChallenge(url)
  assert.equal(target.time,48)
  assert.equal(target.frontRow,true)
  assert.equal(target.rules,'classic')
  assert.deepEqual(target.splits,splits)
  const half=ghostAt(target.ghost,24)
  assert.ok(Math.abs(half.x)<=.13)
  assert.ok(Math.cos(half.yaw)<-.98)
  assert.deepEqual(unpackGhost('A'.repeat(5000),48),[])
  assert.equal(readGrandPrixChallenge(url.replace('48000','-1')),null)
  assert.equal(readGrandPrixChallenge(url.replace('hard','__proto__')),null)
})

import {qualifyingTime} from '../game/standings.js'
import {nearestRoad} from '../game/track.js'
import {RACE_ARC, trackAt} from '../game/npcAI.js'
import {recordPose} from '../game/ghost.js'

test('a clean qualifying lap is achievable and a three-lap run creates a challenge trace',()=>{
  const poses=[]
  let kart=initialRaceState()
  for(let tick=0;tick<60*90;tick++){
    recordPose(poses,kart)
    const r=nearestRoad(kart)
    const look=trackAt(RACE_ARC[r.index]+(RACE_ARC[r.index+1]-RACE_ARC[r.index])*r.t+10)
    const angle=Math.atan2(kart.x-look.x,kart.z-look.z)-kart.yaw
    const delta=Math.atan2(Math.sin(angle),Math.cos(angle))
    kart=advanceKart(kart,{forward:true,left:delta>.02,right:delta<-.02},1/60)
    if(kart.event==='finished')break
  }
  recordPose(poses,kart)
  assert.equal(kart.event,'finished')
  assert.equal(kart.splits.length,9)
  assert.ok(kart.splits[2]<=qualifyingTime('hard'))
  const ghost=packGhost(poses,kart.elapsed)
  const target=readGrandPrixChallenge(grandPrixShareUrl('https://example.test/game/',{time:kart.elapsed,splits:kart.splits,ghost,difficulty:'hard'}))
  assert.equal(target.splits.length,8)
  assert.ok(target.ghost.length>200)
  assert.ok(Math.abs(target.time-kart.elapsed)<.001)
})
