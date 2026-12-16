import {useEffect,useMemo,useRef} from 'react'
import {createAnnouncer,COUNTDOWN_CLIPS} from './announcer.js'
import {createSoundEngine,sfxFor} from './sound.js'
import {usePreferences} from '../PlayerOptions.jsx'
export function useModeAudio({phase,countdown,speed,boosting,notice,chatter}){
  const pref=usePreferences()
  const music=useMemo(()=>createSoundEngine(import.meta.env.BASE_URL),[])
  const voice=useMemo(()=>createAnnouncer(import.meta.env.BASE_URL),[])
  const active=phase==='racing'||phase==='running'
  const lastPhase=useRef(''),lastNotice=useRef('')
  useEffect(()=>{
    const unlock=()=>{music.unlock();voice.unlock()}
    const visible=()=>document.hidden?music.suspend():music.resume()
    const tune=()=>{try{music.setStation(localStorage.getItem('anik-radio'))}catch{}}
    tune()
    window.addEventListener('anik-radio',tune)
    window.addEventListener('pointerdown',unlock)
    window.addEventListener('keydown',unlock)
    document.addEventListener('visibilitychange',visible)
    return ()=>{
      window.removeEventListener('anik-radio',tune)
      window.removeEventListener('pointerdown',unlock)
      window.removeEventListener('keydown',unlock)
      document.removeEventListener('visibilitychange',visible)
      music.dispose();voice.setEnabled(false);chatter?.setEnabled(false)
    }
  },[music,voice,chatter])
  useEffect(()=>{
    voice.setEnabled(pref.voice);chatter?.setEnabled(pref.chatter)
    music.setMusicEnabled(pref.music);music.setSfxEnabled(pref.sfx)
  },[pref,music,voice,chatter])
  useEffect(()=>{music.setEngine(speed||0,!!boosting,active&&pref.engine)},[active,boosting,speed,music,pref.engine])
  useEffect(()=>{
    music.setMusicState(true,active||phase==='countdown')
    if(phase==='countdown'){voice.play(COUNTDOWN_CLIPS[countdown]);music.play('countLow')}
    if(active&&lastPhase.current==='countdown'){voice.play('go');music.play('countHigh')}
    if(phase==='results'){voice.play('finish');music.play('fanfare')}
    lastPhase.current=phase
  },[phase,countdown,active,music,voice])
  useEffect(()=>{
    const id=notice&&[notice.kind,notice.tick,notice.until].join('/')
    if(active&&id&&lastNotice.current!==id){
      const name=sfxFor(notice.kind)||({crash:'bump',damage:'hit',repair:'chime','turbo-pickup':'boost',jump:'boost',knockout:'smash'})[notice.kind]
      if(name)music.play(name)
      if(pref.haptics&&['crash','knockout','smash','land'].includes(notice.kind))navigator.vibrate?.(25)
    }
    lastNotice.current=id
  },[active,notice,music,pref.haptics])
}
