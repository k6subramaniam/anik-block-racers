import test from 'node:test'
import assert from 'node:assert/strict'
import {scoreBar,createScore} from '../game/score.js'

test('the music cycles after 32 bars with bounded polyphony and valid note envelopes',()=>{
  for(const scene of ['race','rush','explore','build','menu','pause','finish']){
    const bars=Array.from({length:32},(_,i)=>scoreBar(scene,i))
    assert.ok(new Set(bars.map(bar=>JSON.stringify(bar))).size>=24)
    assert.deepEqual(scoreBar(scene,32),bars[0])
    for(const bar of bars){
      assert.ok(bar.length<=42)
      for(const {at,pitch,length,level} of bar){
        assert.ok(Number.isInteger(at) && at>=0 && at<16)
        assert.ok(pitch>=30 && pitch<=78 && length>0 && length<=16)
        assert.ok(level>0 && level<.3)
      }
    }
  }
})

test('the opening hook carries into Explore, rush adds rhythm and building removes the drums',()=>{
  const part=(scene,voice)=>scoreBar(scene,0).filter(note=>note.voice===voice)
  const pitches=notes=>notes.map(n=>n.pitch)
  assert.deepEqual(pitches(part('race','lead')),pitches(part('explore','keys').filter(n=>n.level>.09)))
  assert.ok(part('rush','hat').length>part('race','hat').length)
  assert.ok(part('explore','kick').length<part('race','kick').length)
  for(const mode of ['build','pause']){
    assert.ok(scoreBar(mode,0).every(n=>['keys','pad','bass'].includes(n.voice)))
  }
})

test('arrangements keep time across scene changes, skip stalled beats and release audio on exit',t=>{
  let timer=null, created=0
  t.mock.method(globalThis,'setInterval',fn=>{timer=fn;return 91})
  t.mock.method(globalThis,'clearInterval',id=>{assert.equal(id,91);timer=null})
  const voices=[]
  const param=()=>({setValueAtTime(){},linearRampToValueAtTime(){}})
  const node=()=>({connect(dest){return dest},disconnect(){this.closed=true}})
  const ctx={
    currentTime:0,
    createBuffer(channels,size){
      created++
      return {numberOfChannels:channels,getChannelData:()=>new Float32Array(size)}
    },
    createBufferSource:()=>({...node(),playbackRate:{},start(at){this.at=at;voices.push(this)},stop(end){this.end=end}}),
    createGain:()=>({...node(),gain:param()}),
    createBiquadFilter:()=>({...node(),frequency:param()}),
    createDelay:()=>({...node(),delayTime:param()}),
  }
  const song=createScore(ctx,node(),'race')
  const start=voices[0].at
  const count=voices.length
  assert.ok(count>0)
  song.setScene('rush')
  ctx.currentTime=.33
  timer()
  // The very next sixteenth is a swung pickup, not a second downbeat.
  assert.ok(Math.abs(voices[count].at-(start+3*60/132/4+.009))<.001)
  assert.equal(voices.filter(v=>v.at===start).length,scoreBar('race',0).filter(n=>n.at===0).length)
  const before=voices.length
  ctx.currentTime=100
  timer()
  assert.ok(voices.length>before && voices.length-before<15)
  assert.ok(voices.slice(before).every(v=>v.at>=100))
  song.stop()
  song.stop()
  assert.equal(timer,null)
  assert.ok(voices.every(v=>v.end===undefined))
  const buffers=created
  createScore(ctx,node(),'build').stop()
  assert.equal(created,buffers)
})
