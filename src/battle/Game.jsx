import {PlayerOptions,usePreferences} from '../PlayerOptions.jsx'
import {useModeAudio} from '../game/useModeAudio.js'
import {useAdaptiveBudget} from '../game/adaptive.js'
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,ArrowUp,ArrowDown,Play,Pause,RotateCcw,Flag,Camera,Settings2,X,Shield,Bomb,TriangleAlert,HeartPulse} from 'lucide-react'
import BattleScene,{battleHud} from './Scene.jsx'
import {BATTLE_TRACKS,battleTrack} from './tracks.js'
import {LEVEL_ART} from './levelArt.js'
import {createBattle,battleRanking} from './simulation.js'
import {ITEM_LABELS} from './itemKinds.js'
import {createChatter} from '../game/chatter.js'
const ITEM_ICONS={turbo:'»',shield:'◎',rocket:'➤',oil:'◍'}
import {normalizeLaps,normalizeWeather,WEATHER_OPTIONS,parseRacePreferences} from './weather.js'
import {safeStoredQuality} from '../game/mobile.js'
import './styles.css'
import '../studio/studio.css'
import Garage from '../studio/Garage.jsx'
import TrackEditor from '../studio/TrackEditor.jsx'
import Leaderboard from '../studio/Leaderboard.jsx'
import Multiplayer from '../studio/Multiplayer.jsx'
import {readGarage,persistGarage,awardRace} from '../studio/garage.js'
import {recordBattleResult} from '../studio/leaderboards.js'
import {DrivingSetup,readDriving,guideMessage} from './DrivingSetup.jsx'
import {decodeBlueprint,blueprintSpec,readBlueprints} from '../studio/builder.js'
import {registerBuiltTrack} from './tracks.js'
import {canAct,raceName} from '../studio/raceSync.js'
import {useFriendRace} from '../studio/useFriendRace.js'
import {FriendLobby,FriendStatus} from '../studio/FriendStatus.jsx'
import {awardProgress} from '../progress/career.js'
import ReplayViewer from '../studio/ReplayViewer.jsx'
import {createRaceReplay} from '../studio/replay.js'
import {inviteFromHash} from '../studio/rooms.js'
const EMPTY={forward:false,backward:false,left:false,right:false,drift:false,bomb:false,mine:false,item:false}
const fresh=(id,laps=3,weather='dynamic',garage=null,multiplayer=false,driving={})=>({state:createBattle(id,{laps,weather,garage,multiplayer,...driving}),acc:0,snap:true,sent:false,replay:createRaceReplay(),runId:globalThis.crypto?.randomUUID?.()||`race-${Date.now()}-${Math.random()}`})
function savedOptions(){try{return parseRacePreferences(localStorage.getItem('anik-battle-options-v1'))}catch{return {laps:3,weather:'dynamic'}}}
const clock=t=>`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}.${Math.floor((t%1)*10)}`
function useBattleControls(ref,actions){
  const callbacks=useRef(actions);callbacks.current=actions
  const held=useRef(new Map())
  const set=useCallback((action,id,down)=>{
    if(!held.current.has(action))held.current.set(action,new Set())
    const group=held.current.get(action);down?group.add(id):group.delete(id);ref.current[action]=group.size>0
  },[ref])
  const reset=useCallback(()=>{held.current.clear();ref.current={...EMPTY}},[ref])
  useEffect(()=>{
    const keys={KeyW:'forward',ArrowUp:'forward',KeyS:'backward',ArrowDown:'backward',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'drift'}
    const down=e=>{
      if(e.target?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName||''))return
      if(keys[e.code]){e.preventDefault();set(keys[e.code],e.code,true);return}
      if(e.repeat)return
      if(e.code==='KeyB'){e.preventDefault();callbacks.current.deploy('bomb')}
      if(e.code==='KeyQ'||e.code==='KeyV'){e.preventDefault();callbacks.current.deploy('mine')}
      if(e.code==='KeyF'){e.preventDefault();callbacks.current.useItem()}
      if(e.code==='KeyP'||e.code==='Escape'){e.preventDefault();callbacks.current.pause()}
      if(e.code==='KeyC'){e.preventDefault();callbacks.current.camera()}
      if(e.code==='Enter'&&e.target?.tagName!=='BUTTON'){e.preventDefault();callbacks.current.start()}
    }
    const up=e=>{if(keys[e.code]){e.preventDefault();set(keys[e.code],e.code,false)}}
    const blur=()=>{reset();callbacks.current.blur()}
    const visibility=()=>{if(document.hidden)blur()}
    window.addEventListener('keydown',down,{passive:false});window.addEventListener('keyup',up,{passive:false})
    window.addEventListener('blur',blur);window.addEventListener('pagehide',blur);document.addEventListener('visibilitychange',visibility)
    return()=>{reset();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);window.removeEventListener('pagehide',blur);document.removeEventListener('visibilitychange',visibility)}
  },[reset,set])
  return {set,reset}
}
function Pedal({action,label,children,controls,className=''}){
  const begin=e=>{e.preventDefault();try{e.currentTarget.setPointerCapture(e.pointerId)}catch{};controls.set(action,e.pointerId,true);e.currentTarget.dataset.held='yes'}
  const end=e=>{e.preventDefault();controls.set(action,e.pointerId,false);delete e.currentTarget.dataset.held}
  return <button aria-label={label} data-testid={`battle-${action}`} className={`br-pedal ${className}`} onPointerDown={begin} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onContextMenu={e=>e.preventDefault()}>{children}</button>
}

