import {CourseGates,useCourseMap} from '../game/CourseDetails.jsx'
import BlockSky from '../game/BlockSky.jsx'
import {sendSnapshot,takeGuestInput} from '../studio/raceSync.js'
import {drivingInput} from '../preferences.js'
import {initialChatter,pickChatter} from '../game/chatter.js'
import React,{Suspense,useEffect,useLayoutEffect,useMemo,useRef} from 'react'
import {Canvas,useFrame} from '@react-three/fiber'
import {useGLTF} from '@react-three/drei'
import * as THREE from 'three'
import {createPixelTexture,voxelizeSceneMaterials} from '../game/VoxelVisuals.jsx'
import {WeatherParticles} from '../game/WorldAtmosphere.jsx'
import {atDistance,nearestOnTrack} from './tracks.js'
import FinishFlags from './FinishFlags.jsx'
import {fastLine} from './fastLine.js'
import {LEVEL_ART} from './levelArt.js'
import LevelScenery from './LevelScenery.jsx'
import KartKit from '../progress/KartKit.jsx'
import StuntVisuals from '../studio/StuntVisuals.jsx'
import {recordRaceReplay} from '../studio/replay.js'
import {stepBattle,BATTLE_STEP,battleRanking,MAX_HAZARDS} from './simulation.js'
const MODEL=import.meta.env.BASE_URL+'models/valley-63cf1bd3.glb'
export function battleHud(state,viewerIndex=0){
  const p=state.actors[viewerIndex]||state.actors[0],warnings=state.hazards.filter(h=>h.fuse>=0&&Math.hypot(h.x-p.x,h.z-p.z,(h.y||0)-(p.y||0))<13)
  return {tick:state.tick,seconds:state.tick/60,laps:state.laps,weather:state.weather.label,elevation:p.y||0,crashes:p.crashes||0,stuntScore:p.stuntScore||0,stuntCombo:p.stuntCombo||1,lap:Math.min(state.laps,p.lap),hp:p.hp,shield:p.shield,speed:p.speed,turbo:p.turbo||0,turboCount:p.turboCount||0,
    onLine:p.lineUntil>state.tick,fastNotice:p.fastNotice>state.tick,maxHp:p.maxHp||100,wrongWay:p.wrongWay,driftCharge:p.driftCharge,driftNotice:p.driftNotice,recoveryNotice:p.recoveryNotice,
    respawn:p.respawn,bombCooldown:p.bombCooldown,mineCooldown:p.mineCooldown,item:p.item||null,rank:battleRanking(state).findIndex(a=>a.id===p.id)+1,
    damageTaken:p.damageTaken,knockouts:p.knockouts,totalBlasts:state.totalBlasts,warning:warnings.length?Math.min(...warnings.map(h=>h.fuse)):null,
    actors:state.actors.map(a=>({id:a.id,name:a.name,x:a.x,z:a.z,y:a.y,yaw:a.yaw,s:a.s,hp:a.hp,color:a.color,lap:Math.min(state.laps,a.lap),finished:a.finished})),
    powerups:state.powerups.filter(p=>p.cooldown<=0).length,notice:state.notice}
}
function batchData(mesh,parts){
  const d=new THREE.Object3D(),c=new THREE.Color()
  parts.forEach((p,i)=>{d.position.set(p.x,p.y,p.z);d.rotation.set(p.pitch||0,p.yaw||0,0,"YXZ");d.scale.set(p.w,p.h,p.d);d.updateMatrix();mesh.setMatrixAt(i,d.matrix);mesh.setColorAt(i,c.set(p.color))})
  mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere()
}
function roadGeometry(track){
  const vertices=[],uv=[],indices=[],n=track.path.length
  for(let i=0;i<=n;i++){
    const p=atDistance(track,i===n?0:track.arcs[i]),nx=-p.dz,nz=p.dx
    for(const s of [-1,1]){vertices.push(p.x+nx*track.width/2*s,p.y+.03,p.z+nz*track.width/2*s);uv.push((s+1)/2,track.arcs[i]/8)}
    if(i<n){const k=i*2;indices.push(k,k+1,k+2,k+1,k+3,k+2)}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g
}
function RaceTrack({track}){
  const edge=useRef(),road=useCourseMap("pavers",3),stone=useCourseMap("stone")
  const resources=useMemo(()=>{
    const g=roadGeometry(track)
    const grass=createPixelTexture(['canyon','summit'].includes(track.id)?'sand':track.id==='frost'?'ice':'grass',165,165)
    return {g,grass}
  },[track])
  const parts=useMemo(()=>{
    const list=[]
    for(let s=0;s<track.length;s+=3.8)for(const side of [-1,1]){
      const p=atDistance(track,s,side*(track.width/2+.1))
      list.push({x:p.x,y:p.y+(p.y>1?.65:.2),z:p.z,w:.8,h:p.y>1?1.3:.4,d:3.72,yaw:p.yaw,pitch:Math.atan(p.grade),color:LEVEL_ART[track.id]?.curbs[Math.floor(s/3.8)%LEVEL_ART[track.id].curbs.length] || (Math.floor(s/3.8)%2?track.color:'#f0f4dd')})
    }
    for(let s=0;s<track.length;s+=22){
      const p=atDistance(track,s)
      if(p.y>3)for(const side of [-1,1]){
        const q=atDistance(track,s,side*(track.width/2-1.5))
        const lower=nearestOnTrack(track,{x:q.x,z:q.z,y:0})
        if(lower.distance<track.width/2+1.5 && q.y-lower.y>3)continue
        list.push({x:q.x,y:q.y/2,z:q.z,w:1.6,h:q.y,d:1.6,color:'#59717b'})
      }
    }
    if(track.id==='custom')for(let i=0;i<75;i++){
      const a=i*Math.PI*2/75,x=Math.cos(a)*(105+(i%4)*5),z=Math.sin(a)*(94+(i%3)*8),h=4+i%5
      if(nearestOnTrack(track,{x,z}).distance<track.width/2+3)continue
      list.push({x,y:h/2,z,w:1.6,h,d:1.6,color:track.id==='canyon'?'#a7764d':'#805e3f'})
      list.push({x,y:h+1,z,w:5,h:3,d:5,color:track.id==='frost'?'#d6efeb':track.id==='canyon'?'#c98f62':'#477e3e'})
    }
    const line=fastLine(track)
    if(line)line.marks.forEach((p,i)=>{
      const gate=i===0||i===line.marks.length-1
      for(const side of [-1,1]){
        const offset=side*line.width/2
        list.push({x:p.x-p.dz*offset,y:p.y+.11,z:p.z+p.dx*offset,w:.22,h:.13,d:1.6,yaw:p.yaw,color:'#ffad17'})
        if(gate){
          list.push({x:p.x-p.dz*offset,y:p.y+.75,z:p.z+p.dx*offset,w:.23,h:1.5,d:.22,yaw:p.yaw,color:'#ffc12d'})
          list.push({x:p.x-p.dz*offset,y:p.y+1.55,z:p.z+p.dx*offset,w:.38,h:.28,d:.38,yaw:p.yaw,color:'#fff8a3'})
        }
        // Gold chevrons point towards the finish.
        list.push({x:p.x-p.dz*side*.55,y:p.y+.15,z:p.z+p.dx*side*.55,w:1.44,h:.10,d:gate?.65:.38,yaw:p.yaw-side*.57,color:gate?'#ffb000':'#fff268'})
      }
    })
    const start=track.gates[0], cols=Math.floor(track.width-1), tile=(track.width-1)/cols
    for(let col=0;col<cols;col++)for(let z=-1;z<=1;z++){
      const x=(col-(cols-1)/2)*tile
      list.push({x:start.x-start.dz*x+start.dx*z,y:start.y+.068+z*start.grade,z:start.z+start.dx*x+start.dz*z,
        w:tile,h:.02,d:1,yaw:start.yaw,pitch:Math.atan(start.grade),color:(col+z)%2?'#ffffff':'#162332'})
    }
    // Delineate the shoulders independently of the gold fast line.
    for(let s=5;s<track.length-3;s+=6)for(const side of [-1,1]){
      const p=atDistance(track,s,side*(track.width/2-1.45))
      list.push({...p,y:p.y+.08,w:.32,h:.05,d:2.6,pitch:Math.atan(p.grade),color:'#ffffe5'})
    }
    return list
  },[track])
  useLayoutEffect(()=>{batchData(edge.current,parts)},[parts])
  useEffect(()=>()=>{resources.g.dispose();resources.grass.dispose()},[resources])
  return <group name={`BATTLE_TRACK_${track.id}`}>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.02,0]}><planeGeometry args={[450,450]}/><meshStandardMaterial map={resources.grass} color={LEVEL_ART[track.id]?.ground||track.ground} roughness={1}/></mesh>
    <mesh geometry={resources.g} receiveShadow><meshStandardMaterial map={road} color={LEVEL_ART[track.id]?.road||'#697578'} roughness={.9} side={THREE.DoubleSide}/></mesh>
    <instancedMesh ref={edge} args={[null,null,parts.length]}><boxGeometry args={[1,1,1]}/><meshStandardMaterial map={stone} roughness={1}/></instancedMesh>
    <CourseGates gates={track.gates} width={track.width} color={track.color}/>
    {track.repairs.map(p=><group key={p.id} position={[p.x,p.y+.07,p.z]} rotation={[Math.atan(p.grade),p.yaw,0,"YXZ"]}>
      <mesh><boxGeometry args={[4,.04,4]}/><meshBasicMaterial color="#3b9c85"/></mesh>
      <mesh position={[0,.03,0]}><boxGeometry args={[2.6,.02,.6]}/><meshBasicMaterial color="#c7ffe4"/></mesh>
      <mesh position={[0,.03,0]}><boxGeometry args={[.6,.02,2.6]}/><meshBasicMaterial color="#c7ffe4"/></mesh>
    </group>)}
  </group>
}
function HazardVisuals({stateRef,reduced}){
  const bodies=useRef(),lamps=useRef(),halos=useRef(),debris=useRef(),shock=useRef()
  const scratch=useMemo(()=>({d:new THREE.Object3D(),c:new THREE.Color()}),[])
  useFrame(()=>{
    const state=stateRef.current.state,{d,c}=scratch
    const set=(mesh,i,x,y,z,w,h,depth,color,rx=0)=>{d.position.set(x,y,z);d.rotation.set(rx,0,0);d.scale.set(w,h,depth);d.updateMatrix();mesh.setMatrixAt(i,d.matrix);if(color)mesh.setColorAt(i,c.set(color))}
    for(let i=0;i<MAX_HAZARDS;i++){
      const h=state.hazards[i]
      if(!h||h.cooldown>0){set(bodies.current,i,0,0,0,0,0,0);set(lamps.current,i,0,0,0,0,0,0);set(halos.current,i,0,0,0,0,0,0);continue}
      if(h.type==='rocket'){
        set(bodies.current,i,h.x,h.y,h.z,.55,.55,.55,'#e8403a')
        set(lamps.current,i,h.x,h.y+.38,h.z,.32,.18,.32,'#ffd37a')
        set(halos.current,i,0,0,0,0,0,0);continue
      }
      if(h.type==='oil'){
        set(bodies.current,i,h.x,(h.groundY||0)+.06,h.z,3.4,.03,3.4,'#1a1626')
        set(lamps.current,i,0,0,0,0,0,0)
        set(halos.current,i,h.x,(h.groundY||0)+.09,h.z,2.1,2.1,1,h.arm>0?'#75e3f7':'#8a5cff',-Math.PI/2);continue
      }
      const mine=h.type==='mine',crate=h.type==='crate',width=crate?1.45:mine?1.45:.75,height=crate?1.25:mine?.18:.75
      const warning=h.fuse>=0,color=h.arm>0?'#6bd5ff':warning?'#ffbd53':crate?'#ef8748':'#ff5b55'
      set(bodies.current,i,h.x,h.y,h.z,width,height,width,crate?'#ae5b37':'#273b44')
      set(lamps.current,i,h.x,h.y+height/2+.09,h.z,width*.58,.12,width*.58,color)
      const radius=warning?(mine?7.5:crate?10:9):mine?1.6:crate?2:.8
      set(halos.current,i,h.x,(h.groundY||0)+.08,h.z,radius, radius,1,warning?'#ffab45':'#f16163',-Math.PI/2)
    }
    let count=0
    for(let i=0;i<24;i++){
      const b=state.explosions[i]
      if(!b){set(shock.current,i,0,0,0,0,0,0);continue}
      const p=1-b.ttl/.7,r=(.15+p)*b.radius
      set(shock.current,i,b.x,(b.groundY||0)+.12,b.z,r,r,1,'#ffd078',-Math.PI/2)
      for(let j=0;j<(reduced?4:10);j++){
        const a=j*Math.PI*2/(reduced?4:10),spread=p*b.radius*.6,size=Math.max(.05,(1-p)*.65)
        set(debris.current,count++,b.x+Math.cos(a)*spread,b.y+.5+Math.sin(p*Math.PI)*3,b.z+Math.sin(a)*spread,size,size,size,j%2?'#ffc461':'#ef704a')
      }
    }
    debris.current.count=count
    for(const mesh of [bodies.current,lamps.current,halos.current,debris.current,shock.current]){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true}
  })
  return <group name="BATTLE_HAZARDS_AND_BLASTS">
    <instancedMesh ref={bodies} args={[null,null,MAX_HAZARDS]} frustumCulled={false}><boxGeometry args={[1,1,1]}/><meshStandardMaterial roughness={1}/></instancedMesh>
    <instancedMesh ref={lamps} args={[null,null,MAX_HAZARDS]} frustumCulled={false}><boxGeometry args={[1,1,1]}/><meshBasicMaterial/></instancedMesh>
    <instancedMesh ref={halos} args={[null,null,MAX_HAZARDS]} frustumCulled={false}><ringGeometry args={[.91,1,24]}/><meshBasicMaterial transparent opacity={.32} depthWrite={false} side={THREE.DoubleSide}/></instancedMesh>
    <instancedMesh ref={debris} args={[null,null,240]} frustumCulled={false}><boxGeometry args={[1,1,1]}/><meshBasicMaterial/></instancedMesh>
    <instancedMesh ref={shock} args={[null,null,24]} frustumCulled={false}><ringGeometry args={[.90,1,24]}/><meshBasicMaterial transparent opacity={.45} depthWrite={false} side={THREE.DoubleSide}/></instancedMesh>
  </group>
}
// Rainbow ? boxes; a box the player took is hidden while it regrows.
function ItemBoxes({engineRef}){
  const glyph=useCourseMap("bonus")
  const ref=useRef(),scratch=useMemo(()=>({d:new THREE.Object3D(),c:new THREE.Color()}),[])
  useFrame(({clock})=>{
    const boxes=engineRef.current.state.itemBoxes||[],{d,c}=scratch,t=clock.elapsedTime
    if(!ref.current)return
    boxes.forEach((b,i)=>{
      const shown=b.cooldown<=0
      d.position.set(b.x,b.y+1.15+Math.sin(t*3+i)*.15,b.z);d.rotation.set(.12,t*1.6+i,.10)
      d.scale.setScalar(shown?1.43:0);d.updateMatrix();ref.current.setMatrixAt(i,d.matrix)
      ref.current.setColorAt(i,c.setHSL((t*.25+i*.13)%1,.98,.67))
    })
    ref.current.count=boxes.length;ref.current.instanceMatrix.needsUpdate=true;if(ref.current.instanceColor)ref.current.instanceColor.needsUpdate=true
  })
  return <instancedMesh ref={ref} name="ARCADE_ITEM_BOXES" args={[null,null,32]} frustumCulled={false}><boxGeometry args={[1,1,1]}/><meshBasicMaterial map={glyph} toneMapped={false}/></instancedMesh>
}
function TurboPickups({engineRef,track}){
  const turbo=useCourseMap('turbo'), blocks=useRef(), rings=useRef()
  const transform=useMemo(()=>new THREE.Object3D(),[])
  const surfaces=useMemo(()=>engineRef.current.state.powerups.map(p=>atDistance(track,p.s,p.lane)),[track,engineRef])
  const count=surfaces.length
  useFrame(({clock})=>{
    const pads=engineRef.current.state.powerups
    let visible=0
    for(let i=0;i<pads.length;i++){
      const p=pads[i]
      if(p.cooldown>0)continue
      transform.position.set(p.x,p.y+.95+Math.sin(clock.elapsedTime*3+i)*.18,p.z)
      transform.rotation.set(0,clock.elapsedTime*1.7+i*.4,0)
      transform.updateMatrix()
      blocks.current.setMatrixAt(visible,transform.matrix)
      transform.position.y=p.y+.14
      transform.rotation.set(-Math.PI/2+Math.atan(surfaces[i].grade),surfaces[i].yaw,0,'YXZ')
      transform.updateMatrix()
      rings.current.setMatrixAt(visible++,transform.matrix)
    }
    blocks.current.count=rings.current.count=visible
    blocks.current.instanceMatrix.needsUpdate=rings.current.instanceMatrix.needsUpdate=true
  })
  return <group name="ARCADE_TURBO_PICKUPS">
    <instancedMesh ref={blocks} args={[null,null,count]} frustumCulled={false}>
      <boxGeometry args={[1.25,1.25,1.25]}/><meshBasicMaterial map={turbo} toneMapped={false}/>
    </instancedMesh>
    <instancedMesh ref={rings} args={[null,null,count]} frustumCulled={false}>
      <ringGeometry args={[1.05,1.25,8]}/><meshBasicMaterial color="#f6ff79" side={THREE.DoubleSide} transparent opacity={.8}/>
    </instancedMesh>
  </group>
}
function LoadedRace({engineRef,inputRef,phase,track,budget,cameraMode,reduced,onReady,onHud,onFinish,onChat,multiplayerRef,viewerIndex=0}){
  const {scene}=useGLTF(MODEL)
  const models=useMemo(()=>engineRef.current.state.actors.map(a=>{
    const source=scene.getObjectByName('PREFAB_kart_emerald');if(!source)throw new Error('Kart asset missing')
    const model=source.clone(true);model.position.set(0,0,0);model.rotation.set(0,0,0);model.scale.set(1,1,1)
    const resources=voxelizeSceneMaterials(model)
    model.traverse(n=>{if(n.isMesh&&/_(body|hood|helm|rear_wing)$/.test(n.name))n.material.color.set(a.color)})
    return {model,resources}
  }),[scene])
  const roots=useRef([]),bars=useRef([]),fills=useRef([]),shields=useRef([]),hudTime=useRef(0)
  const weatherRef=useRef({}),playerRef=useRef(engineRef.current.state.actors[0])
  const temp=useMemo(()=>({desired:new THREE.Vector3(),target:new THREE.Vector3(),sky:new THREE.Color(),cloud:new THREE.Color('#7b8c9d')}),[])
  useEffect(()=>{onReady(true);return()=>models.forEach(m=>m.resources.dispose())},[models,onReady])
  useLayoutEffect(()=>{if(phase==='paused')onHud(battleHud(engineRef.current.state,viewerIndex))},[phase,onHud,engineRef])
  useFrame(({camera,scene,size},rawDt)=>{
    const engine=engineRef.current,dt=Math.min(.25,Math.max(0,rawDt))
    const chatBumps=[]
    if(phase==='racing'&&!engine.state.done&&viewerIndex!==1){
      engine.acc+=dt
      while(engine.acc>=BATTLE_STEP&&!engine.state.done){
        const commands = engine.state.remoteActive ? takeGuestInput(multiplayerRef.current) : null
        engine.state=stepBattle(engine.state,drivingInput(inputRef.current),commands);engine.acc-=BATTLE_STEP
        if(engine.replay)recordRaceReplay(engine.replay,engine.state)
        inputRef.current.bomb=false;inputRef.current.mine=false;inputRef.current.item=false
        for(const e of engine.state.events)if(e.kind==='crash'&&(e.actor==='player'||e.other==='player'))chatBumps.push(e.actor==='player'?e.other:e.actor)
        const noticeFor=id=>engine.state.events.find(e=>e.actor===id&&['crash','damage','knockout','repair','lap','finished','stunt-smash','stunt-land','stunt-launch','turbo-pickup','turbo-bonus','item-pickup','item-turbo','item-shield','rocket-launch','oil-dropped','oil-spin'].includes(e.kind))||engine.state.events.find(e=>e.actor===id&&e.kind==='deploy')
        if(engine.state.remoteActive){
          const other=noticeFor(engine.state.actors[1].id)
          if(other)engine.guestNotice={...other,until:engine.state.tick+110}
        }
        const event=noticeFor('player')
        if(event)engine.state.notice={...event,until:engine.state.tick+110}
      }
    }
    // Rival chatter: AI drivers taunt on close passes and complain when bumped.
    if(phase==='racing'&&onChat){
      const chat=engine.chat||(engine.chat={state:initialChatter(),scan:0})
      chat.scan-=dt
      if(chatBumps.length||chat.scan<=0){
        chat.scan=.3
        const me=engine.state.actors[viewerIndex]||engine.state.actors[0]
        const near=engine.state.actors.filter(a=>a.id!==me.id&&a.hp>0&&(!engine.state.remoteActive||a.id!==engine.state.actors[1-viewerIndex].id)).map(a=>({id:a.id,distance:Math.hypot(a.x-me.x,a.z-me.z,(a.y||0)-(me.y||0))}))
        const picked=pickChatter(chat.state,engine.state.tick/60,{bumps:chatBumps,near})
        chat.state=picked.state
        if(picked.line)onChat(picked.line)
      }
    }
    const connection=multiplayerRef?.current
    if(phase==='racing'&&connection?.role==='host')sendSnapshot(connection,engine)
    const state=engine.state,player=state.actors[viewerIndex]||state.actors[0];playerRef.current=player
    weatherRef.current=state.weather
    temp.sky.set(LEVEL_ART[track.id]?.sky||track.sky).lerp(temp.cloud,state.weather.cloudCover*.7)
    scene.background.copy(temp.sky);scene.fog.color.copy(temp.sky)
    scene.fog.near=55+state.weather.visibility*45;scene.fog.far=150+state.weather.visibility*110
    state.actors.forEach((a,i)=>{
      const root=roots.current[i];if(root){root.visible=a.hp>0;root.position.set(a.x,a.y||0,a.z);root.rotation.set(a.pitch||0,a.yaw+(a.air?.spin||0),0,'YXZ')}
      const bar=bars.current[i];if(bar){bar.visible=i!==viewerIndex&&a.hp>0;bar.position.set(a.x,(a.y||0)+2.7,a.z);bar.quaternion.copy(camera.quaternion)}
      const fill=fills.current[i];if(fill){const ratio=Math.min(1,Math.max(.001,a.hp/(a.maxHp||100)));fill.scale.x=ratio;fill.position.x=-(1-ratio)*.85;fill.material.color.set(a.shield>0?'#65d9ff':ratio>.4?'#b8ec73':'#ff8275')}
      if(shields.current[i]){shields.current[i].visible=a.shield>0&&a.hp>0;shields.current[i].position.set(a.x,(a.y||0)+.08,a.z)}
    })
    // A portrait phone is narrow: pull the chase camera back and up, widen the view and
    // aim ahead of the kart so the road in front stays visible above the controls.
    const portrait=size.height>size.width,fov=portrait?70:56
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    const lead=cameraMode==='aerial'?0:portrait?7:4.5
    temp.target.set(player.x-Math.sin(player.yaw)*lead,(player.y||0)+1.3,player.z-Math.cos(player.yaw)*lead)
    if(phase==='lobby'){temp.desired.set(100,95,110);temp.target.set(0,1,0)}
    else if(cameraMode==='aerial')temp.desired.set(player.x,(player.y||0)+48,player.z+5)
    else {const d=(portrait?13:9.5)+Math.abs(player.speed)*.06;temp.desired.set(player.x+Math.sin(player.yaw)*d,(player.y||0)+(portrait?6.1:4.8),player.z+Math.cos(player.yaw)*d)}
    if(engine.snap){camera.position.copy(temp.desired);engine.snap=false}else camera.position.lerp(temp.desired,1-Math.exp(-7*dt))
    camera.up.set(0,1,0);camera.lookAt(temp.target)
    hudTime.current+=dt
    if(hudTime.current>.1){hudTime.current=0;onHud(battleHud(state,viewerIndex))}
    if(state.done&&!engine.sent){engine.sent=true;onFinish(state)}
  })
  return <>
    <BlockSky theme={track.id} clockRef={weatherRef}/>
    <RaceTrack track={track}/>
    <FinishFlags track={track} reduced={reduced} active={phase==='racing'}/>
    <LevelScenery track={track} budget={budget}/>
    <TurboPickups engineRef={engineRef} track={track}/>
    <ItemBoxes engineRef={engineRef}/>
    {models.map((m,i)=><group key={i}>
      <group ref={n=>{roots.current[i]=n}}>{i===viewerIndex?<KartKit model={m.model} racerRef={playerRef}/>:<primitive object={m.model} dispose={null}/>}</group>
      <group ref={n=>{bars.current[i]=n}}><mesh><planeGeometry args={[1.85,.23]}/><meshBasicMaterial color="#193038"/></mesh><mesh ref={n=>{fills.current[i]=n}} position={[0,0,.01]}><planeGeometry args={[1.7,.13]}/><meshBasicMaterial color="#cafa6a"/></mesh></group>
      <mesh ref={n=>{shields.current[i]=n}} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[1.3,1.42,24]}/><meshBasicMaterial color="#70ddff" transparent opacity={.5} depthWrite={false}/></mesh>
    </group>)}
    <HazardVisuals stateRef={engineRef} reduced={reduced}/>
    <StuntVisuals stateRef={engineRef} reduced={reduced}/>
    <WeatherParticles clockRef={weatherRef} playerRef={playerRef} phase={phase==='racing'?'racing':'paused'} budget={budget}/>
  </>
}
export default function BattleScene(props){
  return <Canvas dpr={Math.min(props.budget.dpr,1.35)} shadows={props.budget.shadows} camera={{position:[100,95,110],fov:56,near:.1,far:400}} gl={{alpha:false,antialias:props.budget.antialias,powerPreference:'high-performance'}}>
    <color attach="background" args={[LEVEL_ART[props.track.id]?.sky||props.track.sky]}/><fog attach="fog" args={[LEVEL_ART[props.track.id]?.sky||props.track.sky,100,260]}/>
    <ambientLight intensity={props.track.id==='summit'?.74:1.15}/><hemisphereLight args={['#e1efff','#70805a',.9]}/><directionalLight position={[-30,60,35]} intensity={props.track.id==='summit'?1.05:1.9}/>
    <Suspense fallback={null}><LoadedRace {...props}/></Suspense>
  </Canvas>
}
