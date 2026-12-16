import SkyPlot from '../build/SkyPlot.jsx'
import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { Physics, RigidBody, CuboidCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { trackBarriers, nearestRoad, ROAD_WIDTH, BOOST_PADS, COINS, PRACTICE_COINS } from './track.js'
import KartKit from '../progress/KartKit.jsx'
import {drivingInput,getPreferences} from '../preferences.js'
import {GhostKart,DriftSparks} from './DrivingFX.jsx'
import {packGhost,recordPose} from './ghost.js'
import RaceCircuit from './RaceCircuit.jsx'
import { advanceKart, initialRaceState, SPAWN, MAX_SPEED } from './simulation.js'
import { beginMission } from './expeditions.js'
import { loadPassport, savePassport } from './passport.js'
import { awardProgress } from '../progress/career.js'
import ExpeditionMarkers from './ExpeditionMarkers.jsx'
import { advanceExplore, fastTravel, initialExploreState, LANDMARK_OBSTACLES } from './openWorld.js'
import { OpenWorldDecor, RelicMarkers } from './OpenWorldDecor.jsx'
import {makeNpcs, advanceNpcs, applyRamming} from './npcAI.js'
import {initialChatter,pickChatter} from './chatter.js'
import {playerProgress,rivalProgress,standings,raceEntries,finalStandings,RACE_DISTANCE,DIFFICULTY} from './standings.js'
import NpcActors from './NpcActors.jsx'
import VoxelVillagers from './VoxelVillagers.jsx'
import {makeVillagers,advanceVillagers,nearbyVillager,talkToVillager} from './villagerAI.js'
import {environmentAt} from './environment.js'
import {SkyAndWeather,WaterWorld,WeatherParticles} from './WorldAtmosphere.jsx'
import BlockSky from './BlockSky.jsx'
import {VoxelLandscape,voxelizeSceneMaterials,kartSightline} from './VoxelVisuals.jsx'
import {VOXEL_TREE_COLLIDERS} from './voxelStyle.js'
import FrontierWorld from './FrontierWorld.jsx'
import {buildObstacleIndex, nearbyObstacles} from './frontier.js'
import {initialBattle,stepBattle} from '../battle/rules.js'
const ITEM_EVENTS=new Set(['item-pickup','item-turbo','item-shield','rocket-launch','rival-rocket','oil-dropped','oil-spin','rival-spin'])
import {useBattleStore,battleSnapshot} from '../battle/BattleUI.jsx'
import BattleFX from '../battle/BattleFX.jsx'

const MODEL_URL = import.meta.env.BASE_URL+'models/valley-63cf1bd3.glb'
const walls = trackBarriers()
const boostLocations = BOOST_PADS

// The Higgsfield scene's original two-lane road kit; RaceCircuit draws the six-lane circuit instead.
const OLD_RACE_KIT = ['TRACK_','PREFAB_coin_','PREFAB_boost_pad_','PREFAB_checkpoint_gate_','PROP_start_','PROP_ANIK_','TRIGGER_']

function makeGameAssets(scene) {
  const track = scene.clone(true)
  const kartSource = scene.getObjectByName('PREFAB_kart_emerald')
  if (!kartSource) throw new Error('The Higgsfield GLB is missing PREFAB_kart_emerald.')
  const kart = kartSource.clone(true)
  kart.position.set(0,0,0)
  kart.rotation.set(0,0,0)
  kart.scale.set(1,1,1)
  const objects = []
  const cullRoots = []
  track.updateMatrixWorld(true)
  track.traverse(child => {
    if (child.name === 'PREFAB_kart_emerald' || child.name === 'PREFAB_kart_amber' || child.isCamera || child.isLight) child.visible = false
    if (OLD_RACE_KIT.some(prefix => child.name.startsWith(prefix))) child.visible = false
    if (child.type === 'Object3D' && (child.name.startsWith('OW_HERO_') || child.name.startsWith('OW_PROP_BLOCKHAVEN_') || child.name.startsWith('OW_PROP_VILLAGE_') || child.name.startsWith('OW_PROP_MARKET_')) && child.children.length) cullRoots.push(child)
    if (child.isMesh) {
      child.receiveShadow = child.name.startsWith('TRACK_') || child.name.startsWith('ENV_')
      child.castShadow = child.name.startsWith('CASTLE_') || child.name.includes('crown') || child.name.includes('hood')
      child.frustumCulled = true
    }
    if (child.type === 'Object3D' && (child.name.startsWith('PREFAB_voxel_pine_') || child.name.startsWith('PREFAB_stone_boulder_') || child.name === 'PREFAB_central_castle')) {
      const p = new THREE.Vector3()
      child.getWorldPosition(p)
      const radius = child.name.includes('castle') ? 4.9 : child.name.includes('boulder') ? 1.15 : .6
      // Scenery that the wider, longer circuit now runs through is cleared away.
      if (nearestRoad(p).distance < ROAD_WIDTH / 2 + radius + 1.5) { child.visible = false; return }
      objects.push({ id: child.name, x: p.x, z: p.z, radius })
    }
  })
  const voxelStyle = voxelizeSceneMaterials(track, kart)
  return { track, kart, objects, cullRoots, voxelStyle }
}

function StaticColliders({ objects, mode }) {
  return <>
    {mode==='race' && walls.map(w => <CuboidCollider key={w.id} position={[w.x,.56,w.z]} rotation={[0,w.yaw,0]} args={[w.length/2,.65,.19]} />)}
    {objects.map(o => <CuboidCollider key={o.id} position={[o.x,.8,o.z]} args={[o.radius,.8,o.radius]} />)}
  </>
}

function TrackFx({ vehicleRef, phase }) {
  const ring = useRef()
  useFrame((_,dt) => {
    if(!ring.current) return
    ring.current.rotation.z += dt*1.6
    const v = vehicleRef.current
    ring.current.position.set(v.x,.36,v.z)
    ring.current.visible = (phase==='racing'||phase==='exploring') && (v.boostTimer||0)>0
  })
  return <group ref={ring} rotation={[-Math.PI/2,0,0]} position={[0,.36,0]} visible={false}>
    <mesh><torusGeometry args={[1.12,.045,8,48]} /><meshBasicMaterial color="#baff43" transparent opacity={.62} /></mesh>
  </group>
}

// Position, field size and every kart's map position for the HUD and minimap.
function liveOrder(player,npcs,finished){
  const order=standings([{id:'player',progress:playerProgress(player)},...raceEntries(npcs,finished)])
  return {position:order.findIndex(e=>e.id==='player')+1,fieldSize:order.length,
    rivalDots:rivalDots(npcs)}
}
function rivalDots(npcs){return npcs.filter(n=>n.kind==='racer').map(n=>({id:n.id,x:n.x,z:n.z,color:n.color,out:n.respawn>0}))}
function Racer({ practice, frontRow, ghost, lastCoinTick, battleRef, battleEnabledRef, kart, objects, obstacleIndex, cullRoots, npcRef, villagerRef, playerRef, weatherClockRef, phase, mode, warpRequest, talkRequest, resetToken, inputRef, cameraMode, difficulty='normal', setHud, onEvent, onPhase }) {
  const battleStore=useBattleStore()
  const lastBattleEnabled=useRef(battleStore.enabled)
  const rigid = useRef(null)
  const race = playerRef
  const elapsedHudRefresh = useRef(0)
  const cameraTarget = useRef(new THREE.Vector3(SPAWN.x,1.1,SPAWN.z))
  const lastCollisionToast = useRef(-5)
  const samples = useRef([])
  const replay = useRef('')
  const mixedRules = useRef(false)
  const raceId = useRef('')
  const hudMode = practice ? 'practice' : mode
  const chatter = useRef({state:initialChatter(),clock:0,scan:0})
  const nextCull = useRef(0)
  // Race clock time at which each rival crossed the line for the last time.
  const rivalFinish = useRef({})
  const finalResults = useRef(null)
  const lastWeather = useRef('clear')
  const { camera } = useThree()
  // Freeze the visible timer on the exact simulation state at the pause
  // transition. The normal throttled HUD paints at ~10Hz and could otherwise
  // show a stale race time for one final update after the player pauses.
  useLayoutEffect(()=>{
    if(phase!=='paused')return
    const s=race.current
    elapsedHudRefresh.current=0
    setHud(old=>({...old,elapsed:s.elapsed,lap:s.lap,checkpoint:s.checkpoint,coins:s.coins||0}))
  },[phase,setHud,race])
  useLayoutEffect(()=>{
    battleStore.update(battleSnapshot(battleRef.current,phase,hudMode))
    if(phase!=='racing'){
      battleRef.current.lastBomb=battleStore.actions.bomb
      battleRef.current.lastMine=battleStore.actions.mine
      battleRef.current.lastItem=battleStore.actions.item||0
    }
  },[phase,hudMode,battleStore,battleRef])

  // A layout effect swaps state, karts and mode in the same commit, so no frame ever
  // simulates explore mode on race karts (or the other way round).
  useLayoutEffect(() => {
    const fresh = mode==='explore' ? {...initialExploreState(),...loadPassport()} : initialRaceState(frontRow)
    race.current = fresh
    samples.current=[]
    replay.current=''
    mixedRules.current=false
    raceId.current=globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random()
    recordPose(samples.current,fresh)
    battleRef.current=initialBattle()
    battleStore.actions={bomb:0,mine:0,item:0}
    battleStore.update(battleSnapshot(battleRef.current,phase,hudMode))
    npcRef.current=practice?[]:makeNpcs(mode,DIFFICULTY[difficulty]?.pace??1,frontRow)
    rivalFinish.current={}
    finalResults.current=null
    villagerRef.current=makeVillagers()
    elapsedHudRefresh.current = 0
    lastCoinTick.current = new Map()
    chatter.current = {state:initialChatter(),clock:0,scan:0}
    cameraTarget.current.set(fresh.x,1.1,fresh.z)
    if(mode==='race'){
      weatherClockRef.current=environmentAt(0)
      camera.position.set(fresh.x+Math.sin(fresh.yaw)*8,5.1,fresh.z+Math.cos(fresh.yaw)*8)
    }
    nextCull.current=0
    lastWeather.current=weatherClockRef.current.kind
    if(rigid.current){
      rigid.current.setTranslation({ x: fresh.x, y: 0, z: fresh.z },true)
      rigid.current.setRotation({x:0,y:Math.sin(fresh.yaw/2),z:0,w:Math.cos(fresh.yaw/2)},true)
      rigid.current.setNextKinematicTranslation({x:fresh.x,y:0,z:fresh.z})
    }
    setHud({ ...fresh, countdown: 3, coins: fresh.coins||0, botsDefeated:0, smashScore:0, rivalKnockouts:0, wildlifeKnockouts:0, rivalsActive:npcRef.current.filter(n=>n.kind==='racer').length, wildlifeActive:mode==='explore'?8:0, position:null, results:null })
  }, [resetToken, mode, difficulty, practice, frontRow, setHud])

  useEffect(()=>{
    if(mode!=='explore'||!warpRequest)return
    const arrival=fastTravel(race.current,warpRequest.zoneId)
    const fresh=warpRequest.missionId ? beginMission(arrival,warpRequest.missionId) : arrival
    race.current=fresh
    if(rigid.current){
      rigid.current.setTranslation({x:fresh.x,y:0,z:fresh.z},true)
      rigid.current.setRotation({x:0,y:Math.sin(fresh.yaw/2),z:0,w:Math.cos(fresh.yaw/2)},true)
      rigid.current.setNextKinematicTranslation({x:fresh.x,y:0,z:fresh.z})
    }
    cameraTarget.current.set(fresh.x,1.2,fresh.z)
    setHud({...fresh,botsDefeated:fresh.botsDefeated||0,smashScore:fresh.smashScore||0})
    if(!fresh.mission)onEvent('travel',fresh)
  },[mode,warpRequest,setHud,onEvent])

  const previousTalk=useRef(0)
  useEffect(()=>{
    if(!talkRequest || talkRequest===previousTalk.current || mode!=='explore' || phase!=='exploring')return
    previousTalk.current=talkRequest
    const friend=nearbyVillager(villagerRef.current,race.current,4.25)
    if(!friend)return
    if(Math.abs(race.current.speed)>4.5){
      onEvent('villager-slow',{...race.current,villagerName:friend.name})
      return
    }
    const spoken=talkToVillager(race.current,friend)
    race.current=spoken.firstMeeting?savePassport(race.current,spoken.state,awardProgress):spoken.state
    setHud(old=>({...old,coins:spoken.state.coins,metVillagers:spoken.state.metVillagers,nearbyVillager:{name:friend.name,role:friend.role}}))
    onEvent('villager-chat',{...spoken.state,villagerName:friend.name,villagerLine:spoken.dialogue?.line,firstMeeting:spoken.firstMeeting})
  },[talkRequest,mode,phase,villagerRef,setHud,onEvent,race])

  useFrame((_,rawDt) => {
    if(phase==='building')return
    const frameDt=Math.min(Math.max(rawDt,0),.30)
    const smoothDt=Math.min(frameDt,.05)
    let next=race.current
    if(lastBattleEnabled.current!==battleStore.enabled){
      if(mode==='race' && next.elapsed>0 && phase!=='finished') mixedRules.current=true
      lastBattleEnabled.current=battleStore.enabled;battleRef.current=initialBattle()
      npcRef.current=npcRef.current.map(n=>({...n,blastOffsetX:0,blastOffsetZ:0,blastShield:0}))
    }
    const battling=battleStore.enabled&&mode==='race'&&!practice
    battleEnabledRef.current=battling
    let frameEvent=null
    const chatBumps=[]
    if(phase === 'racing' || phase==='exploring'){
      let remaining=frameDt
      while(remaining>0.00001){
        const dt=Math.min(.05,remaining)
        remaining-=dt
        const old=next
        const wasRecovering=battling&&battleRef.current.respawn>0
        const recoveringInput=mode!=='race'||battling&&(wasRecovering||battleRef.current.stun>0)?{}:drivingInput(inputRef.current)
        next=mode==='explore'
          ? advanceExplore(old,inputRef.current,dt,nearbyObstacles(obstacleIndex,old),weatherClockRef.current)
          : wasRecovering?{...old,speed:0,event:null,elapsed:old.elapsed+dt}
          : advanceKart(old,recoveringInput,dt,objects,weatherClockRef.current,getPreferences().assisted)
        if(practice && next.event==='lap') next={...next,event:'finished',lap:1}
        const oldNpcs=npcRef.current
        const moving=advanceNpcs(oldNpcs,dt,next,mode)
        if(mode==='explore'){
          if(next.visited!==old.visited||next.collected!==old.collected||next.secrets!==old.secrets||next.medals!==old.medals){
            next=savePassport(old,next,awardProgress)
          }
          villagerRef.current=advanceVillagers(villagerRef.current,dt,next)
        }
        const impact=(wasRecovering||next.event==='finished')?{player:next,npcs:moving,event:null}:applyRamming(next,moving,dt)
        npcRef.current=impact.npcs
        if(impact.event?.npcKind==='racer')chatBumps.push(impact.event.npcId)
        if(impact.event){
          next={...impact.player,event:impact.event.kind,npcName:impact.event.npcName,
            npcKind:impact.event.npcKind,hitDamage:impact.event.damage,
            botsDefeated:(old.botsDefeated||0)+impact.racerKnockouts+impact.animalKnockouts,
            rivalKnockouts:(old.rivalKnockouts||0)+impact.racerKnockouts,
            wildlifeKnockouts:(old.wildlifeKnockouts||0)+impact.animalKnockouts,
            smashScore:(old.smashScore||0)+impact.points}
          frameEvent=impact.event.kind
        }
        if(battling&&next.event!=='finished'){
          const combat=stepBattle(battleRef.current,next,npcRef.current,dt,battleStore.actions,{previousPlayer:old,previousBots:oldNpcs})
          battleRef.current=combat.battle;next=combat.player;npcRef.current=combat.bots
          const priority=['player-wreck','battle-respawn','player-blast','blast-knockout','oil-spin','rival-rocket','item-pickup','rocket-launch','item-turbo','item-shield','oil-dropped','rival-spin','rival-oil','repair','ammo','bomb-thrown','mine-dropped','rival-weapon']
          const notice=priority.map(kind=>combat.battle.events.find(e=>e.kind===kind)).find(Boolean)
          if(notice)battleRef.current.notice={...notice,time:combat.battle.time}
          // Power-up moments also reach the sound engine and announcer.
          const itemSound=combat.battle.events.find(e=>ITEM_EVENTS.has(e.kind))
          if(itemSound&&!frameEvent)frameEvent=itemSound.kind
        }
        next.boostTimer=Math.max(0,(next.boostTimer||0)-dt)
        next.boostCooldown=Math.max(0,(old.boostCooldown||0)-dt)
        for(const pad of boostLocations){
          if(next.event!=='finished' && !(battling&&battleRef.current.respawn>0) && !next.inWater && next.boostCooldown<=0 && Math.hypot(next.x-pad.x,next.z-pad.z)<2.0){
            next={...next,boostTimer:1.5,boostCooldown:2,speed:Math.min(MAX_SPEED+7,Math.max(12,Math.abs(next.speed)+8)),event:'boost'}
            break
          }
        }
        let coins=mode==='race' ? old.coins||0 : next.coins||0
        for(const coin of (mode==='race'?(practice?PRACTICE_COINS:COINS):[])){
          if(!lastCoinTick.current.has(coin.index) && Math.hypot(next.x-coin.x,next.z-coin.z)<1.15){
            lastCoinTick.current.set(coin.index,true)
            coins++
            if(!next.event)next.event='coin'
          }
        }
        next.coins=coins
        if(mode==='race') {
          recordPose(samples.current,next)
          for(const n of npcRef.current){
            if(n.kind==='racer' && rivalFinish.current[n.id]==null && rivalProgress(n)>=RACE_DISTANCE){
              rivalFinish.current[n.id]=next.elapsed
            }
          }
        }
        if(next.event){
          if(next.event==='wall' || next.event==='obstacle'||next.event==='border'){
            if(next.elapsed-lastCollisionToast.current>.9){lastCollisionToast.current=next.elapsed;frameEvent=next.event}
          }else frameEvent=next.event
          if(next.event==='finished')break
        }
      }
      race.current=next
      if(frameEvent) onEvent(frameEvent,next)
      // Rival chatter: bumps speak at once; close passes are checked a few times a second.
      const chat=chatter.current
      chat.clock+=frameDt;chat.scan-=frameDt
      if(chatBumps.length||chat.scan<=0){
        chat.scan=.3
        const near=npcRef.current.filter(n=>n.kind==='racer'&&n.health>0&&!(n.respawn>0)).map(n=>({id:n.id,distance:Math.hypot(n.x-next.x,n.z-next.z)}))
        const picked=pickChatter(chat.state,chat.clock,{bumps:chatBumps,near})
        chat.state=picked.state
        if(picked.line)onEvent('rival-chat',{...next,chat:picked.line})
      }
      if(weatherClockRef.current.kind!==lastWeather.current){
        lastWeather.current=weatherClockRef.current.kind
        onEvent('weather-change',{...next,weatherLabel:weatherClockRef.current.label})
      }
      if(mode==='race'){
        if(next.event==='finished'&&!finalResults.current){
          replay.current=packGhost(samples.current,next.elapsed)
          const table=finalStandings(next.elapsed,npcRef.current,rivalFinish.current)
          finalResults.current=table
          onPhase('finished')
        }
      }
    }
    if(cullRoots && (nextCull.current-=frameDt)<=0){
      nextCull.current=.35
      for(const root of cullRoots){
        const dx=root.position.x-next.x,dz=root.position.z-next.z
        root.visible=dx*dx+dz*dz < (mode==='explore'?150:140)**2
      }
    }
    if(kart){
      const b=battleRef.current
      kart.visible=!(battling&&b.respawn>0)
      kart.position.y=battling&&b.stun>0?Math.sin(b.stun/.65*Math.PI)*.55:0
      kart.rotation.z=battling&&b.stun>0?Math.sin(b.stun*20)*.12:0
    }
    if(rigid.current){
      rigid.current.setNextKinematicTranslation({x:next.x,y:-1.55*(next.submersion||0),z:next.z})
      rigid.current.setNextKinematicRotation({x:0,y:Math.sin(next.yaw/2),z:0,w:Math.cos(next.yaw/2)})
    }
    const front=new THREE.Vector3(-Math.sin(next.yaw),0,-Math.cos(next.yaw))
    const target=new THREE.Vector3(next.x,1.45-.47*(next.submersion||0),next.z)
    const cameraLerp=1-Math.exp(-5*smoothDt)
    if(cameraMode==='aerial'){
      const desired=new THREE.Vector3(next.x,33,next.z+2)
      camera.position.lerp(desired,cameraLerp)
      camera.up.set(0,0,-1)
    }else{
      const chaseLength=Math.max(8,8+Math.abs(next.speed)*.065)
      const desired=target.clone().addScaledVector(front,-chaseLength).add(new THREE.Vector3(0,2.95,0))
      camera.position.lerp(desired,cameraLerp)
      // Look into the next turn and leave room for the skyline above it.
      target.addScaledVector(front,2.85)
      target.y+=.46
      camera.up.set(0,1,0)
    }
    cameraTarget.current.lerp(target,1-Math.exp(-7*smoothDt))
    camera.lookAt(cameraTarget.current)
    const desiredFov=cameraMode==='aerial'?48:getPreferences().reducedMotion?60:Math.min(68,(camera.aspect<.85?60:54)+Math.abs(next.speed)*.45)
    if(Math.abs(camera.fov-desiredFov)>.12){camera.fov=THREE.MathUtils.lerp(camera.fov,desiredFov,cameraLerp);camera.updateProjectionMatrix()}
    elapsedHudRefresh.current+=frameDt
    if(elapsedHudRefresh.current>.105 || frameEvent){
      elapsedHudRefresh.current=0
      battleStore.update(battleSnapshot(battleRef.current,phase,hudMode))
      setHud({
        x:next.x,z:next.z,yaw:next.yaw,
        speed:next.speed,lap:next.lap,checkpoint:next.checkpoint,
        wrongWay:next.wrongWay>.5,driftCharge:next.driftCharge||0,ghost:replay.current,
        mixedRules:mixedRules.current,runId:raceId.current,splits:next.splits,
        elapsed:next.elapsed,bestLap:next.bestLap,collisions:next.collisions,
        coins:next.coins||0, boostTimer:next.boostTimer||0,
        botsDefeated:next.botsDefeated||0, smashScore:next.smashScore||0,
        rivalKnockouts:next.rivalKnockouts||0, wildlifeKnockouts:next.wildlifeKnockouts||0,
        rivalsActive:npcRef.current.filter(n=>n.kind==='racer'&&n.health>0).length,
        wildlifeActive:npcRef.current.filter(n=>n.kind==='animal'&&n.health>0).length,
        zoneName:next.zoneName||'VOXEL VALLEY',
        visited:next.visited||[],collected:next.collected||[],
        metVillagers:next.metVillagers||[],secrets:next.secrets,medals:next.medals,
        mission:next.mission,missionResult:next.missionResult,passportUnavailable:next.passportUnavailable,
        nearbyVillager:mode==='explore'?(()=>{const person=nearbyVillager(villagerRef.current,next);return person?{name:person.name,role:person.role}:null})():null,
        weather:weatherClockRef.current.label,worldTime:weatherClockRef.current.time,
        rain:weatherClockRef.current.rain,snow:weatherClockRef.current.snow,
        windSpeed:weatherClockRef.current.windSpeed,daylight:weatherClockRef.current.daylight,
        inWater:!!next.inWater,waterTimer:next.waterTimer||0,
        submersion:next.submersion||0,waterId:next.waterId||null,
        ...(mode!=='race'?{rivalDots:rivalDots(npcRef.current)}:finalResults.current?{results:finalResults.current,position:finalResults.current.findIndex(e=>e.player)+1,fieldSize:finalResults.current.length}
          :liveOrder(next,npcRef.current,rivalFinish.current)),
      })
    }
  })
  return <>
    <RigidBody ref={rigid} type="kinematicPosition" colliders={false} position={[SPAWN.x,0,SPAWN.z]} rotation={[0,SPAWN.yaw,0]} ccd canSleep={false}>
      <CuboidCollider args={[.75,.46,1.2]} position={[0,.65,0]} friction={.8} restitution={.15} />
      <KartKit model={kart} racerRef={race}/>
    </RigidBody>
    {mode==='race'&&<DriftSparks playerRef={race}/>}
    {mode==='race'&&!practice&&ghost?.length>0&&<GhostKart kart={kart} trace={ghost} playerRef={race}/>}
    <TrackFx vehicleRef={race} phase={phase} />
  </>
}

function LoadedLevel(props){
  const gltf=useGLTF(MODEL_URL)
  const {track,kart,objects,cullRoots,voxelStyle}=useMemo(()=>makeGameAssets(gltf.scene),[gltf.scene])
  useEffect(()=>()=>voxelStyle.dispose(),[voxelStyle])
  const collidable=useMemo(()=>props.mode==='explore'?[...objects,...LANDMARK_OBSTACLES,...VOXEL_TREE_COLLIDERS]:objects,[props.mode,objects])
  const obstacleIndex=useMemo(()=>buildObstacleIndex(collidable),[collidable])
  const lastCoinTick=useRef(new Map())
  const npcRef=useRef(makeNpcs(props.mode))
  const villagerRef=useRef(makeVillagers())
  const playerRef=props.environmentPlayerRef
  const kartCenter=useMemo(()=>({value:new THREE.Vector3()}),[])
  const sightline=useMemo(()=>kartSightline(kartCenter),[kartCenter])
  useFrame(()=>{
    const p=playerRef.current
    kartCenter.value.set(p.x,1.15-1.55*(p.submersion||0),p.z)
  })
  const battleRef=useRef(initialBattle()),battleEnabledRef=useRef(false)
  useEffect(()=>{
    track.traverse(child=>{if(child.isMesh) child.castShadow=!!props.budget.objectsCastShadows && (child.name.startsWith('CASTLE_')||child.name.includes('crown')||child.name.includes('hood'))})
    kart.traverse(child=>{if(child.isMesh) child.castShadow=!!props.budget.objectsCastShadows})
  },[track,kart,props.budget.objectsCastShadows])
  useEffect(()=>{props.onReady(true)},[props.onReady])
  return <>
    <primitive object={track} />
    <RaceCircuit coins={props.practice?PRACTICE_COINS:COINS} spent={props.mode==='race'?lastCoinTick:null} />
    <VoxelLandscape sightline={sightline} budget={props.budget} />
    {props.mode==='explore'&&props.workshop&&(props.phase==='building'||props.cameraMode!=='aerial')&&<SkyPlot active={props.phase==='building'} plot={props.workshop}/>}
    <OpenWorldDecor />
    <FrontierWorld sightline={sightline} playerRef={playerRef} budget={props.budget}/>
    <WaterWorld clockRef={props.weatherClockRef} playerRef={playerRef} phase={props.phase} mode={props.mode}/>
    {!props.practice&&<NpcActors key={props.mode} npcRef={npcRef} playerRef={playerRef} kartSource={kart} mode={props.mode} />}
    {props.mode==='explore' && <VoxelVillagers villagerRef={villagerRef} playerRef={playerRef} mode={props.mode} phase={props.phase} />}
    {props.mode==='explore' && <ExpeditionMarkers mission={props.mission} secrets={props.secrets}/>}
    {props.mode==='explore' && <RelicMarkers collected={props.hudCollected||[]} />}
    <Physics gravity={[0,0,0]} timeStep={1/60} colliders={false} interpolation={false}>
      <StaticColliders objects={objects} mode={props.mode} />
      <Racer {...props} lastCoinTick={lastCoinTick} battleRef={battleRef} battleEnabledRef={battleEnabledRef} kart={kart} objects={collidable} obstacleIndex={obstacleIndex} cullRoots={cullRoots} npcRef={npcRef} villagerRef={villagerRef} playerRef={playerRef} />
    </Physics>
    <BattleFX battleRef={battleRef} enabledRef={battleEnabledRef} playerRef={playerRef}/>
  </>
}

export default function RacingScene(props){
  const budget=props.budget
  const weatherClockRef=useRef(environmentAt(0))
  const environmentPlayerRef=useRef(initialRaceState())
  const setHud=props.setHud
  const weatherPreviewHud=React.useCallback(env=>setHud(old=>({...old,worldTime:env.time,weather:env.label,daylight:env.daylight,windSpeed:env.windSpeed})),[setHud])
  return <Canvas className="game-canvas" shadows={budget.shadows} dpr={budget.dpr}
    camera={{position:[10,9,29],fov:54,near:.1,far:720}}
    gl={{alpha:false,antialias:budget.antialias,powerPreference:'high-performance',stencil:false}}>
    <color attach="background" args={['#adcee1']} />
    <fog attach="fog" args={['#adcee1',135,230]} />
    <SkyAndWeather clockRef={weatherClockRef} phase={props.phase} previewRequest={props.weatherPreviewRequest} budget={budget} onWeatherPreview={weatherPreviewHud}/>
    <BlockSky clockRef={weatherClockRef}/>
    <WeatherParticles clockRef={weatherClockRef} playerRef={environmentPlayerRef} phase={props.phase} budget={budget}/>
    <React.Suspense fallback={null}>
      <LoadedLevel {...props} weatherClockRef={weatherClockRef} environmentPlayerRef={environmentPlayerRef} />
    </React.Suspense>
  </Canvas>
}
useGLTF.preload(MODEL_URL)
