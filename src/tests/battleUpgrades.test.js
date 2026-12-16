import test from 'node:test'
import assert from 'node:assert/strict'
import {createBattle,stepBattle,integrateActor,advanceRaceProgress} from '../battle/simulation.js'
import {BATTLE_TRACKS,battleTrack,atDistance,registerBuiltTrack} from '../battle/tracks.js'
import {fastLine,stepFastLine} from '../battle/fastLine.js'
import {applyDrift,racingLine,restoreDirection} from '../battle/handling.js'
import {newBlueprint,blueprintSpec,editPoint,validateBlueprint,draftIssue,saveBlueprint,readBlueprints} from '../studio/builder.js'
import {recordBattleResult,readTimes,topTimes} from '../studio/leaderboards.js'
import {createRaceReplay,recordRaceReplay,sampleRaceReplay,replayRange,MAX_REPLAY_FRAMES} from '../studio/replay.js'

function local(){
 const map=new Map()
 return {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}
}
test('repair restores up to 40 against actual upgraded capacity',()=>{
 const {x,y,z}=battleTrack('blast').repairs[0]
 for(const [hp,expected] of [[91,131],[110,145],[144,145],[145,145]]){
  const race=createBattle('blast',{garage:{version:4,upgrades:{armor:3}}})
  Object.assign(race.actors[0],{x,y,z,hp})
  const next=stepBattle(race)
  assert.equal(next.actors[0].hp,expected)
  assert.equal(next.events.find(e=>e.kind==='repair')?.amount||0,expected-hp)
 }
})
test('a bad drag can be corrected and saved without resetting the design',()=>{
 const draft=newBlueprint(),[x,z]=draft.points[1],storage=local()
 const invalid=editPoint(draft,0,{0:x-6,1:z})
 assert.deepEqual(draftIssue(invalid).points,[0,1])
 assert.equal(saveBlueprint(invalid,storage),false)
 const fixed=editPoint(invalid,0,{0:draft.points[0][0],1:draft.points[0][1]})
 assert.deepEqual(validateBlueprint(fixed),draft)
 for(let i=0;i<13;i++)assert.ok(saveBlueprint({...fixed,name:'Circuit '+i},storage))
 const list=readBlueprints(storage)
 assert.equal(list.length,12)
 assert.equal(list[0].name,'Circuit 12')
 assert.equal(list.at(-1).name,'Circuit 1')
})
test('records only compete with matching custom geometry, rules, weather and lap count',()=>{
 const storage=local(),draft=newBlueprint()
 registerBuiltTrack(blueprintSpec(draft))
 const race=createBattle('custom',{assisted:false,difficulty:'hard'})
 race.actors[0].finished=true
 race.actors[0].finishTick=1010
 assert.ok(recordBattleResult(race,'one',storage).personalBest)
 race.actors[0].finishTick=1100
 assert.equal(recordBattleResult(race,'two',storage).personalBest,false)
 for(const [key,val] of Object.entries({assisted:true,laps:1,weatherMode:'rain',difficulty:'easy',design:blueprintSpec({...draft,width:17}).design})){
  assert.ok(recordBattleResult({...race,[key]:val},key,storage).personalBest)
 }
 assert.equal(topTimes('custom',race.laps,race.weatherMode,storage,race).length,2)
 assert.equal(blueprintSpec({...draft,name:'RENAMED'}).design,race.design)
 assert.equal(recordBattleResult({...race,remoteActive:true},'friend',storage).saved,false)
 assert.equal(recordBattleResult(race,'no-storage',null).saved,false)
 assert.equal(readTimes(storage).length,7)
})
test('a clean drift releases one short boost, wall scrapes and straight driving do not',()=>{
 for(const [steer,hit,expected] of [[1,false,1],[1,true,0],[0,false,0]]){
  const kart=createBattle().actors[0]
  kart.speed=20
  for(let i=0;i<38;i++)applyDrift(kart,{drift:true},steer,1,hit,1/60)
  applyDrift(kart,{},0,1,false,1/60)
  applyDrift(kart,{},0,1,false,1/60)
  assert.equal(kart.driftBoosts,expected)
  assert.equal(kart.turbo>0,expected===1)
 }
})
test('wrong way recovery preserves gates and cannot heal damage',()=>{
 const track=battleTrack('blast'),kart={...createBattle().actors[0],...atDistance(track,90),hp:33,passed:2,nextGate:3,safeS:110,speed:11}
 kart.yaw+=Math.PI
 let driver=kart
 for(let i=0;i<182;i++)driver=restoreDirection(driver,track,1/60)
 assert.equal(driver.recoveries,1)
 assert.equal(driver.passed,2);assert.equal(driver.nextGate,3);assert.equal(driver.hp,33)
 assert.ok(Math.abs(driver.s-110)<1e-6)
})
test('standard barriers cost speed and private races enforce the same class',()=>{
 const track=battleTrack('blast'),center=atDistance(track,50,track.width/2-.96)
 const kart={...createBattle().actors[0],...center,speed:20,yaw:center.yaw-Math.PI/2,slipX:-center.dz*20,slipZ:center.dx*20}
 const assisted=integrateActor(kart,{forward:true},track),standard=integrateActor({...kart,assisted:false},{forward:true},track)
 assert.ok(standard.wallHits>0&&standard.speed<assisted.speed)
 const friends=createBattle('blast',{multiplayer:true,difficulty:'hard',assisted:true})
 assert.equal(friends.actors[0].assisted,friends.actors[1].assisted)
 assert.equal(friends.difficulty,'normal')
 assert.ok(createBattle('blast',{difficulty:'easy'}).actors[2].topSpeed<createBattle('blast',{difficulty:'hard'}).actors[2].topSpeed)
 const active=friends.powerups[0]
 assert.equal(racingLine(friends.actors[2],track,friends,{s:active.s-4}),active.lane)
})
test('a jump across a gate counts on its original deck',()=>{
 const track=battleTrack('skybridge'),gate=track.gates[1]
 const before=atDistance(track,gate.s-1),end=atDistance(track,gate.s+1)
 const kart={...createBattle('skybridge').actors[0],...end,y:end.y+4,air:{lift:4}}
 assert.equal(advanceRaceProgress(kart,before,track,1).passed,1)
 assert.equal(advanceRaceProgress({...kart,y:end.y+24},before,track,1).passed,0)
})
test('the best play survives ring buffer expiry and replay also offers the finish',()=>{
 const replay=createRaceReplay(),race=createBattle()
 for(let tick=1;tick<=2000;tick++){
  race.tick=tick;race.actors[1].x=tick/60
  race.events=tick===161?[{kind:'stunt-land',actor:'bolt',points:500}]:
   tick===1800?[{kind:'crash',actor:'bolt'}]:tick===1600?[{kind:'stunt-land',actor:'player',points:9999}]:[]
  recordRaceReplay(replay,race,1)
 }
 assert.ok(replay.frames.length<=MAX_REPLAY_FRAMES&&replay.best.frames.length<=50)
 assert.ok(replayRange(replay).end<300)
 assert.ok(replayRange(replay,true).end>1900)
 assert.equal(sampleRaceReplay(replay,161).actors[1].x,161/60)
})
test('replay recognizes a close overtake on a matching sector',()=>{
 const replay=createRaceReplay(),race=createBattle()
 race.tick=200
 recordRaceReplay(replay,race)
 race.tick+=5
 race.actors[0].s=5
 recordRaceReplay(replay,race)
 assert.equal(replayRange(replay).label,'OVERTAKE')
})

test('gold line rewards both gates in order on every circuit, never skips race checkpoints',()=>{
 for(const {id} of BATTLE_TRACKS){
   const t=battleTrack(id),line=fastLine(t)
   function attempt({start=line.entry.s-1,passed=7,speed=19,offset=0,fastLap=0}={}){
     let a={...createBattle(id).actors[0],speed,passed,fastLap,nextGate:0,...atDistance(t,start,line.lane+offset)}
     for(let i=1;a.s<line.exit.s+1;i++){
       const prev=a
       a={...prev,...atDistance(t,start+i*speed/60,line.lane+offset)}
       stepFastLine(a,prev,t,i)
     }
     assert.equal(a.passed,passed)
     assert.equal(a.nextGate,0)
     assert.equal(a.lap,1)
     return a
   }
   assert.ok(attempt().turbo>1,id)
   for(const input of [{start:line.entry.s+4},{passed:6},{speed:6},{offset:-4},{fastLap:1}]){
     assert.equal(attempt(input).turbo,0,id)
   }
 }
})
