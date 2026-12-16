import {BuildButton,WorkshopControls,useWorkshop} from './build/Workshop.jsx'
import {PlayerOptions,usePreferences} from './PlayerOptions.jsx'
import {setPreferences} from './preferences.js'
import {useAdaptiveBudget} from './game/adaptive.js'
import React, { useMemo, useCallback, useEffect, useRef, useState } from 'react'
import { Activity, ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Camera, Check, CircleHelp, Clock3, Coins, Flag, Gauge, Pause, Play, RotateCcw, Shield, Trophy, X, Home, Settings2, Smartphone, Maximize2, Download, Vibrate, GaugeCircle, Map as MapIcon, Compass, Bot, MessageCircle, CloudRain, CloudSnow, Wind, Sun as SunIcon, Moon, Waves, Volume2, VolumeX, Music, Music2, Speaker, Radio, Share2 } from 'lucide-react'
import RacingScene from './game/World.jsx'
import {BattleProvider,BattleHud,BattleChoice,useBattleEnabled} from './battle/BattleUI.jsx'
import { formatTime, INPUT_DEFAULT } from './game/simulation.js'
import {PracticeResult,PracticeCoach} from './game/GrandPrix.jsx'
import {awardProgress} from './progress/career.js'
import {unpackGhost} from './game/ghost.js'
import { readGrandPrixChallenge, shareGrandPrixResult } from './game/shareResult.js'
import { COINS, LAPS_TO_WIN } from './game/track.js'
import { ZONES, RELICS } from './game/openWorld.js'
import JourneyMap, {MissionButton} from './game/JourneyMap.jsx'
import {findMission} from './game/expeditions.js'
import { createAnnouncer, announcerClipFor, COUNTDOWN_CLIPS } from './game/announcer.js'
import {audioReady,musicScene} from './game/audioMix.js'
import { createSoundEngine, sfxFor, RADIO_STATIONS, stationById, nextStation, readStation, saveStation } from './game/sound.js'
import { createChatter } from './game/chatter.js'
import { RIVALS } from './game/npcAI.js'
import RaceMinimap from './game/RaceMinimap.jsx'
import ExploreMinimap from './game/ExploreMinimap.jsx'
import { DIFFICULTY, safeDifficulty, ordinal, qualifyingTime } from './game/standings.js'
import { loadRaceBest, recordResult } from './game/records.js'
import { createHeldInput, isCoarsePointer, safeStoredQuality, QUALITY_OPTIONS } from './game/mobile.js'

const phrases={
  'checkpoint-1':{heading:'CHECKPOINT 1',small:'Gate validated',color:'lime'},
  'checkpoint-2':{heading:'CHECKPOINT 2',small:'Head to the finish line',color:'lime'},
  lap:{heading:'LAP COMPLETE!',small:'Keep the momentum',color:'orange'},
  boost:{heading:'TURBO BOOST!',small:'Full throttle',color:'lime'},
  coin:{heading:'+1 COIN',small:'Block coin collected',color:'orange'},
  obstacle:{heading:'OBSTACLE!',small:'Find a better line',color:'orange'},
  border:{heading:'WORLD EDGE',small:'Turn around and keep exploring',color:'orange'},
  discovery:{heading:'AREA DISCOVERED',small:'New district on your map',color:'lime'},
  treasure:{heading:'TREASURE FOUND!',small:'10 exploration coins collected',color:'orange'},
  relic:{heading:'RARE RELIC!',small:'5 exploration coins collected',color:'orange'},
  portal:{heading:'PORTAL WARP!',small:'Returned to Voxel Valley',color:'lime'},
  travel:{heading:'FAST TRAVEL',small:'Enjoy your destination',color:'lime'},
  lava:{heading:'LAVA RESCUE',small:'Respawned safely near Ember Peaks',color:'orange'},
  'npc-hit':{heading:'DIRECT HIT!',small:'Ram the bot again to finish it',color:'orange'},
  'npc-smash':{heading:'BOT SMASHED!',small:'Voxel knockout! + points',color:'lime'},
  'villager-chat':{heading:'VILLAGER SAYS',small:'Welcome to Blockhaven!',color:'lime'},
  'villager-slow':{heading:'BRAKE TO TALK',small:'Villagers talk when the kart is stopped',color:'orange'},
  'water-splash':{heading:'SPLASH DOWN!',small:'Deep water absorbs speed and sinks the kart',color:'orange'},
  'water-rescue':{heading:'SHORE RESCUE',small:'Your kart has been recovered from deep water',color:'lime'},
  'weather-change':{heading:'WEATHER SHIFT',small:'Changing driving conditions',color:'lime'},
}

