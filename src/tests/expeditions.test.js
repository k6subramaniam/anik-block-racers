import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceExplore,fastTravel,initialExploreState,LANDMARK_OBSTACLES,ZONES} from '../game/openWorld.js'
import {advanceExpedition,beginMission,MISSIONS,TREASURES} from '../game/expeditions.js'
import {loadPassport,savePassport,resetPassport,PASSPORT_KEY} from '../game/passport.js'
import {advanceVillagers,makeVillagers,talkToVillager} from '../game/villagerAI.js'
import {nextTarget} from '../game/exploreGuide.js'
import {VOXEL_TREE_COLLIDERS} from '../game/voxelStyle.js'
import {roadDistance} from '../game/frontier.js'
import {waterAt} from '../game/water.js'

const obstacles=[...LANDMARK_OBSTACLES,...VOXEL_TREE_COLLIDERS]
function storage(){
  const store=new Map()
  return {getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
}
function finish(previous,route,seconds){
  let s=advanceExpedition(beginMission(previous,route.id),{forward:true})
  for(const [i,p] of route.gates.entries()){
    const target=nextTarget(s,s.visited,s.collected,s.mission)
    assert.equal(target.kind,'mission')
    assert.equal(target.x,p.x)
    assert.equal(target.z,p.z)
    s=advanceExpedition({...s,...p,elapsed:s.mission.start+seconds*(i+1)/route.gates.length},{forward:true})
  }
  return s
}

test('every travel point leaves the player facing an unclaimed relic, outside pickup range',()=>{
  for(const {id} of ZONES){
    let s=fastTravel(initialExploreState(),id)
    for(let i=0;i<30;i++)s=advanceExplore(s,{},1/60,obstacles)
    assert.deepEqual(s.visited,[id])
    assert.deepEqual(s.collected,[])
    assert.equal(nextTarget(s,s.visited).id,'relic-'+id)
    for(let i=0;i<210&&!s.collected.length;i++)s=advanceExplore(s,{forward:true},1/60,obstacles)
    assert.deepEqual(s.collected,['relic-'+id])
    assert.equal(s.coins,5)
    assert.equal(nextTarget(s,s.visited,s.collected).kind,'district')
  }
})

test('each route has a clear driving line through every gate and supports bronze to gold replays',()=>{
  assert.deepEqual(new Set(MISSIONS.map(m=>m.id)),new Set(ZONES.map(z=>z.id)))
  for(const route of MISSIONS){
    let prev=route.start
    for(const gate of route.gates){
      const road={a:[prev.x,prev.z],b:[gate.x,gate.z]}
      assert.ok(!waterAt(gate))
      assert.ok(obstacles.every(o=>roadDistance(o.x,o.z,road)>o.radius+1.35),route.name)
      prev=gate
    }
    const first=finish(initialExploreState(),route,route.silver+40)
    assert.equal(first.missionResult.medal,'bronze')
    assert.equal(first.coins,20)
    const silver=finish(first,route,route.silver)
    assert.equal(silver.missionResult.medal,'silver')
    const gold=finish(silver,route,route.gold)
    assert.equal(gold.missionResult.medal,'gold')
    assert.equal(gold.missionResult.improved,true)
    const slower=finish(gold,route,route.silver)
    assert.equal(slower.medals[route.id].medal,'gold')
    assert.equal(slower.missionResult.improved,false)
    assert.equal(slower.coins,20)
  }
})

test('mission clocks wait for input, gates are ordered and travel cancels the attempt',()=>{
  const route=MISSIONS[0]
  let s=beginMission(initialExploreState(),route.id)
  s=advanceExplore(s,{},.05)
  assert.equal(s.mission.start,null)
  s=advanceExplore(s,{forward:true},.05)
  assert.equal(s.mission.start,s.elapsed)
  s=advanceExpedition({...s,...route.gates.at(-1)},{forward:true})
  assert.equal(s.mission.gate,0)
  s=fastTravel(s,'grove')
  assert.equal(s.mission,null)
  assert.deepEqual(s.medals,{})
})

test('the portal route can be driven all the way to the warp from a standstill',()=>{
  let s=beginMission(fastTravel(initialExploreState(),'grove'),'grove')
  for(let i=0;i<300&&s.event!=='portal';i++)s=advanceExplore(s,{forward:true},1/60,obstacles)
  assert.equal(s.event,'portal')
  assert.equal(s.medals.grove.medal,'gold')
  assert.equal(s.coins,25)
})

test('greeting, treasure, relic, district and best time survive a restart without double rewards',()=>{
  const st=storage(),events=[]
  const before=initialExploreState()
  const friend=makeVillagers()[0]
  const stopped=advanceVillagers([friend],.02,{x:friend.x,z:friend.z+2,speed:0})[0]
  assert.equal(stopped.walking,false)
  assert.equal(Math.cos(stopped.yaw),-1)
  let s=advanceExplore({...before,x:105,z:-57},{},.05)
  s=talkToVillager(s,friend).state
  for(const t of TREASURES){
    s=advanceExplore({...s,x:t.x,z:t.z},{},.05,obstacles)
    assert.equal(s.event,'treasure')
    s=advanceExplore(s,{},.05,obstacles)
    assert.notEqual(s.event,'treasure')
  }
  s=finish(s,MISSIONS[0],34)
  const saved=savePassport(before,s,e=>events.push(e),st)
  assert.equal(saved.coins,5+2+TREASURES.length*10+20)
  assert.equal(saved.passportUnavailable,false)
  const restored=loadPassport(st)
  assert.deepEqual(restored.medals.village,{medal:'bronze',seconds:34})
  assert.deepEqual(restored.metVillagers,[friend.id])
  assert.equal(restored.x,undefined)
  assert.equal(restored.mission,undefined)
  assert.equal(talkToVillager(restored,friend).firstMeeting,false)
  assert.equal(events.filter(e=>e.kind==='secret').length,TREASURES.length)
  assert.ok(events.every(e=>e.mode==='explore'))
  const count=events.length
  savePassport(before,s,e=>events.push(e),st)
  assert.equal(events.length,count)
  savePassport(saved,finish(saved,MISSIONS[0],7),e=>events.push(e),st)
  assert.deepEqual(events.at(-1),{mode:'explore',kind:'mission',id:'village',medal:'gold'})
  assert.equal(loadPassport(st).coins,saved.coins)
  savePassport(before,s,null,st)
  assert.equal(loadPassport(st).medals.village.medal,'gold')
  assert.equal(resetPassport(st),true)
  assert.equal(loadPassport(st).coins,0)
})

test('invalid and unavailable storage are safe and coin totals are derived from known IDs',()=>{
  const st=storage()
  st.setItem(PASSPORT_KEY,'broken')
  assert.deepEqual(loadPassport(st).visited,[])
  st.setItem(PASSPORT_KEY,JSON.stringify({visited:['grove','grove','unknown'],collected:['relic-city','relic-city'],coins:999,medals:{city:{seconds:-2}}}))
  const good=loadPassport(st)
  assert.deepEqual(good.visited,['grove'])
  assert.equal(good.coins,5)
  assert.deepEqual(good.medals,{})
  const blocked={getItem(){throw Error()},setItem(){throw Error()}}
  const inMemory=savePassport(initialExploreState(),good,null,blocked)
  assert.equal(inMemory.passportUnavailable,true)
  assert.equal(inMemory.coins,5)
  assert.equal(resetPassport(blocked),false)
})
