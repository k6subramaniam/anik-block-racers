import {getMixer,unlockAudio,fade} from './audioMix.js'
import {createVoiceTone,analyzeVoice} from './voiceMix.js'
import {getPreferences} from '../preferences.js'

// One lane for speech. Keep low-priority radio banter out of the countdown
// and let critical calls interrupt with a short fade instead of a hard cut.
const lanes=new WeakMap(), recordings=new WeakMap()
const critical=new Set(['three','two','one','go','finish'])
export function priority(clip){
  if(critical.has(clip))return 4
  if(['lap','final-lap','relic','discovery'].includes(clip))return 3
  return clip==='rival'?1:2
}
export function canSpeak(clip,current){
  if(!current)return true
  if(critical.has(clip))return true
  return priority(clip)>priority(current)
}

function load(ctx,url){
  if(!recordings.has(ctx))recordings.set(ctx,new Map())
  const cache=recordings.get(ctx)
  if(!cache.has(url)){
    cache.set(url,fetch(url).then(r=>{
      if(!r.ok)throw Error('Voice unavailable')
      return r.arrayBuffer()
    }).then(bytes=>ctx.decodeAudioData(bytes)).then(buffer=>{
      const info=analyzeVoice(buffer,url)
      // During a version change the previous service worker can still have
      // an old silent take. Don't retain it after the new cache takes over.
      if(!info.duration){cache.delete(url);return null}
      return {buffer,...info}
    }).catch(()=>{cache.delete(url);return null}))
  }
  return cache.get(url)
}

function cut(lane,recover=true){
  const live=lane.live
  lane.live=null
  if(live){
    fade(live.level,0,.018)
    live.source.stop(live.source.context.currentTime+.02)
  }
  if(recover)lane.mix.duck(false)
}

function start(lane,owner,clip,take){
  const {ctx,mix}=lane
  if(!canSpeak(clip,lane.live?.clip))return false
  cut(lane,false)
  mix.duck(true)
  const t=ctx.currentTime+.032
  const source=ctx.createBufferSource(),level=ctx.createGain()
  const volume=take.gain*(clip==='rival' ? .87 : 1)
  source.buffer=take.buffer
  level.gain.setValueAtTime(0,t)
  level.gain.linearRampToValueAtTime(volume,t+.006)
  level.gain.setValueAtTime(volume,t+take.duration-.009)
  level.gain.linearRampToValueAtTime(0,t+take.duration)
  source.connect(level).connect(lane.tone)
  lane.live={owner,clip,source,level}
  source.onended=()=>{
    level.disconnect()
    source.disconnect()
    if(lane.live?.source!==source)return
    lane.live=null
    mix.duck(false)
  }
  source.start(t,take.offset,take.duration)
  return true
}

export function createSpeech(baseUrl,preview=false){
  let lane,enabled=true,revision=0
  const owner={}
  function stop(){
    revision++
    if(lane?.live?.owner===owner)cut(lane)
  }
  return {
    unlock(preload=[]){
      const ctx=unlockAudio()
      if(!ctx||lane)return
      const mix=getMixer(ctx,preview)
      if(!lanes.has(mix))lanes.set(mix,{ctx,mix,tone:createVoiceTone(ctx,mix.voice)})
      lane=lanes.get(mix)
      if(enabled)for(const file of preload)load(ctx,baseUrl+'audio/'+file)
    },
    setEnabled(on){enabled=on;if(!on)stop()},
    stop,
    play(clip,file){
      if(!enabled||!lane||!file||getPreferences().voiceLevel===0)return false
      if(!canSpeak(clip,lane.live?.clip))return false
      // If a fast launch beats the first decode, deliver it as soon as the
      // buffer is ready. Never play an old count or taunt after its moment.
      const ticket=++revision,when=performance.now()
      const deadline=critical.has(clip)&&clip!=='finish'?480:800
      load(lane.ctx,baseUrl+'audio/'+file).then(take=>{
        if(!take||ticket!==revision||!enabled||performance.now()-when>deadline)return
        if(document.hidden||lane.ctx.state==='closed'||getPreferences().voiceLevel===0)return
        start(lane,owner,clip,take)
      })
      return true
    },
  }
}
