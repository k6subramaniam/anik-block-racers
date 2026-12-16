import test from 'node:test'
import assert from 'node:assert/strict'
import {awardProgress,readProgress,periods} from '../progress/career.js'
import {selectKit,sanitizeProfile} from '../progress/profile.js'
import {GARAGE_KEY,readGarage,persistGarage,awardRace,garageModifiers,upgradeSummary,raceReward} from '../studio/garage.js'

function storage(){
  const data=new Map()
  return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
}
const gp={mode:'gp',id:'gp1',rank:4,laps:3,coins:5}
const sunday=Date.parse('2026-06-14T23:59:59Z')

test('legacy garage retains purchases and counts previous results once',()=>{
  const store=storage()
  store.setItem(GARAGE_KEY,JSON.stringify({
    version:4,credits:250,owned:['fire'],selected:'fire',upgrades:{grip:2,armor:1},races:10,wins:2,
  }))
  const g=readGarage(store)
  assert.equal(g.selected,'fire')
  assert.equal(g.credits,250)
  assert.deepEqual(upgradeSummary(g).slice(1,3),['Grip +18%','Armor 115'])
  assert.equal(g.career.stats.battle,10)
  assert.equal(g.career.stats.victories,2)
  assert.equal(g.career.xp,0)
  awardProgress(gp,store)
  const p=readProgress(store)
  assert.equal(p.stats.races,11)
  assert.equal(p.stats.battle,10)
  assert.equal(p.week.stats.races,1)
})
test('finishing a Grand Prix pays coins once, including across day rollover',()=>{
  const store=storage()
  const result=awardProgress(gp,store,sunday)
  assert.equal(result.credits,15+5*5)
  assert.equal(awardProgress(gp,store,sunday+1000).duplicate,true)
  const p=readProgress(store,sunday+1000)
  assert.equal(p.stats.coins,5)
  assert.equal(p.stats.gp,1)
  assert.equal(p.credits,result.credits)
  assert.equal(p.xp,result.xp)
  assert.equal(p.day.stats.gp,0)
  assert.equal(p.week.stats.gp,0)
})
test('UTC goals rotate at midnight and Monday with a single bonus per target',()=>{
  assert.deepEqual(periods(sunday),{day:'2026-06-14',week:'2026-06-08'})
  assert.deepEqual(periods(sunday+1000),{day:'2026-06-15',week:'2026-06-15'})
  const store=storage()
  const events=[
    {...gp,rank:1},{...gp,id:'gp2',rank:1},
    {mode:'battle',id:'battle1',laps:10,rank:2},
    {mode:'smash',id:'smash1',smashes:22},
    {mode:'cup',id:'cup1',rank:3},
  ]
  const expected=readProgress(store,sunday).goals
  const rewards=events.flatMap(e=>awardProgress(e,store,sunday).bonuses)
  assert.equal(rewards.length,expected.length)
  assert.ok(readProgress(store,sunday).goals.every(g=>g.done))
  assert.equal(awardProgress({...gp,id:'gp3',rank:1},store,sunday).bonuses.length,0)
  const monday=readProgress(store,sunday+1000)
  assert.equal(monday.stats.goals,expected.length)
  assert.ok(monday.goals.every(g=>g.value===0))
})
test('solo prizes and career XP coexist with fair private races and best track medals',()=>{
  const store=storage()
  const prize=awardRace(readGarage(store),'run',1,3)
  persistGarage(prize.garage,store)
  awardProgress({mode:'battle',id:'run',rank:1,laps:3,track:'frost'},store)
  awardProgress({mode:'friend',id:'friend',rank:2,laps:1,track:'frost'},store)
  const p=readProgress(store)
  assert.equal(p.stats.battle,1)
  assert.equal(p.stats.friend,1)
  assert.equal(p.stats.races,2)
  assert.equal(p.medals.frost,3)
  assert.equal(p.credits,prize.earned)
  assert.ok(raceReward(1,10)>raceReward(1,1))
})
test('discovery rewards are unique by kind and mission medals can improve without paying twice',()=>{
  const store=storage()
  const mission={mode:'explore',id:'island',kind:'mission',medal:'bronze'}
  const first=awardProgress(mission,store)
  const other=awardProgress({...mission,kind:'secret'},store)
  for(const medal of ['bronze','gold','silver']){
    const replay=awardProgress({...mission,medal},store)
    assert.equal(replay.duplicate,true)
    assert.equal(replay.credits,0)
  }
  const p=readProgress(store)
  assert.equal(p.medals['mission:island'],3)
  assert.equal(p.credits,first.credits+other.credits)
  assert.equal(p.stats.mission,1)
  assert.equal(p.stats.secret,1)
})
test('unlockable vehicle kits and cup awards persist without changing handling',()=>{
  const store=storage()
  const base=readGarage(store)
  assert.equal(selectKit(base,'body','rally'),base)
  awardProgress({mode:'cup',id:'one',rank:4},store)
  const fourth=readGarage(store)
  assert.equal(selectKit(fourth,'suit','champ'),fourth)
  const result=awardProgress({mode:'cup',id:'two',rank:3},store)
  assert.equal(result.credits,75)
  awardProgress({mode:'cup',id:'three',rank:1},store)
  const suited=selectKit(readGarage(store),'suit','champ')
  persistGarage(selectKit(suited,'body','rally'),store)
  const p=readProgress(store)
  assert.equal(p.kit.suit,'champ')
  assert.equal(p.kit.body,'rally')
  assert.equal(p.stats.trophies,2)
  assert.equal(p.bestCup,1)
  assert.ok(p.level>=2)
  assert.deepEqual(garageModifiers(base),garageModifiers(readGarage(store)))
})
test('Bot Smash tracks best combo and score alongside total hits',()=>{
  const store=storage()
  awardProgress({mode:'smash',id:'a',score:500,combo:5,smashes:20},store)
  awardProgress({mode:'smash',id:'b',score:50,combo:1,smashes:2},store)
  const {stats}=readProgress(store)
  assert.equal(stats.combo,5)
  assert.equal(stats.score,500)
  assert.equal(stats.smashes,22)
})
test('invalid awards, damaged profiles and denied storage fail safely',()=>{
  const store=storage()
  for(const input of [null,{...gp,rank:0},{...gp,id:''},{mode:'explore',id:'x',kind:'constructor'}]){
    assert.equal(awardProgress(input,store).saved,false)
  }
  assert.equal(store.getItem(GARAGE_KEY),null)
  assert.equal(sanitizeProfile({xp:-1,kit:{body:'formula'}}).kit.body,'kart')
  const broken={setItem(){throw Error('full')}}
  assert.equal(awardProgress(gp,broken).saved,false)
  assert.equal(awardProgress(gp,null).credits,0)
})
