import {getPreferences,subscribePreferences} from '../preferences.js'
import {createSoundEngine,readStation} from './sound.js'
import {unlockAudio,setPreview} from './audioMix.js'
import {createAnnouncer} from './announcer.js'
import {createChatter} from './chatter.js'

let current=null
export function stopPreview(){current?.()}

// Audition the actual station, not a separate sample. Use isolated channels
// so testing a setting never restarts a race or changes its music position.
export function previewMix(onEnd){
  stopPreview()
  const ctx=unlockAudio()
  if(!ctx){onEnd?.();return}
  const root=import.meta.env.BASE_URL
  const music=createSoundEngine(root,true),voice=createAnnouncer(root,true),rival=createChatter(root,true)
  const timers=[]
  function refresh(){
    const p=getPreferences()
    voice.setEnabled(p.voice)
    rival.setEnabled(p.chatter)
    music.setStation(readStation())
    music.setMusicEnabled(p.music)
    music.setSfxEnabled(p.sfx)
    music.setEngine(14,false,p.engine)
  }
  setPreview(ctx,true)
  refresh()
  music.unlock();voice.unlock();rival.unlock()
  music.setMusicState(true,'race')
  refresh()
  const unsubscribe=subscribePreferences(refresh)
  window.addEventListener('anik-radio',refresh)
  document.addEventListener('visibilitychange',stopPreview)
  const later=(at,fn)=>timers.push(setTimeout(fn,at))
  current=()=>{
    current=null
    timers.forEach(clearTimeout)
    unsubscribe()
    window.removeEventListener('anik-radio',refresh)
    document.removeEventListener('visibilitychange',stopPreview)
    voice.setEnabled(false)
    rival.setEnabled(false)
    music.dispose()
    setPreview(ctx,false)
    onEnd?.()
  }
  later(550,()=>voice.play('go'))
  later(1700,()=>music.play('crystal'))
  later(2600,()=>rival.say({id:'bolt',kind:'near',n:0}))
  later(5400,()=>music.play('coin'))
  later(6800,stopPreview)
}
