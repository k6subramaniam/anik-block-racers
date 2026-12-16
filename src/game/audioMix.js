// All modes mix into one output so announcements can clear space in the music,
// and a single peak compressor can catch coincident transients.
import {getPreferences,subscribePreferences} from '../preferences.js'

let context
export function getAudioContext(){
  if(context&&context.state!=='closed')return context
  const Ctor=globalThis.AudioContext||globalThis.webkitAudioContext
  if(!Ctor)return null
  try{context=new Ctor();return context}catch{return null}
}
export function unlockAudio(){
  const ctx=getAudioContext()
  if(ctx&&(ctx.state==='suspended'||ctx.state==='interrupted'))ctx.resume().catch(()=>{})
  return ctx
}
export function audioReady(){return context?.state==='running'}

export function levelGain(level=75){
  return (Math.max(0,Math.min(100,level))/75)**1.5
}
export function channelGains(p,speaking=false){
  const speech=speaking&&p.voiceLevel!==0
  return {
    music:p.music?levelGain(p.musicLevel)*(speech ? .38 : 1):0,
    engine:p.engine?levelGain(p.engineLevel)*(speech ? .46 : 1):0,
    sfx:p.sfx?levelGain(p.sfxLevel)*(speech ? .68 : 1):0,
    voice:p.voice||p.chatter?levelGain(p.voiceLevel):0
  }
}
function gainNode(ctx,output,value=1){
  const node=ctx.createGain()
  node.gain.value=value
  node.connect(output)
  return node
}
export function fade(node,value,seconds=.04){
  const param=node.gain,now=node.context.currentTime
  if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(now)
  else {const at=param.value;param.cancelScheduledValues(now);param.setValueAtTime(at,now)}
  param.linearRampToValueAtTime(value,now+seconds)
}

const mixers=new WeakMap()
export function getMixer(ctx,preview=false){
  let master=mixers.get(ctx)
  if(!master){
    const ceiling=ctx.createDynamicsCompressor()
    ceiling.threshold.value=-6
    ceiling.knee.value=5
    ceiling.ratio.value=12
    ceiling.attack.value=.003
    ceiling.release.value=.135
    const out=gainNode(ctx,ctx.destination,.9)
    ceiling.connect(out)
    function channels(active){
      const bus=gainNode(ctx,ceiling,active?1:0)
      const group={bus,speaking:false}
      for(const [key,value] of Object.entries(channelGains(getPreferences())))group[key]=gainNode(ctx,bus,value)
      function refresh(){
        const gains=channelGains(getPreferences(),group.speaking)
        for(const [key,value] of Object.entries(gains)){
          const target=group[key]
          fade(target,value,!value ? .025 : value<target.gain.value ? .048 : .22)
        }
      }
      group.duck=state=>{
        if(group.speaking===state)return
        group.speaking=state
        refresh()
      }
      group.refresh=refresh
      return group
    }
    const game=channels(true),demo=channels(false)
    master={game,demo}
    mixers.set(ctx,master)
    const unsubscribe=subscribePreferences(()=>{game.refresh();demo.refresh()})
    ctx.addEventListener('statechange',()=>{if(ctx.state==='closed')unsubscribe()})
  }
  return preview?master.demo:master.game
}
export function setPreview(ctx,state){
  fade(getMixer(ctx).bus,state?0:1,.09)
  fade(getMixer(ctx,true).bus,state?1:0,.06)
}

export function musicScene(phase,{boosting,lap,laps,remaining}={}){
  if(phase==='exploring')return 'explore'
  if(phase==='building')return 'build'
  if(phase==='paused')return 'pause'
  if(phase==='results'||phase==='finished')return 'finish'
  if(phase==='countdown')return 'race'
  if(phase==='running'||phase==='racing'){
    return (boosting||laps>1&&lap>=laps||remaining<=12)?'rush':'race'
  }
  return 'menu'
}
