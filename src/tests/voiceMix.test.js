import test from 'node:test'
import assert from 'node:assert/strict'
import {analyzeVoice,createVoiceTone} from '../game/voiceMix.js'

function clip(seconds, regions=[], stereo=false) {
  const sampleRate=16000, length=Math.round(sampleRate*seconds)
  const samples=new Float32Array(length)
  for (const [start,end,amplitude] of regions) {
    for (let i=Math.round(start*sampleRate); i<Math.round(end*sampleRate); i++) {
      samples[i]=amplitude*Math.sin(i*2*Math.PI*220/sampleRate)
    }
  }
  return {length,sampleRate,numberOfChannels:stereo?2:1,getChannelData:()=>samples}
}

test('empty speech, codec residue and a single click cannot trigger a voice',()=>{
  for (const buffer of [null,clip(0),clip(.3),clip(1,[[0,1,.0002]]),clip(1,[[.5,.51,.7]])]) {
    assert.deepEqual(analyzeVoice(buffer),{offset:0,duration:0,gain:0})
  }
})

test('the gate keeps quiet consonants and the pause between phrases',()=>{
  const voice=clip(2,[[.2,.24,.02],[.24,.53,.35],[.95,1.25,.4],[1.25,1.29,.03]])
  const {offset,duration}=analyzeVoice(voice)
  assert.ok(offset>.15 && offset<.2)
  assert.ok(offset+duration>1.29 && offset+duration<1.4)
})

test('leveling follows speech loudness, independent of leading silence or stereo duplication',()=>{
  const soft=analyzeVoice(clip(2,[[.33,.83,.09]]))
  const loud=analyzeVoice(clip(.84,[[.12,.62,.36]],true))
  assert.ok(Math.abs(soft.gain/loud.gain-4)<.01)
  assert.ok(analyzeVoice(clip(.5,[[0,.5,.01]])).gain<=3)
})

test('original announcements exclude neighbouring words and stray recording pops',()=>{
  const lap=analyzeVoice(clip(3.5,[[0,.18,.22],[1.06,1.93,.4],[2.75,3.24,.2],[3.45,3.49,.65]]),'audio/lap.mp3')
  assert.ok(lap.offset>=1 && lap.offset<1.06)
  assert.ok(lap.offset+lap.duration>3.24 && lap.offset+lap.duration<3.45)
  const smash=analyzeVoice(clip(2.82,[[.02,.03,.5],[1.91,2.78,.45]]),'smash')
  assert.ok(smash.offset>1.85 && smash.offset<1.91)
  assert.ok(smash.duration<1)
  const replacement=analyzeVoice(clip(1,[[0,.8,.4]]),'lap')
  assert.equal(replacement.offset,0)
  assert.ok(replacement.duration>=.8)
})

test('the shared speech chain centers vocals and applies presence and peak control',()=>{
  const nodes=[]
  function node(name) {
    const n={name,frequency:{},Q:{},gain:{},threshold:{},knee:{},attack:{},release:{},ratio:{},
      connect(next){this.output=next;return next}}
    nodes.push(n)
    return n
  }
  const ctx={createGain:()=>node('trim'),createBiquadFilter:()=>node('filter'),createDynamicsCompressor:()=>node('dynamics')}
  const destination={}
  const input=createVoiceTone(ctx,destination)
  assert.equal(input.channelCount,1)
  assert.equal(input.type,'highpass')
  assert.equal(input.output.type,'peaking')
  assert.ok(input.output.gain.value>0)
  assert.ok(input.output.output.ratio.value>1)
  assert.equal(nodes.at(-1).output,destination)
})
