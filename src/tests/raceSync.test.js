import test from 'node:test'
import assert from 'node:assert/strict'
import {createBattle, stepBattle, battleRanking, aiInput} from '../battle/simulation.js'
import {battleTrack} from '../battle/tracks.js'
import {validRacePacket,P2P_MAX_MESSAGE} from '../studio/p2p.js'
import {acceptSnapshot,canAct,confirmFinish,guestInput,raceName,sendSnapshot,takeGuestInput,FINISH_RETRY_MS} from '../studio/raceSync.js'

function endpoint(role) {
  const packets = []
  return { role, connected:true, packets,
    send(packet){
      assert.equal(validRacePacket(packet),true)
      const json = JSON.stringify(packet)
      assert.ok(json.length < P2P_MAX_MESSAGE)
      packets.push(JSON.parse(json))
      return true
    },
  }
}
function game() {
  return {runId:'run-1',state:createBattle('blast',{multiplayer:true,laps:1})}
}

test('a guest win on a non-periodic tick survives lost state and lost acknowledgement',()=>{
  const host=endpoint('host'),guest=endpoint('guest'),a=game(),b=game()
  a.state.tick=1201
  a.state.actors[0].finished=a.state.actors[1].finished=a.state.done=true
  a.state.actors[0].finishTick=1201
  a.state.actors[1].finishTick=1163
  assert.equal(sendSnapshot(host,a,{now:0}),true)
  host.packets.pop() // lost final state
  assert.equal(sendSnapshot(host,a,{now:FINISH_RETRY_MS-1}),false)
  assert.equal(sendSnapshot(host,a,{now:FINISH_RETRY_MS}),true)
  assert.equal(acceptSnapshot(guest,b,host.packets.pop()),true)
  const winner=battleRanking(b.state)[0]
  assert.equal(raceName(winner,b.state.actors,1,true),'YOU')
  assert.equal(raceName(winner,b.state.actors,0,true),'FRIEND')
  assert.equal(raceName(b.state.actors[0],b.state.actors,1,true),'FRIEND')
  assert.equal(winner.finishTick,1163)
  assert.equal(confirmFinish(a,{...guest.packets.pop(),runId:'previous'}),false)
  assert.equal(sendSnapshot(host,a,{now:FINISH_RETRY_MS*2}),true)
  assert.equal(acceptSnapshot(guest,b,host.packets.pop()),false) // no second results
  assert.equal(confirmFinish(a,guest.packets.pop()),true)
  assert.equal(sendSnapshot(host,a,{now:FINISH_RETRY_MS*3}),false)
  assert.equal(sendSnapshot(host,a,{force:true}),true) // returning guest
  const rematch=game()
  rematch.runId='run-2'
  assert.equal(acceptSnapshot(guest,rematch,host.packets.pop()),false)
  assert.equal(rematch.state.done,false)
})

test('host uses guest inventory, consumes taps once and releases stale steering',()=>{
  const host=endpoint('host'),e=game()
  const [me,friend]=e.state.actors
  me.item=null
  me.mineCooldown=3
  friend.item='turbo'
  assert.equal(canAct(me,'item'),false)
  assert.equal(canAct(friend,'item'),true)
  assert.equal(canAct(friend,'mine'),true)
  guestInput(host,e,{item:true,mine:true,forward:true},0)
  guestInput(host,e,{forward:true},30)
  const input=takeGuestInput(host,40)
  assert.equal(input.item,true)
  assert.equal(input.mine,true)
  const next=stepBattle(e.state,{},input)
  assert.equal(next.actors[1].item,null)
  assert.ok(next.actors[1].turbo>0)
  assert.equal(takeGuestInput(host,60).item,false)
  assert.deepEqual(takeGuestInput(host,550),{})
  friend.respawn=1
  assert.equal(canAct(friend,'mine'),false)
  assert.equal(canAct(friend,'item'),false)
})

test('simulation delivers a whole race through uneven frames and a reconnect',()=>{
  const host=endpoint('host'),guest=endpoint('guest'),a=game(),b=game()
  const track=battleTrack(a.state.trackId)
  let frame=0
  while(!a.state.done && a.state.tick < 18000) {
    const steps=[4,5,3,1,9][frame++%5]
    for(let i=0;i<steps&&!a.state.done;i++){
      const drive=index=>aiInput(a.state.actors[index],track,a.state)
      a.state=stepBattle(a.state,drive(0),drive(1))
    }
    if(frame===10) {
      host.connected=false
      assert.equal(sendSnapshot(host,a),false)
      host.connected=true
      assert.equal(sendSnapshot(host,a,{force:true}),true)
    } else sendSnapshot(host,a)
    while(host.packets.length) assert.equal(acceptSnapshot(guest,b,host.packets.shift()),true)
  }
  assert.equal(a.state.done,true)
  assert.equal(b.state.done,true)
  assert.equal(b.state.tick,a.state.tick)
  assert.deepEqual(battleRanking(a.state).map(a=>a.id),battleRanking(b.state).map(a=>a.id))
  assert.equal(confirmFinish(a,guest.packets.pop()),true)
})

test('lobby and rematch control messages are checked',()=>{
  for(const type of ['pause','resume','resume-request','rematch']){
    assert.equal(validRacePacket({type,v:1,runId:'run-2'}),true)
    assert.equal(validRacePacket({type,v:1}),false)
  }
  assert.equal(validRacePacket({v:1,type:'setup',track:'blast',laps:3,weather:'dynamic'}),true)
  assert.equal(validRacePacket({v:1,type:'hello',ready:false}),true)
  assert.equal(validRacePacket({v:1,type:'finish-ack',runId:'x',tick:-1}),false)
})