function TrackPreview({track,actors=[],viewerId='player'}){
  const data=useMemo(()=>{
    const xs=track.path.map(p=>p.x),zs=track.path.map(p=>p.z),x=Math.min(...xs)-9,z=Math.min(...zs)-9,w=Math.max(...xs)-x+9,h=Math.max(...zs)-z+9
    return {box:`${x} ${z} ${w} ${h}`,points:track.path.map(p=>`${p.x},${p.z}`).join(' ')}
  },[track])
  return <svg viewBox={data.box} role="img" aria-label={`${track.name} circuit layout`}><polygon points={data.points} fill="none" stroke="#17303c" strokeWidth={track.width+3}/><polygon points={data.points} fill="none" stroke={track.color} strokeWidth="3"/>
    <circle cx={track.path[0].x} cy={track.path[0].z} r="5" fill="white"/>
    {actors.map(a=><circle key={a.id} cx={a.x} cy={a.z} r={a.id===viewerId?5.5:3.5} fill={a.color} stroke="#10242e" strokeWidth="1.5"/>)}</svg>
}
export default function BattleGame({onExit,cup}){
  const [blueprint,setBlueprint]=useState(()=>decodeBlueprint(new URLSearchParams(location.search).get('trackcode'))||readBlueprints()[0]||null)
  useMemo(()=>{if(blueprint)registerBuiltTrack(blueprintSpec(blueprint))},[blueprint])
  const [trackId,setTrackId]=useState(()=>{if(cup)return cup.track;const params=new URLSearchParams(location.search),id=params.get('track');if(decodeBlueprint(params.get('trackcode')))return 'custom';return BATTLE_TRACKS.some(t=>t.id===id)?id:'blast'})
  const [laps,setLaps]=useState(()=>normalizeLaps(cup?.laps??new URLSearchParams(location.search).get('laps')??savedOptions().laps))
  const [weatherMode,setWeatherMode]=useState(()=>normalizeWeather(cup?.weather??new URLSearchParams(location.search).get('weather')??savedOptions().weather))
  const track=useMemo(()=>battleTrack(trackId),[trackId,blueprint])
  const [driving,setDriving]=useState(readDriving)
  const [garage,setGarage]=useState(()=>readGarage())
  const incomingInvite=cup?null:inviteFromHash(location.hash)
  const [studio,setStudio]=useState(()=>!cup&&(incomingInvite||new URLSearchParams(location.search).get('invite')==='1')?'multiplayer':'')
  const engineRef=useRef(null);if(!engineRef.current)engineRef.current=fresh(trackId,laps,weatherMode,garage)
  const inputRef=useRef({...EMPTY}),phaseRef=useRef('lobby'),resetRef=useRef(()=>{})
  const [phase,setPhase]=useState('lobby'),[ready,setReady]=useState(false),[count,setCount]=useState(3),[settings,setSettings]=useState(false)
  const [hud,setHud]=useState(()=>battleHud(engineRef.current.state)),[result,setResult]=useState(null),[camera,setCamera]=useState('chase')
  const [quality,setQuality]=useState(()=>{try{return safeStoredQuality(localStorage.getItem('anik-quality'))}catch{return 'auto'}})
  const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  phaseRef.current=phase
  const room=useFriendRace({
    engineRef,inputRef,resetRef,phaseRef,phase,ready,setPhase,setStudio,setSettings,
    setCount,setResult,trackId,laps,weatherMode,blueprint,
    applySetup(message,spec){
      if(spec)setBlueprint(spec)
      setTrackId(message.track);setLaps(message.laps);setWeatherMode(normalizeWeather(message.weather))
      engineRef.current=fresh(message.track,message.laps,message.weather,null,true)
      setHud(battleHud(engineRef.current.state,1))
    },
    resetSolo(){
      engineRef.current=fresh(trackId,laps,weatherMode,garage,false,driving)
      setHud(battleHud(engineRef.current.state))
    },
    refreshHud:state=>setHud(battleHud(state,1)),
  })
  const {network,guest,peerConnected,multiplayerRef}=room
  const viewerIndex=guest?1:0
  const viewerId=hud.actors[viewerIndex].id
  const racerName=actor=>raceName(actor,hud.actors,viewerIndex,network!=='solo')
  const pref=usePreferences()
  const chatter=useRef(null);if(!chatter.current)chatter.current=createChatter(import.meta.env.BASE_URL)
  const [chat,setChat]=useState(null),chatTimer=useRef(null)
  useEffect(()=>{
    const unlock=()=>chatter.current.unlock()
    window.addEventListener('pointerdown',unlock);window.addEventListener('keydown',unlock)
    return()=>{window.removeEventListener('pointerdown',unlock);window.removeEventListener('keydown',unlock);if(chatTimer.current)clearTimeout(chatTimer.current)}
  },[])
  const onChat=useCallback(line=>{
    const a=engineRef.current.state.actors.find(x=>x.id===line.id)
    chatter.current.say(line)
    setChat({key:Math.random(),name:a?.name||line.id.toUpperCase(),color:a?.color||'#d4fa60',text:line.text})
    if(chatTimer.current)clearTimeout(chatTimer.current)
    chatTimer.current=setTimeout(()=>setChat(null),2600)
  },[])
  useModeAudio({phase,countdown:count,speed:hud.speed,boosting:hud.turbo>0,notice:hud.notice,chatter:chatter.current})
  const budget=useAdaptiveBudget(quality,phase==='racing')
  const start=useCallback(()=>{
    if(!ready||!['lobby','results','paused'].includes(phaseRef.current)||!room.canStart||studio||settings)return
    resetRef.current()
    engineRef.current=fresh(trackId,laps,weatherMode,garage,room.host,room.host?{}:driving)
    room.begin()
    setHud(battleHud(engineRef.current.state));setResult(null);setCount(3);setSettings(false);setPhase('countdown')
  },[ready,trackId,laps,weatherMode,garage,room,driving,studio,settings])
  const pause=()=>{
    resetRef.current()
    if(network!=='solo'){
      if(phaseRef.current==='paused')room.resume()
      else room.freeze()
      return
    }
    if(phaseRef.current==='racing')setPhase('paused')
    else if(phaseRef.current==='paused'){setSettings(false);setPhase('racing')}
    else if(phaseRef.current==='countdown')setPhase('lobby')
  }
  const blur=()=>{
    if(network!=='solo')room.freeze()
    else if(phaseRef.current==='racing')setPhase('paused')
    else if(phaseRef.current==='countdown')setPhase('lobby')
  }
  const deploy=type=>{
    if(phaseRef.current==='racing'&&canAct(engineRef.current.state.actors[viewerIndex],type))inputRef.current[type]=true
  }
  const useItem=()=>deploy('item')
  const controls=useBattleControls(inputRef,{start,pause,blur,deploy,useItem,camera:()=>setCamera(c=>c==='chase'?'aerial':'chase')});resetRef.current=controls.reset
  useEffect(()=>{if(phase!=='racing'&&phase!=='countdown')controls.reset()},[phase,controls.reset])
  useEffect(()=>{
    if(phase!=='countdown')return
    const timers=[setTimeout(()=>setCount(2),1000),setTimeout(()=>setCount(1),2000),setTimeout(()=>setPhase('racing'),3000)]
    return()=>timers.forEach(clearTimeout)
  },[phase])
  useEffect(()=>{try{localStorage.setItem('anik-quality',quality)}catch{}},[quality])
  useEffect(()=>{if(cup||guest)return;try{localStorage.setItem('anik-battle-options-v1',JSON.stringify({laps,weather:weatherMode}))}catch{}},[laps,weatherMode,cup,guest])
  useEffect(()=>{
    if(phase!=='racing'||!navigator.wakeLock?.request)return
    let lock,closed=false
    navigator.wakeLock.request('screen').then(l=>{if(closed)l.release().catch(()=>{});else lock=l}).catch(()=>{})
    return()=>{closed=true;lock?.release().catch(()=>{})}
  },[phase])
  const finish=useCallback(state=>{
    const viewer=network==='guest'?1:0,rank=battleRanking(state).findIndex(a=>a.id===state.actors[viewer].id)+1
    setHud(battleHud(state,viewer));setResult({actors:battleRanking(state),rank,time:(state.actors[viewer].finishTick??state.tick)/60,laps:state.laps,earned:0,stunts:state.actors[viewer].stuntScore||0});
    if(network==='solo'&&state.actors[viewer].finished){
      const record=recordBattleResult(state,engineRef.current.runId)
      const prize=awardRace(readGarage(),engineRef.current.runId,rank,state.laps,state.actors[viewer].stuntScore||0)
      setGarage(prize.garage);persistGarage(prize.garage)
      setResult(prev=>({...prev,earned:prize.earned,record:record.message}))
    }
    if(state.actors[viewer].finished){
      const progress=awardProgress({mode:network==='solo'?'battle':'friend',id:engineRef.current.runId,
        rank,laps:state.laps,track:state.trackId,stunts:state.actors[viewer].stuntScore||0})
      if(progress.saved)setGarage(readGarage())
      setResult(prev=>({...prev,progress}))
      cup?.finish(state)
    }
    setPhase('results');resetRef.current()
  },[network,cup])
  const changeTrack=id=>{
    controls.reset();setTrackId(id);engineRef.current=fresh(id,laps,weatherMode,garage,network!=='solo');setHud(battleHud(engineRef.current.state));setPhase('lobby');setResult(null)
    const url=new URL(location.href);url.search='';url.searchParams.set('view','battle');url.searchParams.set('track',id);url.searchParams.set('laps',String(laps));url.searchParams.set('weather',weatherMode);try{history.replaceState({},'',url)}catch{/* Local file previews may not support history URLs. */}
  }
  const configure=(nextLaps,nextWeather)=>{
    const l=normalizeLaps(nextLaps),w=normalizeWeather(nextWeather);setLaps(l);setWeatherMode(w)
    engineRef.current=fresh(trackId,l,w,garage,network!=='solo');setHud(battleHud(engineRef.current.state))
    const url=new URL(location.href);url.searchParams.set('view','battle');url.searchParams.set('track',trackId);url.searchParams.set('laps',String(l));url.searchParams.set('weather',w);try{history.replaceState({},'',url)}catch{/* Local file previews may not support history URLs. */}
  }
  const openSettings=()=>{controls.reset();blur();setSettings(true)}
  const editorUse=spec=>{registerBuiltTrack(blueprintSpec(spec));setBlueprint(spec);setTrackId('custom');engineRef.current=fresh('custom',laps,weatherMode,garage,network!=='solo');setHud(battleHud(engineRef.current.state));setStudio('');setPhase('lobby')}
  const event=hud.notice&&hud.notice.until>hud.tick?hud.notice:null
  const eventText=event?.kind==='stunt-smash'?`BLOCK SMASH +${event.points}`:event?.kind==='stunt-land'?`BIG AIR +${event.points}`:event?.kind==='stunt-launch'?'JUMP PAD LAUNCHED':event?.kind==='turbo-pickup'?'TURBO POWER-UP!':event?.kind==='item-pickup'?`POWER-UP · ${ITEM_LABELS[event.item]||'ITEM'}`:event?.kind==='item-turbo'?'TURBO!':event?.kind==='item-shield'?'SHIELD UP · 6s':event?.kind==='rocket-launch'?'ROCKET AWAY!':event?.kind==='oil-dropped'?'OIL SLICK DROPPED':event?.kind==='oil-spin'?'OIL SLICK! SPUN OUT':event?.kind==='turbo-bonus'?'BONUS TURBO BURST!':event?.kind==='crash'?`KART COLLISION${event.damage?` −${event.damage} ARMOR`:''}`:event?.kind==='damage'?`BLAST HIT −${event.damage} ARMOR`:event?.kind==='knockout'?'KART DISABLED':event?.kind==='repair'?`+${event.amount||40} ARMOR REPAIR`:event?.kind==='lap'?'LAP COMPLETE':event?.kind==='deploy'?(event.type==='bomb'?'BOMB THROWN':'MINE DROPPED'):null
  return <div className={`battle-game br-phase-${phase}`} data-testid="battle-game" data-track={trackId} data-phase={phase} data-laps={engineRef.current.state.laps} data-weather-mode={weatherMode} data-role={network} data-player-x={hud.actors[viewerIndex].x} data-player-z={hud.actors[viewerIndex].z} data-player-y={hud.elevation} data-player-yaw={hud.actors[viewerIndex].yaw} data-speed={hud.speed}>
    <div className="br-world"><BattleScene key={`${trackId}-${garage.selected}`} multiplayerRef={multiplayerRef} viewerIndex={viewerIndex} engineRef={engineRef} inputRef={inputRef} phase={phase} track={track} budget={budget} cameraMode={camera} reduced={reduced||pref.reducedMotion} onReady={setReady} onHud={setHud} onChat={onChat} onFinish={finish}/></div>
    <header className="br-header"><button className="br-brand" onClick={()=>{controls.reset();onExit()}} aria-label="Back to home" data-testid="back-home"><i className="brand-back" aria-hidden="true">‹</i><span>A</span><b>ANIK <small>BATTLE RACE</small></b></button><span className="br-track-label">{LEVEL_ART[track.id]?.name||track.name} · <span data-testid="battle-weather">{hud.weather}</span></span><nav><button onClick={()=>setCamera(c=>c==='chase'?'aerial':'chase')} aria-label="Change battle camera"><Camera/></button><button onClick={openSettings} aria-label="Battle graphics settings"><Settings2/></button><button onClick={pause} disabled={!['racing','paused'].includes(phase)} aria-label="Pause or resume battle" data-testid="battle-pause">{phase==='paused'?<Play/>:<Pause/>}</button></nav></header>
    {phase!=='lobby'&&phase!=='results'&&<>
      <div className="br-stats"><div><small>LAP</small><b data-testid="battle-lap">{hud.lap}<em>/{hud.laps}</em></b></div><div><small>POSITION</small><b>{hud.rank}<em>/4</em></b></div><div><small>RACE TIME</small><b data-testid="battle-time">{clock(hud.seconds)}</b></div></div>
      <div className={`br-health ${hud.hp<=hud.maxHp*.3?'low':''}`} data-testid="battle-armor" data-damage={hud.damageTaken} data-blasts={hud.totalBlasts} data-crashes={hud.crashes} data-elevation={hud.elevation.toFixed(2)}><div><Shield size={15}/><span>{hud.shield>0?'SHIELD ACTIVE':'KART ARMOR'}</span><b data-testid="battle-health">{hud.hp}</b></div><div className="br-health-track"><i style={{width:`${100*hud.hp/hud.maxHp}%`}}/></div></div>
      <aside className="br-rivals" aria-label="Rival armor">{hud.actors.filter(a=>a.id!==viewerId).map(a=><div key={a.id} data-testid={`armor-${a.id}`} data-hp={a.hp}><i style={{background:a.color}}/><span>{racerName(a)}</span><b>{a.finished?'FINISHED':`${a.hp} HP`}</b></div>)}</aside>
      <div className={`br-turbo ${hud.turbo>0?'active':''}`} data-testid="battle-turbo" data-turbo={hud.turbo.toFixed(2)}><strong>⚡ {hud.turbo>0?`TURBO ${hud.turbo.toFixed(1)}s`:`TURBO PICKUPS · ${hud.powerups} READY`}</strong><div className="br-turbo-bar"><i style={{width:`${Math.min(100,hud.turbo/2.8*100)}%`}}/></div><small>CYAN CRYSTALS · AUTO BURST EVERY 37s</small></div>
      <div className="studio-profile-gauge" data-testid="studio-stunt-score">TRICK SCORE <strong>{hud.stuntScore||0}</strong>{hud.stuntCombo||1}× COMBO</div><div className="br-altitude" data-testid="battle-elevation">LEVEL {track.level} · {Math.round(hud.elevation)} m HIGH · {hud.crashes} CONTACTS</div>
      <div className="br-minimap"><TrackPreview track={track} actors={hud.actors} viewerId={viewerId}/></div>
      {hud.warning!==null&&phase==='racing'&&<div className="br-danger" role="status"><TriangleAlert size={15}/> BLAST ZONE · {hud.warning.toFixed(1)}s — STEER CLEAR</div>}
    </>}
    {phase==='racing'&&<>
      <div className="br-deploy"><button onClick={()=>deploy('bomb')} data-testid="battle-bomb" disabled={hud.bombCooldown>0||hud.respawn>0}><Bomb size={18}/><span>BOMB <small>{hud.bombCooldown>0?`${hud.bombCooldown.toFixed(1)}s`:'READY · B'}</small></span></button><button onClick={useItem} data-testid="battle-item" data-item={hud.item||''} className={`br-item ${hud.item?'has-item':''}`} disabled={!hud.item||hud.respawn>0} aria-label={hud.item?`Use ${ITEM_LABELS[hud.item]}`:'No power-up held'}><b>{hud.item?ITEM_ICONS[hud.item]:'?'}</b><span>{hud.item?ITEM_LABELS[hud.item]:'NO ITEM'} <small>{hud.item?'USE · F':'GET A ? BOX'}</small></span></button><button onClick={()=>deploy('mine')} data-testid="battle-mine" disabled={hud.mineCooldown>0||hud.respawn>0}><TriangleAlert size={18}/><span>MINE <small>{hud.mineCooldown>0?`${hud.mineCooldown.toFixed(1)}s`:'READY · V'}</small></span></button></div>
    </>}
    {(phase==='racing'||phase==='countdown')&&
      <div className="br-controls"><div><Pedal action="left" label="Steer battle kart left" controls={controls}><ArrowLeft/></Pedal><Pedal action="right" label="Steer battle kart right" controls={controls}><ArrowRight/></Pedal></div><div className="br-speed">{Math.round(Math.abs(hud.speed)*3.6)}<small>KM/H</small></div><div><Pedal action="drift" label="Drift battle kart" controls={controls} className="drift">DRIFT</Pedal><Pedal action="backward" label="Brake battle kart" controls={controls}><ArrowDown/></Pedal><Pedal action="forward" label="Accelerate battle kart" controls={controls} className="gas"><ArrowUp/><small>GAS</small></Pedal></div></div>
    }
    {phase==='racing'&&network!=='solo'&&hud.actors[viewerIndex].finished&&
      <div className="br-friend-finished" role="status">YOU FINISHED<small>Waiting for your friend to cross the line.</small></div>}
    {phase==='racing'&&!hud.actors[viewerIndex].finished&&<>
      {(guideMessage(hud)||eventText)&&<div className="br-event" role="status">{guideMessage(hud)||eventText}</div>}
      {chat&&<div className="br-chat" key={chat.key} role="status" data-testid="battle-rival-chat" style={{'--rival':chat.color}}><b>{chat.name}</b><span>“{chat.text}”</span></div>}
      {hud.respawn>0&&<div className="br-recover" data-testid="battle-recovery"><RotateCcw size={26}/><strong>RECOVERING YOUR KART</strong><span>Back at your last checkpoint in {hud.respawn.toFixed(1)}s</span></div>}
    </>}
    {phase==='lobby'&&!settings&&<div className="br-lobby-wrap"><section className="br-lobby">
      {cup?cup.panel:<>
      {network!=='solo'&&<FriendLobby room={room}/>}
      <div className="br-eyebrow">BATTLE CIRCUITS · 5 WORLDS</div><h1>RACE. DODGE. <br/><em>BLAST.</em></h1><p>Choose from five visually distinct voxel worlds: kart stadium, autumn forest, alpine lighthouses, rainbow block city and neon desert. <strong>All five retain AI rivals, turbo, collisions and changing weather.</strong></p>
      <div className={'br-track-select'+(guest?' br-guest-preview':'')}>{BATTLE_TRACKS.map(t=><button key={t.id} disabled={guest} className={trackId===t.id?'selected':''} onClick={()=>changeTrack(t.id)} data-testid={`battle-track-${t.id}`} aria-pressed={trackId===t.id}><TrackPreview track={battleTrack(t.id)}/><span><b>{LEVEL_ART[t.id]?.name||t.name}</b><small>{t.tag}</small></span></button>)}</div>
      <div className="studio-actions"><button data-testid="open-garage" onClick={()=>setStudio('garage')}>◈ GARAGE · {garage.credits} CREDITS</button><button disabled={guest} data-testid="open-editor" onClick={()=>setStudio('editor')}>▦ TRACK CREATOR</button><button data-testid="open-multiplayer" onClick={()=>setStudio('multiplayer')}>{network==='solo'?'◎ PLAY WITH FRIEND':'◎ ROOM DETAILS'}</button><button data-testid="open-leaderboard" onClick={()=>setStudio('leaderboard')}>★ BEST TIMES</button></div>
      {blueprint&&(!guest||trackId==='custom')&&<button disabled={guest} data-testid="battle-track-custom"  className="br-secondary" onClick={()=>changeTrack('custom')}>▦ CUSTOM TRACK: {blueprint.name}{trackId==='custom'?' ✓':''}</button>}
      {network==='solo'&&<DrivingSetup value={driving} onChange={setDriving}/>}
      <div className="br-race-setup"><label htmlFor="battle-laps">LAPS / ROUNDS<select disabled={guest} id="battle-laps" data-testid="battle-laps" value={laps} onChange={e=>configure(e.target.value,weatherMode)}>{Array.from({length:10},(_,i)=><option key={i+1} value={i+1}>{i+1} {i===0?'lap':'laps'}</option>)}</select></label><label htmlFor="battle-weather-select">WEATHER<select disabled={guest} id="battle-weather-select" data-testid="battle-weather-select" value={weatherMode} onChange={e=>configure(laps,e.target.value)}>{WEATHER_OPTIONS.map(w=><option key={w} value={w}>{w==='dynamic'?'CHANGING WEATHER':w.toUpperCase()}</option>)}</select></label></div>
      </>}
      <button className="br-primary" onClick={start} disabled={!ready||!room.canStart} data-testid="battle-start"><Play size={18} fill="currentColor"/>{network==='guest'?'WAIT FOR HOST TO START':room.host&&!peerConnected?'WAITING FOR FRIEND TO JOIN':room.host&&!room.guestReady?'LOADING FRIEND’S KART':ready?'START BATTLE RACE':'LOADING KARTS…'}<span>↗</span></button>
      <div className="br-legend"><span><TriangleAlert size={13}/> Red tiles = mines</span><span><Bomb size={13}/> Orange rings = blast zone</span><span><HeartPulse size={13}/> Green pads = repair</span><span>⚡ Cyan crystals = turbo</span><span>? Rainbow boxes = power-ups</span></div><small className="br-help">WASD / arrows · Space drift · B bomb · Q or V mine · F power-up · P pause. On phone, use the touch buttons. Bots use the same damage and weapon cooldowns.</small>
    </section></div>}
    {phase==='countdown'&&<div className="br-countdown"><small>{pref.autoGas?'AUTO GAS · STEER TO RACE':'HOLD GAS TO LAUNCH'}</small><strong>{count}</strong><span>{laps} {laps===1?'lap':'laps'} · Sequential checkpoints · Physical kart collisions</span></div>}
    {phase==='paused'&&!settings&&<div className="br-overlay"><section className="br-panel">
      <div className="br-eyebrow">TIME AND FUSES FROZEN</div><h2>BATTLE PAUSED</h2>
      {network==='solo'?<p>Your kart, AI and explosives are paused together.</p>:<FriendStatus room={room}/>}
      <button className="br-primary" disabled={guest?(!peerConnected||!!room.requested):!room.canStart} onClick={pause} data-testid="battle-resume"><Play/> {guest?'REQUEST RESUME':'RESUME RACE'}</button>
      {!guest&&<button className="br-secondary" disabled={!room.canStart} onClick={start}><RotateCcw/> RESTART RACE</button>}
      {!guest&&<button className="br-secondary" onClick={()=>setPhase('lobby')}>{cup?'CUP SETUP':'CHANGE TRACK'}</button>}
      {network!=='solo'&&<button className="br-secondary" onClick={room.leave}>LEAVE ROOM</button>}
    </section></div>}
    {phase==='results'&&result&&<div className="br-overlay"><section className="br-panel br-results" data-testid="battle-results">
      <div className="br-eyebrow">FINISH LINE REACHED</div>
      <h2>{result.rank===1?'VICTORY!':'RACE COMPLETE'}</h2>
      <p>{LEVEL_ART[track.id]?.name||track.name} · {result.laps} {result.laps===1?'lap':'laps'} · {clock(result.time)} · Position {result.rank} / 4</p>
      <ol>{result.actors.map(a=><li key={a.id} data-self={a.id===viewerId}><i style={{background:a.color}}/><b>{racerName(a)}</b><span>{a.finished?clock(a.finishTick/60):`Lap ${a.lap}`}</span><small>{a.knockouts} KOs</small></li>)}</ol>
      {result.record&&<p data-testid="battle-record">{result.record}</p>}
      <p data-testid="studio-reward">STUNT POINTS: {result.stunts||0} · {result.earned?`+${result.earned} GARAGE CREDITS`:'Race completed'}{result.progress?.xp>0&&` · +${result.progress.xp} XP`}</p>
      {result.progress?.saved===false&&<p>Device storage unavailable. Progress may not be saved.</p>}
      {network!=='solo'&&<FriendStatus room={room}/>}
      {cup?<button className="br-primary" data-testid="cup-standings" onClick={cup.onBack}>CUP STANDINGS</button>:<>
        {guest?<button className="br-primary" data-testid="friend-rematch" disabled={!peerConnected||!!room.requested} onClick={()=>room.request('rematch')}>REQUEST REMATCH</button>:
          <button className="br-primary" disabled={!room.canStart} onClick={start}><RotateCcw/> {room.requested==='rematch'?'ACCEPT REMATCH':'RACE AGAIN'}</button>}
        {!guest&&<button disabled={room.awaitingFinish} className="br-secondary" onClick={()=>setPhase('lobby')}>CHOOSE ANOTHER TRACK</button>}
        {network==='solo'?<button className="br-secondary" onClick={()=>setStudio('garage')}>◈ CUSTOMIZE KART</button>:
          <button className="br-secondary" onClick={room.leave}>LEAVE ROOM</button>}
      </>}
      <button className="br-secondary" disabled={!engineRef.current.replay?.frames.length} data-testid="studio-replay-button" onClick={()=>setStudio('replay')}>◉ WATCH HIGHLIGHT</button>
      {!cup&&!guest&&<button className="br-secondary" disabled={room.awaitingFinish} data-testid="battle-next-level" onClick={()=>changeTrack(BATTLE_TRACKS[(BATTLE_TRACKS.findIndex(t=>t.id===trackId)+1)%BATTLE_TRACKS.length].id)}>NEXT TRACK LEVEL →</button>}
      <small className="br-help">Battle races are separate from daily challenges and their saved scores.</small>
    </section></div>}
    {studio==='garage'&&<Garage value={garage} onChange={next=>{setGarage(next);if(phase==='lobby')engineRef.current=fresh(trackId,laps,weatherMode,next,network!=='solo')}} onClose={()=>setStudio('')}/>}
    {studio==='editor'&&<TrackEditor value={blueprint} onUse={editorUse} onClose={()=>setStudio('')}/>}
    {studio==='leaderboard'&&<Leaderboard track={track} laps={laps} weather={weatherMode} driving={driving} onClose={()=>setStudio('')}/>}
    {studio==='replay'&&<ReplayViewer replay={engineRef.current.replay} trackId={trackId} onClose={()=>setStudio('')}/>}
    {studio==='multiplayer'&&<Multiplayer {...room.roomProps} autoInvite={incomingInvite} onClose={()=>setStudio('')}/>}
    {settings&&<div className="br-overlay"><section className="br-panel" role="dialog" aria-modal="true" aria-label="Battle race settings"><div className="br-panel-top"><h2>GALAXY SETTINGS</h2><button aria-label="Close battle settings" onClick={()=>setSettings(false)}><X/></button></div><p>Graphics quality changes rendering only. Race rules and blast effects stay the same.</p><div className="br-quality">{['auto','eco','balanced','high'].map(q=><button key={q} className={q===quality?'selected':''} onClick={()=>setQuality(q)}>{q.toUpperCase()}</button>)}</div><PlayerOptions handling={false}/><label className="br-checkbox"><input type="checkbox" checked={reduced} onChange={e=>setReduced(e.target.checked)}/> Reduced blast particles</label><p>Rain and snow reduce traction and braking. Wind drifts exposed karts. Climbing slows the vehicle; descents add speed. Collisions transfer momentum and may damage both karts, but separate bridge decks never collide. Mines arm after a short delay. Bombs recharge in 6 seconds; dropped mines recharge in 9 seconds. A destroyed kart returns to its last checkpoint with a temporary shield. Green repair pads restore 40 armor. Villagers and other game modes are unaffected.</p><button className="br-primary" onClick={()=>setSettings(false)}>DONE</button></section></div>}
  </div>
}
