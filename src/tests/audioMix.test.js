import test from 'node:test'
import assert from 'node:assert/strict'
import {channelGains,levelGain,musicScene} from '../game/audioMix.js'
import {canSpeak} from '../game/speech.js'
import {normalizePreferences} from '../preferences.js'
import {readStation,saveStation} from '../game/sound.js'

test('announcer can interrupt a rival, and finish and countdown calls always have priority',()=>{
  assert.equal(canSpeak('lap','rival'),true)
  assert.equal(canSpeak('rival','lap'),false)
  assert.equal(canSpeak('turbo','go'),false)
  assert.equal(canSpeak('rival','rival'),false)
  assert.equal(canSpeak('finish','turbo'),true)
  assert.equal(canSpeak('one','two'),true)
  assert.equal(canSpeak('go','one'),true)
  assert.equal(canSpeak('rival',null),true)
})
test('voice focus ducks the other channels and honors independent mutes',()=>{
  const p=normalizePreferences({})
  const normal=channelGains(p),talk=channelGains(p,true)
  assert.equal(normal.voice,talk.voice)
  assert.ok(talk.voice>talk.sfx && talk.sfx>talk.engine && talk.engine>talk.music)
  assert.ok(talk.music<normal.music*.5)
  for(const name of ['music','engine','sfx']){
    assert.equal(channelGains({...p,[name]:false},true)[name],0)
    assert.equal(channelGains({...p,[name+'Level']:0})[name],0)
  }
  assert.equal(channelGains({...p,voiceLevel:0},true).music,normal.music)
  assert.equal(channelGains({...p,chatter:false,voice:false}).voice,0)
  assert.equal(channelGains({...p,chatter:true,voice:false}).voice,normal.voice)
  assert.equal(levelGain(75),1)
  assert.equal(levelGain(-3),0)
  assert.ok(levelGain(100)<1.6)
})
test('the score follows play without treating a solo lap as a last lap',()=>{
  assert.equal(musicScene('racing',{lap:1,laps:1}),'race')
  assert.equal(musicScene('racing',{lap:2,laps:2}),'rush')
  assert.equal(musicScene('racing',{boosting:true}),'rush')
  assert.equal(musicScene('running',{remaining:11.9}),'rush')
  assert.equal(musicScene('exploring',{boosting:true}),'explore')
  assert.equal(musicScene('building'),'build')
  assert.equal(musicScene('paused'),'pause')
  assert.equal(musicScene('finished'),'finish')
  assert.equal(musicScene('results'),'finish')
})
test('v6.1 automatic station switches to live, explicit choices persist',()=>{
  const store=new Map()
  globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
  try{
    assert.equal(readStation(),'score')
    store.set('anik-radio','turbo')
    assert.equal(readStation(),'score')
    store.set('anik-radio','chill')
    assert.equal(readStation(),'chill')
    saveStation('turbo')
    assert.equal(readStation(),'turbo')
    saveStation('bad')
    assert.equal(readStation(),'score')
  }finally{delete globalThis.localStorage}
})
