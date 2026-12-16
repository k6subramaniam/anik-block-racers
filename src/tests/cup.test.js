import test from 'node:test'
import assert from 'node:assert/strict'
import {SERIES,newSeason,recordRound,seasonTable,readSeason,saveSeason} from '../cup/season.js'
import {drivingInput,normalizePreferences} from '../preferences.js'
const order=['player','bolt','nova','pixel']
test('cup state persists between rounds and ignores repeated or invalid results',()=>{
  let data=null
  const store={getItem:()=>data,setItem:(k,v)=>{data=v}}
  let s=newSeason('sprint')
  assert.equal(recordRound(s,'blast',['player','player','nova','pixel']),s)
  s=recordRound(s,'blast',order)
  assert.equal(recordRound(s,'blast',order),s)
  assert.equal(saveSeason(s,store),true)
  assert.deepEqual(readSeason(store),s)
  data='{"id":"a","series":"sprint","rounds":[["bad"]]}'
  assert.equal(readSeason(store),null)
  assert.equal(readSeason({getItem(){throw Error()}}),null)
})
test('cup breaks ties with wins then last result, total points conserved',()=>{
  let s=newSeason('tour')
  s=recordRound(s,'blast',order)
  s=recordRound(s,'canyon',['bolt','player','nova','pixel'])
  assert.deepEqual(seasonTable(s).map(r=>r.id),['bolt','player','nova','pixel'])
  for(const id of SERIES.tour.tracks.slice(2))s=recordRound(s,id,order)
  const table=seasonTable(s)
  assert.equal(table[0].points,46)
  assert.equal(table.reduce((s,row)=>s+row.points,0),110)
})
test('auto gas respects brake and never changes the raw input',()=>{
  const raw={forward:false,left:true}
  assert.deepEqual(drivingInput(raw,{autoGas:true}),{forward:true,left:true})
  assert.equal(drivingInput({backward:true,forward:true},{autoGas:true}).forward,false)
  assert.equal(raw.forward,false)
  assert.equal(normalizePreferences({assisted:'off'}).assisted,true)
})
