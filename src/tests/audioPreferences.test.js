import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizePreferences} from '../preferences.js'

test('existing audio switches survive the move to independent volume levels',()=>{
  const prefs=normalizePreferences({voice:false,chatter:true,music:false,raised:true})
  assert.equal(prefs.voice,false)
  assert.equal(prefs.chatter,true)
  assert.equal(prefs.music,false)
  assert.equal(prefs.raised,true)
  for(const channel of ['voice','sfx','music','engine'])assert.equal(prefs[channel+'Level'],75)
})

test('the mixer rounds and limits valid numbers and rejects invalid saved levels',()=>{
  const prefs=normalizePreferences({voiceLevel:150,musicLevel:-1,sfxLevel:44.6,engineLevel:0})
  assert.equal(prefs.voiceLevel,100)
  assert.equal(prefs.musicLevel,0)
  assert.equal(prefs.sfxLevel,45)
  assert.equal(prefs.engineLevel,0)
  assert.equal(prefs.engine,true)
  assert.deepEqual(normalizePreferences({voiceLevel:'loud',musicLevel:false,sfxLevel:NaN,engineLevel:Infinity},prefs),prefs)
  assert.ok(Object.isFrozen(prefs))
})

test('muting and restoring a voice retains the mix and other driver choices',()=>{
  const prefs=normalizePreferences({voiceLevel:42,musicLevel:67,engineLevel:10,mirror:true,chatter:false})
  const muted=normalizePreferences({voice:false},prefs)
  assert.equal(muted.voice,false)
  assert.equal(muted.voiceLevel,42)
  assert.deepEqual(normalizePreferences({voice:true},muted),prefs)
})
