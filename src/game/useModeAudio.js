import {useEffect,useMemo,useRef} from 'react'
import {createAnnouncer,COUNTDOWN_CLIPS} from './announcer.js'
import {createSoundEngine,sfxFor,readStation} from './sound.js'
import {audioReady,musicScene} from './audioMix.js'
import {usePreferences} from '../PlayerOptions.jsx'

export function useModeAudio({phase,countdown,speed,boosting,notice,chatter,lap,laps,remaining}){
  const pref=usePreferences()
  const music=useMemo(()=>createSoundEngine(import.meta.env.BASE_URL),[])
  const voice=useMemo(()=>createAnnouncer(import.meta.env.BASE_URL),[])
  const active=phase==='racing'||phase==='running'
  const scene=musicScene(phase,{boosting,lap,laps,remaining})
  const lastPhase=useRef(''),lastNotice=useRef(''),lastLap=useRef(1)
  useEffect(()=>{
    const unlock=()=>{music.unlock();voice.unlock();chatter?.unlock()}
    const visible=()=>{
      if(document.hidden){voice.stop();chatter?.stop();music.suspend()}
      else music.resume()
    }
    const tune=()=>music.setStation(readStation())
    tune()
    if(audioReady())unlock()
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
  useEffect(()=>{music.setMusicState(true,scene)},[scene,music])
  useEffect(()=>{
    if(!active){voice.stop();chatter?.stop()}
    if(phase==='countdown'){
      voice.play(COUNTDOWN_CLIPS[countdown])
      music.play('countLow')
      lastLap.current=1
    }
    if(active&&lastPhase.current==='countdown'){voice.play('go');music.play('countHigh')}
    if(phase==='results'&&['running','racing'].includes(lastPhase.current)){
      voice.play('finish')
      music.play('fanfare')
    }
    lastPhase.current=phase
  },[phase,countdown,active,music,voice,chatter])
  useEffect(()=>{
    if(active&&lap>lastLap.current)voice.play(lap===laps?'final-lap':'lap')
    if(active&&lap)lastLap.current=lap
  },[active,lap,laps,voice])
  useEffect(()=>{
    const id=notice&&[notice.kind,notice.tick,notice.until].join('/')
    if(active&&id&&lastNotice.current!==id){
      const name=sfxFor(notice.kind)||({crash:'bump',damage:'hit',repair:'chime',jump:'boost',knockout:'smash',smash:'smash'})[notice.kind]
      if(name)music.play(name)
      if(notice.kind==='smash'||notice.kind==='stunt-smash')voice.play('smash')
      if(notice.kind==='boost'||notice.kind==='item-turbo')voice.play('turbo')
      if(pref.haptics&&['crash','knockout','smash','land'].includes(notice.kind))navigator.vibrate?.(25)
    }
    lastNotice.current=id
  },[active,notice,music,voice,pref.haptics])
}