function useKeyboard(inputs, callbacks){
  const actions=useRef(callbacks);actions.current=callbacks
  useEffect(()=>{
    const maps={KeyW:'forward',ArrowUp:'forward',KeyS:'backward',ArrowDown:'backward',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'drift'}
    const down=e=>{
      if(actions.current.building)return
      if(actions.current.showMap){
        if(e.code==='Escape'||e.code==='KeyM'){
          e.preventDefault()
          if(!e.repeat)actions.current.closeMap()
        }
        return
      }
      if(maps[e.code]){e.preventDefault();inputs.current[maps[e.code]]=true;return}
      if(e.repeat)return
      if(e.code==='Enter'){e.preventDefault();actions.current.start()}
      if(e.code==='KeyR'){e.preventDefault();actions.current.restart()}
      if(e.code==='KeyP'||e.code==='Escape'){e.preventDefault();actions.current.togglePause()}
      if(e.code==='KeyC'){e.preventDefault();actions.current.toggleCamera()}
      if(e.code==='KeyM'){e.preventDefault();actions.current.openMap()}
      if(e.code==='KeyE'){e.preventDefault();actions.current.startExplore()}
      if(e.code==='KeyH'){e.preventDefault();actions.current.startRaceMode()}
      if(e.code==='KeyT'){e.preventDefault();actions.current.talk()}
      if(e.code==='KeyN'){e.preventDefault();actions.current.nextStation()}
    }
    const up=e=>{if(!actions.current.building&&maps[e.code]){e.preventDefault();inputs.current[maps[e.code]]=false}}
    const reset=()=>{inputs.current={...INPUT_DEFAULT};actions.current.onBlur?.()}
    const onVisibility=()=>{if(document.hidden)reset()}
    window.addEventListener('keydown',down,{passive:false});window.addEventListener('keyup',up,{passive:false});window.addEventListener('blur',reset)
    window.addEventListener('pagehide',reset);document.addEventListener('visibilitychange',onVisibility)
    return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',reset);window.removeEventListener('pagehide',reset);document.removeEventListener('visibilitychange',onVisibility)}
  },[inputs])
}
function TouchButton({action,children,variant='',inputRef,label}){
  const held=useRef(null)
  if(!held.current)held.current=createHeldInput(inputRef,action)
  useEffect(()=>{
    const release=()=>held.current?.reset()
    window.addEventListener('blur',release);document.addEventListener('visibilitychange',release)
    return()=>{release();window.removeEventListener('blur',release);document.removeEventListener('visibilitychange',release)}
  },[])
  const begin=e=>{e.preventDefault();try{e.currentTarget.setPointerCapture(e.pointerId)}catch{};held.current.down(e.pointerId);e.currentTarget.classList.add('is-pressed')}
  const finish=e=>{e.preventDefault();held.current.up(e.pointerId);if(!held.current.size)e.currentTarget.classList.remove('is-pressed')}
  return <button type="button" className={`touch-btn ${variant}`} aria-label={label||`${action} control`} data-testid={`touch-${action}`}
    onContextMenu={e=>e.preventDefault()} onPointerDown={begin} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>{children}</button>
}
function Speedometer({speed,boost}){
  const kmh=Math.max(0,Math.round(Math.abs(speed)*3.6)),pct=Math.min(100,kmh/112*100)
  return <div className={`speedometer ${boost?'boost-on':''}`} data-testid="speedometer">
    <svg className="speed-arc" viewBox="0 0 148 148" aria-hidden="true"><circle cx="74" cy="74" r="62" fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="8" strokeLinecap="round" strokeDasharray="296 390" transform="rotate(135 74 74)"/><circle cx="74" cy="74" r="62" fill="none" stroke={boost?'#ffb357':'#b9f65c'} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${pct*2.96} 390`} transform="rotate(135 74 74)"/></svg>
    <div className="speed-content"><Gauge size={15} strokeWidth={2.5}/><span className="speed-numeral">{kmh}</span><span className="speed-label">KM / H</span></div>
  </div>
}
function WeatherChip({hud}){
  const night=hud.daylight<.25
  return <span className={`gp-weather ${night?'night':''}`} data-testid="weather-status" aria-label={`Game clock ${hud.worldTime||'08:00'}, weather ${hud.weather||'CLEAR'}`}>
    {hud.weather==='RAIN'?<CloudRain size={11}/>:hud.weather==='SNOW'?<CloudSnow size={11}/>:hud.weather==='WINDY'?<Wind size={11}/>:night?<Moon size={11}/>:<SunIcon size={11}/>}
    <b data-testid="weather-label">{hud.weather||'CLEAR'}</b> {hud.worldTime||'08:00'}</span>
}
function ExploreBoard({hud,onMissions,onBuild}){
  const route=findMission(hud.mission?.id)
  const found=(hud.visited||[]).length,relics=(hud.collected||[]).length
  return <div className="gp-board ex-board" data-testid="explore-board">
    <div className="gp-cell"><small><Compass size={11}/> DISTRICTS</small><strong data-testid="explore-districts">{found}<span>/{ZONES.length}</span></strong><div className="gp-bar"><i style={{width:`${found/ZONES.length*100}%`}}/></div></div>
    <div className="gp-cell"><small><Shield size={11}/> RELICS</small><strong data-testid="explore-relics">{relics}<span>/{RELICS.length}</span></strong><div className="gp-bar"><i style={{width:`${relics/RELICS.length*100}%`}}/></div></div>
    <div className="gp-cell gp-time"><small><Clock3 size={11}/> {route?'GATE '+(hud.mission.gate+1)+' / '+route.gates.length:'EXPLORING'}</small><strong data-testid="race-time">{formatTime(route?hud.elapsed-(hud.mission.start??hud.elapsed):hud.elapsed)}</strong><em>{route?.name||hud.zoneName||'VOXEL WILDS'}</em></div>
    <div className="gp-chips"><WeatherChip hud={hud}/><span><Coins size={11}/> {hud.coins||0}</span><span data-testid="bot-score"><Bot size={11}/> {hud.botsDefeated||0} KO</span><MissionButton hud={hud} onClick={onMissions}/><BuildButton onClick={onBuild}/></div>
  </div>
}
function RaceBoard({hud,practice,target,splits}){
  const index=(hud.splits?.length||0)-1
  const delta=!practice && !hud.mixedRules && splits?.[index] ? hud.splits[index]-splits[index] : null
  const laps=practice?1:LAPS_TO_WIN
  const pos=hud.position,field=hud.fieldSize||RIVALS.length+1
  return <div className="gp-board" data-testid="race-board">
    <div className={`gp-pos ${pos===1?'leader':''}`} data-testid="race-position"><small>{practice?'SOLO':'POS'}</small><strong>{practice?'Q':pos||'–'}</strong>{!practice&&<span>/{field}</span>}</div>
    <div className="gp-cell"><small><Flag size={11}/> LAP</small><strong>{hud.lap}<span>/{laps}</span></strong><div className="gp-bar"><i style={{width:`${Math.min(100,((hud.lap-1+hud.checkpoint/3)/laps)*100)}%`}}/></div></div>
    <div className="gp-cell gp-time"><small><Clock3 size={11}/> TIME</small><strong data-testid="race-time">{formatTime(hud.elapsed)}</strong><em>{delta!=null&&hud.elapsed-hud.splits[index]<2.5 ? `SPLIT ${delta>0?'+':''}${delta.toFixed(2)}s` : `${target?'BEAT':'BEST'} ${formatTime(target||hud.bestLap)}`}</em></div>
    <div className="gp-chips"><span className={hud.wrongWay?'gp-wrong-way':''}>{hud.wrongWay?'TURN AROUND':hud.driftCharge>=.99?'RELEASE':hud.checkpoint===2?'FINISH':'GATE '+(hud.checkpoint+1)}</span><WeatherChip hud={hud}/><span><Coins size={11}/> {hud.coins||0}/{COINS.length}</span></div>
  </div>
}
function DifficultyPicker({value,onChange}){
  return <div className="gp-difficulty" role="radiogroup" aria-label="Rival difficulty">{Object.values(DIFFICULTY).map(d=>
    <button key={d.id} type="button" role="radio" aria-checked={value===d.id} data-testid={`difficulty-${d.id}`} className={value===d.id?'selected':''} onClick={()=>onChange(d.id)}><b>{d.label}</b><small>{d.note}</small></button>)}</div>
}
function IntroCard({onPractice,ghostOn,toggleGhost,challenge,challengeActive,loaded,onStart,onExplore,mobile,onInstall,canInstall,difficulty,onDifficulty,best,onHome}){
  const battling=useBattleEnabled()
  const hasGhost=challengeActive?challenge.ghost.length:best?.ghost
  return <div className="dialog-backdrop intro-backdrop"><div className="intro-panel">
    {onHome&&<button className="home-button intro-home" onClick={onHome} data-testid="intro-home"><ArrowLeft size={16}/><span>ALL MODES</span></button>}
    <div className="card-eyebrow"><span className="green-dot"/> GRAND PRIX · VOXEL VALLEY</div>
    <div className="intro-heading"><span>RACE THE</span><strong>BLOCKS.</strong></div>
    <p className="intro-copy">Three laps against {RIVALS.length} rivals on a six-lane circuit. {battling?'Grab ? boxes for power-ups.':'Drive a clean line in Classic.'} Collect coins for garage credits.</p>
    <div className="map-details"><div><span>FIELD</span><strong>{RIVALS.length+1} KARTS</strong></div><div><span>DISTANCE</span><strong>{LAPS_TO_WIN} LAPS</strong></div><div><span>YOUR BEST</span><strong data-testid="gp-best">{best?`${ordinal(best.position)} · ${formatTime(best.time)}`:'—'}</strong></div></div>
    {challenge&&<div className="gp-outcome gp-challenge" data-testid="gp-challenge">{challengeActive?'BEAT '+formatTime(challenge.time):'CHALLENGE PAUSED'} · {challenge.difficulty.toUpperCase()} · {challenge.rules.toUpperCase()}{challenge.frontRow?' · FRONT ROW':''}</div>}
    <DifficultyPicker value={difficulty} onChange={onDifficulty}/>
    <BattleChoice/>
    <div className="gp-options">
      <button type="button" disabled={!loaded} onClick={onPractice} data-testid="start-practice">PRACTICE LAP<small>{challengeActive?'Solo warm-up':'Qualify for front row'}</small></button>
      <button type="button" data-testid="ghost-toggle" aria-pressed={!!hasGhost&&ghostOn} disabled={!hasGhost} onClick={toggleGhost}>
        {challengeActive?'FRIEND':'PERSONAL'} GHOST{hasGhost?(ghostOn?' ON':' OFF'):''}
        <small>{hasGhost?formatTime(challengeActive?challenge.time:best.fastest):challengeActive?'Time target only':'Finish a race to unlock'}</small>
      </button>
    </div>
    <div className="intro-actions"><button className="primary-button" onClick={onStart} disabled={!loaded} data-testid="start-race"><Flag size={17}/>{loaded?`RACE ${LAPS_TO_WIN} LAPS`:'LOADING THE WORLD'}<span>↗</span></button>
      <button className="secondary-button intro-race-button" onClick={onExplore} disabled={!loaded} data-testid="start-explore"><Compass size={16}/> EXPLORE OPEN WORLD</button></div>
    <p className="intro-hint">{loaded?(mobile?'TIP · LANDSCAPE GIVES THE WIDEST VIEW':'PRESS ENTER TO START'):'Loading the voxel world and racing physics…'}</p>
    {mobile&&<button className="install-secondary" onClick={onInstall}><Download size={16}/>{canInstall?'INSTALL GAME ON PHONE':'HOW TO INSTALL ON GALAXY'}</button>}
  </div><div className="intro-lower"><div className="keys-row"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>DRIVE</span><span className="hint-divider"/><kbd>SPACE</kbd><span>DRIFT</span><span className="hint-divider"/><kbd>C</kbd><span>CAMERA</span></div></div></div>
}
function RaceResults({target,splits,ghost,mixed,rules,frontRow,awards,onSetup,results,elapsed,bestLap,coins,record,difficulty,onRestart,onHome}){
  const me=results?.findIndex(r=>r.player)??-1,place=me+1
  const [manual,setManual]=useState('')
  const [shareNote,setShareNote]=useState('SHARE RESULT')
  const share=async()=>{const outcome=await shareGrandPrixResult({position:place,fieldSize:results?.length??8,time:elapsed,difficulty,rules,frontRow,splits,ghost});setManual(outcome.status==='manual'?outcome.url:'');setShareNote(outcome.status==='shared'?'SHARED':outcome.status==='copied'?'LINK COPIED':outcome.status==='cancelled'?'SHARE RESULT':'COPY LINK BELOW')}
  const title=place===1?<>YOU <em>WON!</em></>:place>0&&place<=3?<>{ordinal(place)} <em>PLACE.</em></>:place>0?<>{ordinal(place)} <em>PLACE</em></>:<>RACE <em>COMPLETE.</em></>
  return <div className="dialog-backdrop"><div className="final-panel gp-results" data-testid="race-results" data-position={place}>
    <div className={`result-medal ${place>0&&place<=3?`podium-${place}`:''}`}><Trophy size={32}/></div>
    <div className="card-eyebrow">VOXEL VALLEY GRAND PRIX · FINAL STANDINGS</div>
    <h1>{title}</h1>
    {record&&<p className="gp-record" data-testid="gp-record">{record}</p>}
    {target&&!mixed&&<div className="gp-outcome" data-testid="challenge-outcome">{elapsed<target?'CHALLENGE WON':'TARGET '+formatTime(target)} · {Math.abs(elapsed-target).toFixed(2)}s {elapsed<target?'ahead':'behind'}</div>}
    {awards?.saved&&<div className="gp-outcome" data-testid="gp-awards">+{awards.xp} XP · +{awards.credits} CREDITS · LEVEL {awards.level}</div>}
    {results&&<ol className="gp-standings">{results.map((r,i)=><li key={r.id} className={r.player?'me':''}><span className="gp-place">{i+1}</span><i style={{background:r.color}}/><b>{r.name}</b><span className="gp-gap">{r.projected&&<small title="Projected finish time">EST.</small>}{i===0?formatTime(r.time):`+${(r.time-results[0].time).toFixed(2)}s`}</span></li>)}</ol>}
    <div className="finish-grid"><div><small>RACE TIME</small><strong>{formatTime(elapsed)}</strong></div><div><small>BEST LAP</small><strong>{formatTime(bestLap)}</strong></div><div><small>COINS</small><strong>{coins}</strong></div></div>
    <div className="finish-actions"><button className="primary-button" onClick={onRestart} data-testid="race-again"><RotateCcw size={17}/> RACE AGAIN</button>{!mixed&&<button className="secondary-button" onClick={share} data-testid="share-result"><Share2 size={17}/> {shareNote}</button>}<button className="secondary-button" onClick={onSetup} data-testid="gp-setup">RACE SETUP</button>{onHome&&<button className="secondary-button" onClick={onHome}><Home size={17}/> HOME</button>}</div>
    {manual&&<input className="gp-link" readOnly aria-label="Copy challenge link" onFocus={e=>e.target.select()} value={manual}/>}
  </div></div>
}
function CenterDialog({type,elapsed,bestLap,coins,onContinue,onRestart,onExplore,mode,onHome}){
  const finished=type==='finished'
  return <div className="dialog-backdrop"><div className="final-panel">
    <div className="result-medal">{finished?<Trophy size={32}/>:<Pause size={30}/>}</div>
    <div className="card-eyebrow">{finished?'RACE COMPLETE':mode==='explore'?'EXPLORATION PAUSED':'RACE PAUSED'}</div>
    <h1>{finished?<>VOXEL VALLEY <em>CONQUERED.</em></>:<>TAKE A <em>BREATHER.</em></>}</h1>
    <p>{finished?'You cleared every checkpoint and completed all three laps. Your time is on the board.':mode==='explore'?'Your explorer is parked. Resume discovering the world whenever you are ready.':'The timer is frozen. Return to the race whenever you are ready.'}</p>
    <div className="finish-grid"><div><small>RACE TIME</small><strong>{formatTime(elapsed)}</strong></div><div><small>BEST LAP</small><strong>{formatTime(bestLap)}</strong></div><div><small>COINS</small><strong>{coins}</strong></div></div>
    <div className="finish-actions">{!finished&&<button className="primary-button" onClick={onContinue}><Play fill="currentColor" size={17}/> {mode==='explore'?'RESUME EXPLORING':'RESUME RACE'}</button>}<button className={finished?'primary-button':'secondary-button'} onClick={onRestart}><RotateCcw size={17}/> {mode==='explore'?'RETURN TO START':'RACE AGAIN'}</button>{finished&&<button className="secondary-button" onClick={onExplore}><Compass size={17}/> EXPLORE WORLD</button>}{!finished&&onHome&&<button className="secondary-button" onClick={onHome} data-testid="pause-home"><Home size={17}/> HOME</button>}</div>
  </div></div>
}

function WorldApp({onHome,challenge}){
  const inputRef=useRef({...INPUT_DEFAULT})
  const [loaded,setLoaded]=useState(false),[phase,setPhase]=useState('ready'),[mode,setMode]=useState('race')
  const [showMap,setShowMap]=useState(false),[warpRequest,setWarpRequest]=useState(null),[talkRequest,setTalkRequest]=useState(0)
  const [weatherPreviewRequest,setWeatherPreviewRequest]=useState(null),[resetToken,setResetToken]=useState(0)
  const [countdownValue,setCountdownValue]=useState(3),[cameraMode,setCameraMode]=useState('chase')
  const [showHow,setShowHow]=useState(false),[showSettings,setShowSettings]=useState(false),[showInstallHelp,setShowInstallHelp]=useState(false)
  const [installPrompt,setInstallPrompt]=useState(null),[standalone,setStandalone]=useState(false)
  const mobile=isCoarsePointer()
  const [difficulty,setDifficulty]=useState(()=>{if(challenge)return challenge.difficulty;try{return safeDifficulty(localStorage.getItem('anik-difficulty'))}catch{return 'normal'}})
  const [practice,setPractice]=useState(false)
  const [qualified,setQualified]=useState(false)
  const [ghostOn,setGhostOn]=useState(true)
  const [awards,setAwards]=useState(null)
  const savedRace=useRef(null)
  const rules=useBattleEnabled()?'battle':'classic'
  const challengeActive=challenge?.difficulty===difficulty&&challenge.rules===rules
  const frontRow=mode==='race'&&!practice&&(challengeActive?challenge.frontRow:qualified)
  const goal=qualifyingTime(difficulty)
  const best=useMemo(()=>loadRaceBest({difficulty,rules,frontRow}),[difficulty,rules,frontRow,resetToken])
  const trace=useMemo(()=>challengeActive?challenge.ghost:unpackGhost(best?.ghost,best?.fastest),[challengeActive,challenge,best])
  const [record,setRecord]=useState(null)
  const [quality,setQuality]=useState(()=>{try{return safeStoredQuality(localStorage.getItem('anik-quality'))}catch{return 'auto'}})
  const {haptics,voice,chatter:chatVoice,engine,sfx,music,autoGas}=usePreferences()
  const hapticsRef=useRef(haptics);hapticsRef.current=haptics
  const announcer=useRef(null);if(!announcer.current)announcer.current=createAnnouncer(import.meta.env.BASE_URL)
  const sound=useRef(null);if(!sound.current)sound.current=createSoundEngine(import.meta.env.BASE_URL)
  const chatter=useRef(null);if(!chatter.current)chatter.current=createChatter(import.meta.env.BASE_URL)
  const [chat,setChat]=useState(null),chatTime=useRef(null)
  const [station,setStation]=useState(readStation)
  const [nowPlaying,setNowPlaying]=useState(null),nowPlayingTime=useRef(null)
  const tuneRadio=useCallback(id=>{
    saveStation(id)
    setStation(id);setPreferences({music:true})
    window.dispatchEvent(new Event('anik-radio'))
    setNowPlaying({id:Math.random(),...stationById(id)})
    if(nowPlayingTime.current)clearTimeout(nowPlayingTime.current)
    nowPlayingTime.current=setTimeout(()=>setNowPlaying(null),2600)
  },[])
  const stationRef=useRef(station);stationRef.current=station
  const cycleRadio=useCallback(()=>tuneRadio(nextStation(stationRef.current)),[tuneRadio])
  const budget=useAdaptiveBudget(quality,phase==='racing'||phase==='exploring')
  const [hud,setHud]=useState({lap:1,checkpoint:0,speed:0,elapsed:0,bestLap:null,coins:0,collisions:0,countdown:3,visited:[],collected:[],zoneName:'VOXEL VALLEY',botsDefeated:0,smashScore:0,rivalsActive:RIVALS.length,wildlifeActive:8,worldTime:'08:00',weather:'CLEAR',daylight:1,windSpeed:0,submersion:0,inWater:false})
  const [toast,setToast]=useState(null),toastTime=useRef(null)
  const start=useCallback(()=>{
    if(loaded&&(phase==='ready'||phase==='finished')){
      if(mobile&&screen.orientation?.lock)screen.orientation.lock('landscape').catch(()=>{})
      if(phase==='finished')setResetToken(x=>x+1)
      setPractice(false);setMode('race');setWarpRequest(null);setPhase('countdown');setToast(null)
    }
  },[loaded,phase,mobile])
  const beginPractice=()=>{
    if(!loaded)return
    inputRef.current={...INPUT_DEFAULT};setPractice(true);setQualified(false)
    setResetToken(x=>x+1);setPhase('countdown')
  }
  const raceSetup=()=>{
    inputRef.current={...INPUT_DEFAULT};setPractice(false);setQualified(false)
    setResetToken(x=>x+1);setPhase('ready')
    const url=new URL(location.href)
    if(url.searchParams.get('source')==='shortcut-explore'){
      url.searchParams.delete('source')
      history.replaceState(history.state,'',url)
    }
  }
  const startExplore=useCallback(()=>{
    if(!loaded)return
    if(mobile&&screen.orientation?.lock)screen.orientation.lock('landscape').catch(()=>{})
    inputRef.current={...INPUT_DEFAULT};setMode('explore');setWarpRequest(null)
    setResetToken(x=>x+1);setPhase('exploring');setShowMap(false);setToast(null)
  },[loaded,mobile])
  const startRaceMode=useCallback(()=>{
    if(!loaded)return
    setPractice(false);setQualified(false)
    inputRef.current={...INPUT_DEFAULT};setMode('race');setWarpRequest(null)
    setResetToken(x=>x+1);setPhase('countdown');setShowMap(false);setToast(null)
  },[loaded])
  useEffect(()=>{if(mode==='explore'){setPractice(false);setQualified(false)}},[mode])
  const restart=useCallback(()=>{setResetToken(x=>x+1);inputRef.current={...INPUT_DEFAULT};setPhase(mode==='explore'?'exploring':'countdown');setToast(null)},[mode])
  const togglePause=useCallback(()=>setPhase(s=>(s==='racing'||s==='exploring')?'paused':s==='paused'?(mode==='explore'?'exploring':'racing'):s),[mode])
  const toggleCamera=useCallback(()=>setCameraMode(c=>c==='chase'?'aerial':'chase'),[])
  const onBlur=useCallback(()=>setPhase(s=>s==='countdown'?'ready':(s==='racing'||s==='exploring')?'paused':s),[])
  const talk=useCallback(()=>{if(mode==='explore'&&phase==='exploring')setTalkRequest(n=>n+1)},[mode,phase])
  const openHow=()=>{setPhase(s=>(s==='racing'||s==='exploring')?'paused':s);setShowHow(true)}
  const openSettings=()=>{setPhase(s=>(s==='racing'||s==='exploring')?'paused':s);setShowSettings(true)}
  const openMap=tab=>{if(phase==='countdown')return;setPhase(s=>(s==='racing'||s==='exploring')?'paused':s);setShowMap({tab:tab==='missions'?'missions':'travel',resume:phase==='exploring'})}
  const closeMap=()=>{setShowMap(false);if(showMap.resume&&phase==='paused')togglePause()}
  const travelTo=(zoneId,missionId)=>{if(!loaded)return;inputRef.current={...INPUT_DEFAULT};setPractice(false);setMode('explore');setShowMap(false);setWarpRequest({zoneId,missionId,id:Date.now()});setPhase('exploring')}
  const enterFullscreen=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen?.();else await document.documentElement.requestFullscreen?.({navigationUI:'hide'})}catch{}
    try{await screen.orientation?.lock?.('landscape')}catch{}
  }
  const installGame=async()=>{
    if(installPrompt){try{await installPrompt.prompt();await installPrompt.userChoice}catch{};setInstallPrompt(null)}else setShowInstallHelp(true)
  }
  const onWorldEvent=useCallback((event,race)=>{
    if(event==='rival-chat'){
      // Rivals talk in their own voice; the bubble shows who said it.
      const rival=RIVALS.find(r=>r.id===race.chat.id)
      chatter.current.say(race.chat)
      if(hapticsRef.current&&navigator.vibrate&&race.chat.kind==='bump'){try{navigator.vibrate(18)}catch{}}
      setChat({key:Math.random(),name:rival?.name||race.chat.id.toUpperCase(),color:rival?.color||'#b7f85b',text:race.chat.text})
      if(chatTime.current)clearTimeout(chatTime.current)
      chatTime.current=setTimeout(()=>setChat(null),2600)
      return
    }
    const clip=announcerClipFor(event,race);if(clip)announcer.current.play(clip)
    const effect=sfxFor(({'mission-gate':'checkpoint-1','mission-complete':'finished',treasure:'relic'})[event]||event);if(effect)sound.current.play(effect)
    if(event==='finished')return
    if(hapticsRef.current&&navigator.vibrate){
      try{
        if(event==='wall'||event==='obstacle'||event==='npc-hit')navigator.vibrate(28)
        else if(event==='npc-smash')navigator.vibrate([35,35,60])
        else if(event==='water-splash'||event==='water-rescue')navigator.vibrate([24,32,56])
        else if(event==='checkpoint-1'||event==='checkpoint-2'||event==='lap')navigator.vibrate([24,45,24])
        else if(event==='coin'||event==='boost')navigator.vibrate(15)
      }catch{}
    }
    const details=phrases[event];if(!details)return
    setToast({id:Math.random(),...details,kind:event,heading:event==='villager-chat'?`${race.villagerName} SAYS`:details.heading,small:event==='villager-chat'?`${race.villagerLine}${race.firstMeeting?' · +2 COINS':''}`:event==='discovery'?(race.zoneName+' UNLOCKED'):event==='npc-smash'?`${race.npcName} DOWN · +${race.npcKind==='racer'?100:40} PTS`:event==='npc-hit'?`${race.npcName} · ${race.hitDamage||0} DAMAGE`:event==='weather-change'?`${race.weatherLabel} conditions ahead`:details.small})
    if(toastTime.current)clearTimeout(toastTime.current)
    toastTime.current=setTimeout(()=>setToast(null),event==='villager-chat'?4200:1250)
  },[])
  useEffect(()=>()=>{if(toastTime.current)clearTimeout(toastTime.current)},[])
  const workshop=useWorkshop()
  const building=phase==='building'
  const enterWorkshop=()=>{
    if(phase!=='exploring')return
    inputRef.current={...INPUT_DEFAULT}
    setToast(null)
    setPhase('building')
  }
  const exitWorkshop=()=>{
    inputRef.current={...INPUT_DEFAULT}
    setPhase('exploring')
  }
  useKeyboard(inputRef,{building,showMap,closeMap,start,restart,togglePause,toggleCamera,onBlur,openMap,startExplore,startRaceMode,talk,nextStation:cycleRadio})
  useEffect(()=>{if(!loaded||phase!=='ready')return;if(new URLSearchParams(window.location.search).get('source')==='shortcut-explore')startExplore()},[loaded,phase,startExplore])
  useEffect(()=>{try{localStorage.setItem('anik-quality',quality)}catch{}},[quality])
  useEffect(()=>{try{localStorage.setItem('anik-difficulty',difficulty)}catch{}},[difficulty])
  // Personal bests are saved once per finished race.
  useEffect(()=>{
    if(phase!=='finished'||mode!=='race'||!hud.results)return
    if(practice||savedRace.current===hud.runId)return
    savedRace.current=hud.runId
    const place=hud.results.findIndex(r=>r.player)+1
    const reward=awardProgress({mode:'gp',id:hud.runId,rank:place,coins:hud.coins,laps:LAPS_TO_WIN,track:'valley'})
    setAwards(reward)
    if(hud.mixedRules){setRecord('RULES CHANGED · UNRANKED');return}
    const saved=recordResult({position:place,time:hud.elapsed,bestLap:hud.bestLap,difficulty,rules,frontRow,splits:hud.splits,ghost:hud.ghost})
    setRecord(saved.message)
  },[phase,mode,hud.results])
  useEffect(()=>{if(phase!=='finished'){setRecord(null);setAwards(null)}},[phase])
  useEffect(()=>{try{localStorage.setItem('anik-haptics',haptics?'on':'off')}catch{}},[haptics])
  useEffect(()=>{sound.current.setSfxEnabled(sfx);try{localStorage.setItem('anik-sfx',sfx?'on':'off')}catch{}},[sfx])
  useEffect(()=>{sound.current.setStation(station)},[station])
  useEffect(()=>()=>{if(nowPlayingTime.current)clearTimeout(nowPlayingTime.current)},[])
  useEffect(()=>{sound.current.setMusicEnabled(music);try{localStorage.setItem('anik-music',music?'on':'off')}catch{}},[music])
  const soundtrack=musicScene(phase,{boosting:hud.boostTimer>0,lap:hud.lap,laps:practice?1:LAPS_TO_WIN})
  useEffect(()=>{sound.current.setMusicState(loaded,soundtrack)},[loaded,soundtrack])
  useEffect(()=>{
    if(['paused','building','ready','countdown'].includes(phase)){
      announcer.current.stop()
      chatter.current.stop()
    }
  },[phase])
  useEffect(()=>{sound.current.setEngine(hud.speed||0,hud.boostTimer>0,engine&&(phase==='racing'||phase==='exploring'),phase==='exploring'&&!hud.inWater?hud.zoneName:null)},[hud.speed,hud.boostTimer,hud.inWater,hud.zoneName,phase,engine])
  useEffect(()=>()=>{if(chatTime.current)clearTimeout(chatTime.current);sound.current.dispose();announcer.current.setEnabled(false);chatter.current.setEnabled(false)},[])
  useEffect(()=>{chatter.current.setEnabled(chatVoice)},[chatVoice])
  useEffect(()=>{announcer.current.setEnabled(voice);try{localStorage.setItem('anik-voice',voice?'on':'off')}catch{}},[voice])
  useEffect(()=>{
    // Audio may only start after a user gesture; the first tap or key press unlocks it.
    const unlock=()=>{sound.current.unlock();announcer.current.unlock();chatter.current.unlock()}
    if(audioReady())unlock()
    const hidden=()=>{
      if(document.hidden){announcer.current.stop();chatter.current.stop();sound.current.suspend()}
      else sound.current.resume()
    }
    window.addEventListener('pointerdown',unlock);window.addEventListener('keydown',unlock);document.addEventListener('visibilitychange',hidden)
    return()=>{window.removeEventListener('pointerdown',unlock);window.removeEventListener('keydown',unlock);document.removeEventListener('visibilitychange',hidden)}
  },[])
  useEffect(()=>{
    const handler=e=>{e.preventDefault();setInstallPrompt(e)},installed=()=>{setStandalone(true);setInstallPrompt(null)}
    setStandalone(window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true)
    window.addEventListener('beforeinstallprompt',handler);window.addEventListener('appinstalled',installed)
    return()=>{window.removeEventListener('beforeinstallprompt',handler);window.removeEventListener('appinstalled',installed)}
  },[])
  useEffect(()=>{
    if((phase!=='racing'&&phase!=='exploring')||!navigator.wakeLock?.request)return
    let lock,released=false
    navigator.wakeLock.request('screen').then(l=>{if(released)l.release().catch(()=>{});else lock=l}).catch(()=>{})
    return()=>{released=true;lock?.release?.().catch(()=>{})}
  },[phase])
  useEffect(()=>{
    if(phase!=='countdown')return
    const tick=value=>{setCountdownValue(value);announcer.current.play(COUNTDOWN_CLIPS[value]);sound.current.play(value?'countLow':'countHigh')}
    tick(3)
    const timers=[window.setTimeout(()=>tick(2),1000),window.setTimeout(()=>tick(1),2000),window.setTimeout(()=>{tick(0);setPhase('racing')},3000)]
    return()=>timers.forEach(window.clearTimeout)
  },[phase,resetToken])
  const isRacing=phase==='racing'||phase==='exploring',exploring=mode==='explore'
  return <div className={`app-shell ${exploring?'mode-explore':'gp-race'}`}>
    <div className="world-layer"><RacingScene workshop={workshop} practice={practice&&mode==='race'} frontRow={frontRow} ghost={ghostOn?trace:null} onReady={setLoaded} phase={phase} mode={mode} warpRequest={warpRequest} inputRef={inputRef} setHud={setHud} hudCollected={hud.collected} mission={hud.mission} secrets={hud.secrets} resetToken={resetToken} difficulty={difficulty} talkRequest={talkRequest} weatherPreviewRequest={weatherPreviewRequest} quality={quality} budget={budget} cameraMode={cameraMode} onPhase={setPhase} onEvent={onWorldEvent}/></div>
    {building?<WorkshopControls plot={workshop} onExit={exitWorkshop}/>:<>
    <div className="atmospheric-vignette"/>
    <header className="top-bar">
      <div className="brand-block">{onHome?<button className="home-button" onClick={onHome} aria-label="Back to home" data-testid="back-home"><ArrowLeft size={18}/><span>HOME</span></button>:null}<div className="brand-mark">A<span>▰</span></div><div className="brand-wordmark"><strong>ANIK<span> / </span>BLOCK RACERS</strong><small>BUILD THE SPEED.</small></div></div>
      <div className="top-track-pill"><span className="pill-circle"/><div><span>{exploring?'FREE ROAM':'NOW RACING'}</span><strong>{exploring?hud.zoneName||'OPEN WORLD':'VOXEL VALLEY'}</strong></div><i>{exploring?'12 WALKING VILLAGERS':`${RIVALS.length} AI RIVALS`}</i></div>
      <div className="top-buttons"><button title="Open world map (M)" aria-label="Open world map" data-testid="open-map" disabled={phase==='countdown'} onClick={openMap}><MapIcon size={19}/></button><button title={exploring?'Return to 3-lap race':'Explore open world'} aria-label={exploring?'Return to race':'Explore open world'} data-testid="switch-mode" onClick={exploring?startRaceMode:startExplore}>{exploring?<Flag size={19}/>:<Compass size={19}/>}</button><button title="How to play" aria-label="How to play" disabled={phase==='countdown'} onClick={openHow}><CircleHelp size={19}/></button><button title="Galaxy graphics and controls" aria-label="Graphics and controls settings" data-testid="open-settings" disabled={phase==='countdown'} onClick={openSettings}><Settings2 size={19}/></button><button title="Switch radio station (N)" aria-label="Switch radio station" data-testid="radio-next" onClick={cycleRadio}><Radio size={19}/></button><button title="Switch camera (C)" aria-label="Switch racing camera" onClick={toggleCamera}><Camera size={19}/></button><button title="Pause or resume (P)" aria-label="Pause or resume race" disabled={phase==='ready'||phase==='finished'||phase==='countdown'} onClick={togglePause}>{phase==='paused'?<Play size={19}/>:<Pause size={19}/>}</button></div>
    </header>
    <main data-testid="world-hud" data-position={hud.position||""} data-world-x={hud.x} data-world-z={hud.z} className="hud" aria-live="off">
      {hud.inWater&&<div className="water-hud" data-testid="water-status"><Waves size={15}/><strong>SUBMERGING {Math.round((hud.submersion||0)*100)}%</strong><span>RESCUE IN {Math.max(0,4.1-(hud.waterTimer||0)).toFixed(1)}s</span></div>}
      {!exploring&&<RaceBoard hud={hud} practice={practice} splits={challengeActive?challenge.splits:best?.splits} target={practice?(challengeActive?null:goal):challengeActive?challenge.time:ghostOn&&best?.ghost?best.fastest:null}/>}
      {!exploring&&<div className="gp-map-card"><RaceMinimap checkpoint={hud.checkpoint} x={hud.x} z={hud.z} yaw={hud.yaw} dots={hud.rivalDots}/></div>}
      {exploring&&<ExploreBoard onBuild={enterWorkshop} hud={hud} onMissions={()=>openMap('missions')}/>}
      {exploring&&<button type="button" className="gp-map-card ex-map-card" disabled={phase==='countdown'} onClick={openMap} aria-label="Open the full world map" data-testid="explore-map-card"><ExploreMinimap mission={hud.mission} x={hud.x} z={hud.z} yaw={hud.yaw} visited={hud.visited} collected={hud.collected} dots={hud.rivalDots}/></button>}
      <div className="bottom-left"><div className="waypoint"><span className="waypoint-icon">{exploring?<Compass size={17}/>:<Activity size={17}/>}</span><div><small>{exploring?'NOW EXPLORING':'ACTIVE CIRCUIT'}</small><strong>{exploring?hud.zoneName||'VOXEL WILDS':<>VOXEL VALLEY <span>01</span></>}</strong></div></div><div className="control-strip"><div><kbd>W</kbd><span>GAS</span></div><div><kbd>A</kbd><kbd>D</kbd><span>STEER</span></div><div><kbd>S</kbd><span>BRAKE</span></div><div><kbd>SPACE</kbd><span>DRIFT</span></div></div></div>
      <div className="bottom-right"><div className="gear-display"><span>DRIVE MODE</span><strong>{hud.speed<-.5?'REV':hud.boostTimer>0?'TURBO':'SPORT'}</strong></div><Speedometer speed={hud.speed||0} boost={hud.boostTimer>0}/></div>
      {exploring&&isRacing&&hud.nearbyVillager&&<button className="villager-talk-button" data-testid="talk-villager" onClick={talk} disabled={Math.abs(hud.speed)>4.5} aria-label={`Talk to ${hud.nearbyVillager.name}`}><MessageCircle size={15}/><span>{Math.abs(hud.speed)>4.5?'SLOW TO TALK':`TALK TO ${hud.nearbyVillager.name}`}</span><small>+2 COINS FIRST HELLO</small></button>}
      {practice&&!exploring&&isRacing&&<PracticeCoach hud={hud} skip={startRaceMode}/>}
      {(isRacing||phase==='countdown')&&<div className="mobile-controls" aria-label="Touch racing controls"><div className="mobile-steer"><TouchButton action="left" label="Steer left" inputRef={inputRef}><ArrowLeft/></TouchButton><TouchButton action="right" label="Steer right" inputRef={inputRef}><ArrowRight/></TouchButton></div><div className="mobile-pedals"><TouchButton action="drift" label="Drift while turning" inputRef={inputRef} variant="drift">DRIFT</TouchButton><TouchButton action="backward" label="Brake or reverse" inputRef={inputRef} variant="brake"><ArrowDown/></TouchButton><TouchButton action="forward" label="Accelerate" inputRef={inputRef} variant="gas"><ArrowUp/><small>GAS</small></TouchButton></div></div>}
    </main>
    </>}
    {chat&&isRacing&&<div className="rival-chat" key={chat.key} role="status" data-testid="rival-chat" style={{'--rival':chat.color}}><b>{chat.name}</b><span>“{chat.text}”</span></div>}
    {!building&&nowPlaying&&<div className="now-playing" key={nowPlaying.id} role="status" data-testid="now-playing"><Radio size={18}/><div><small>NOW PLAYING · {nowPlaying.genre}</small><strong>{nowPlaying.name}</strong></div></div>}
    {toast&&isRacing&&<div className={`event-toast ${toast.color} ${toast.kind||''}`} key={toast.id}><strong>{toast.heading}</strong><small>{toast.small}</small></div>}
    {phase==='racing'&&hud.elapsed<.45&&<div className="countdown-overlay gp-go"><strong>GO!</strong></div>}
    {phase==='countdown'&&<div className="countdown-overlay"><small>{practice?'SOLO PRACTICE':frontRow?'FRONT ROW':'GET READY'}</small><strong>{countdownValue>0?countdownValue:'GO!'}</strong><span>{autoGas?'AUTO GAS · STEER TO RACE':mobile?'HOLD GAS TO ACCELERATE':'HOLD W TO ACCELERATE'}</span></div>}
    {phase==='ready'&&<IntroCard challenge={challenge} challengeActive={challengeActive} ghostOn={ghostOn} toggleGhost={()=>setGhostOn(x=>!x)} onPractice={beginPractice} loaded={loaded} onStart={start} onExplore={startExplore} mobile={mobile} onInstall={installGame} canInstall={!!installPrompt&&!standalone} difficulty={difficulty} onDifficulty={setDifficulty} best={best} onHome={onHome}/>}
    {phase==='finished'&&mode==='race'&&practice&&<PracticeResult time={hud.elapsed} goal={goal} locked={challengeActive} onHome={onHome} onRepeat={beginPractice} onRace={()=>{setQualified(hud.elapsed<=goal);start()}}/>}
    {phase==='finished'&&mode==='race'&&!practice&&<RaceResults splits={hud.splits} target={challengeActive?challenge.time:null} mixed={hud.mixedRules} awards={awards} rules={rules} frontRow={frontRow} ghost={hud.ghost} onSetup={raceSetup} results={hud.results} elapsed={hud.elapsed} bestLap={hud.bestLap} coins={hud.coins} record={record} difficulty={difficulty} onRestart={restart} onHome={onHome}/>}
    {(phase==='paused'||(phase==='finished'&&mode!=='race'))&&<CenterDialog type={phase} mode={mode} elapsed={hud.elapsed} bestLap={hud.bestLap} coins={hud.coins} onContinue={togglePause} onRestart={restart} onExplore={startExplore} onHome={onHome}/>}
    {showMap&&<JourneyMap hud={hud} initialTab={showMap.tab} onClose={closeMap} onTravel={travelTo} onReset={startExplore}/>}
    {showSettings&&<div className="help-backdrop settings-backdrop" onClick={()=>setShowSettings(false)}><div className="help-panel settings-panel" onClick={e=>e.stopPropagation()}><div className="help-top"><h2>GALAXY SETTINGS</h2><button onClick={()=>setShowSettings(false)} aria-label="Close settings"><X/></button></div><p>Choose the best 3D performance for your phone. Original 16-pixel textures and chunked voxel scenery are enabled in every preset.</p><div className="mobile-setting-caption"><GaugeCircle size={18}/> GRAPHICS QUALITY</div><div className="quality-options" role="group" aria-label="Graphics quality">{QUALITY_OPTIONS.map(q=><button key={q} data-testid={`quality-${q}`} className={quality===q?'selected':''} aria-pressed={quality===q} onClick={()=>setQuality(q)}>{q.toUpperCase()}</button>)}</div><p className="quality-explain">Current renderer: {budget.label}. Render scale: {budget.dpr.toFixed(2)}×. {quality==='auto'?'Automatically chosen using available device hints.':''}</p><BattleChoice/><div className="weather-preview-actions"><button data-testid="next-weather" onClick={()=>setWeatherPreviewRequest(old=>({id:(old?.id||0)+1,kind:'weather'}))}><CloudRain size={15}/> NEXT WEATHER</button><button data-testid="preview-night" onClick={()=>setWeatherPreviewRequest(old=>({id:(old?.id||0)+1,kind:'night'}))}><Moon size={15}/> PREVIEW NIGHT</button></div><PlayerOptions radio={false}/><div className="quality-options radio-options" role="group" aria-label="Radio station">{RADIO_STATIONS.map(s=><button key={s.id} data-testid={`radio-${s.id}`} className={music&&station===s.id?'selected':''} aria-pressed={music&&station===s.id} onClick={()=>tuneRadio(s.id)}>{s.name}<small>{s.genre}</small></button>)}</div><button className="settings-row-button" onClick={enterFullscreen}><Maximize2 size={20}/> FULLSCREEN / LANDSCAPE <span>OPEN</span></button><button className="settings-row-button" onClick={installGame}><Download size={20}/> INSTALL TO HOME SCREEN <span>{standalone?'INSTALLED':installPrompt?'INSTALL':'HELP'}</span></button><button className="primary-button" onClick={()=>setShowSettings(false)}>BACK TO RACE <Check size={16}/></button></div></div>}
    {showInstallHelp&&<div className="help-backdrop settings-backdrop" onClick={()=>setShowInstallHelp(false)}><div className="help-panel" onClick={e=>e.stopPropagation()}><div className="help-top"><h2>INSTALL ON SAMSUNG</h2><button onClick={()=>setShowInstallHelp(false)} aria-label="Close installation help"><X/></button></div><p>Open the game over HTTPS in <strong>Samsung Internet</strong> or <strong>Chrome</strong>. Tap the browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>. Launch ANIK Racers from your Apps screen to play full screen.</p><p>Rotate the phone horizontally. The first play loads the 3D models; later launches can reuse cached game assets.</p><button className="primary-button" onClick={()=>setShowInstallHelp(false)}>GOT IT <Check size={16}/></button></div></div>}
    {showHow&&<div className="help-backdrop" onClick={()=>setShowHow(false)}><div className="help-panel how-panel" onClick={e=>e.stopPropagation()} role="dialog" aria-label="How to play"><div className="help-top"><h2>HOW TO PLAY</h2><button onClick={()=>setShowHow(false)} aria-label="Close help"><X size={21}/></button></div>
      <div className="how-grid">
        <section><h3><Flag size={15}/> GRAND PRIX</h3><p>Three laps against {RIVALS.length} rivals. Pass checkpoints 1 and 2 before the line; the board shows your place and the map shows everyone. Pick EASY, NORMAL or HARD on the start screen.</p></section>
        <section><h3><Gauge size={15}/> DRIVING</h3><p>Hold GAS and steer. Hold DRIFT in a turn until the sparks turn gold, then release for turbo. Lime pads boost speed. Each coin earns five credits at the finish.</p></section>
        <section><h3><Shield size={15}/> POWER-UPS</h3><p>Drive through a rainbow ? box: TURBO boosts, SHIELD blocks blasts for 6 s, ROCKET homes on the kart ahead, OIL spins out whoever follows. BOMB throws ahead, MINE drops behind.</p></section>
        <section><h3><Compass size={15}/> EXPLORE</h3><p>Open the map (M) to travel, start a timed mission or check your journal for hidden chests. Drive to glowing relics. Slow down and tap TALK (T) to meet villagers. Discoveries save on this device.</p></section>
      </div>
      {!mobile&&<div className="help-table"><div><kbd>W</kbd><kbd>↑</kbd><span>Accelerate</span></div><div><kbd>S</kbd><kbd>↓</kbd><span>Brake / reverse</span></div><div><kbd>A</kbd><kbd>D</kbd><span>Steer</span></div><div><kbd>SPACE</kbd><span>Drift</span></div><div><kbd>B</kbd><kbd>Q/V</kbd><kbd>F</kbd><span>Bomb · mine · power-up</span></div><div><kbd>C</kbd><span>Camera</span></div><div><kbd>M</kbd><span>Map</span></div><div><kbd>N</kbd><span>Radio</span></div><div><kbd>P</kbd><kbd>ESC</kbd><span>Pause</span></div><div><kbd>R</kbd><span>Restart</span></div></div>}
      <button className="primary-button" onClick={()=>setShowHow(false)}>GOT IT <Check size={16}/></button></div></div>}
  </div>
}

export default function App({onHome}){
  const [challenge]=useState(()=>readGrandPrixChallenge(location.href))
  return <BattleProvider initialEnabled={challenge?.rules!=='classic'}><WorldApp challenge={challenge} onHome={onHome}/><BattleHud/></BattleProvider>
}
