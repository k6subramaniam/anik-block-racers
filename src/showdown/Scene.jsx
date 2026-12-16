import React,{Suspense,useEffect,useLayoutEffect,useMemo,useRef} from 'react'
import {Canvas,useFrame} from '@react-three/fiber'
import {useGLTF} from '@react-three/drei'
import * as THREE from 'three'
import {createPixelTexture,voxelizeSceneMaterials} from '../game/VoxelVisuals.jsx'
import {BlockSky} from '../game/BlockSky.jsx'
import {arenaPixels,arenaSurround,rampSupports,TILE_SIZE} from './arenaArt.js'
import {WeatherParticles} from '../game/WorldAtmosphere.jsx'
import {STEP,stepShowdown,showdownWeather} from './rules.js'
import {recordReplay,sampleReplay} from './replay.js'
import {comboRemaining, targetCue} from './waves.js'
import {drivingInput, getPreferences} from '../preferences.js'
import KartKit from '../progress/KartKit.jsx'
const MODEL=import.meta.env.BASE_URL+'models/valley-63cf1bd3.glb'

function Cube({at,size,color,map,...props}){
  return <mesh position={at} {...props}><boxGeometry args={size}/><meshStandardMaterial color={color} map={map} roughness={.86} flatShading/></mesh>
}
function BlockBatch({items,color,map,lit}){
  const ref=useRef()
  useLayoutEffect(()=>{
    const obj=new THREE.Object3D()
    for(let i=0;i<items.length;i++){
      const t=items[i];obj.position.set(t.x,t.y,t.z);obj.scale.set(t.w,t.h,t.d);obj.updateMatrix()
      ref.current.setMatrixAt(i,obj.matrix);ref.current.setColorAt(i,new THREE.Color(t.color||color))
    }
    ref.current.instanceMatrix.needsUpdate=true
    if(ref.current.instanceColor)ref.current.instanceColor.needsUpdate=true
    ref.current.computeBoundingSphere()
  },[items,color])
  return <instancedMesh ref={ref} args={[null,null,items.length]}><boxGeometry args={[1,1,1]}/>{lit?<meshBasicMaterial/>:<meshStandardMaterial map={map} roughness={1}/>}</instancedMesh>
}
function Ramp({r,deck,oak}){
  const steps=useMemo(()=>rampSupports(r),[r])
  // The top of the ramp stays on the exact continuous takeoff slope.
  return <group position={[r.x,.015,r.z]} rotation={[0,r.yaw,0]}>
    <BlockBatch items={steps} map={oak}/>
    <mesh position={[0,r.height/2,0]} rotation={[-Math.atan2(r.length,r.height),0,0]}>
      <planeGeometry args={[r.width,Math.hypot(r.length,r.height)]}/>
      <meshStandardMaterial map={deck} roughness={.9} side={THREE.DoubleSide}/>
    </mesh>
    <Cube at={[0,r.height/2,-r.length/2]} size={[r.width,.999*r.height,.1]} color="#81452b" map={oak}/>
  </group>
}

function tile(kind,repeat=1){
  const t=new THREE.DataTexture(arenaPixels(kind),TILE_SIZE,TILE_SIZE)
  t.colorSpace=THREE.SRGBColorSpace
  t.magFilter=THREE.NearestFilter
  t.minFilter=THREE.NearestMipmapLinearFilter
  t.generateMipmaps=true
  t.wrapS=t.wrapT=THREE.RepeatWrapping
  t.repeat.set(repeat,repeat)
  t.needsUpdate=true
  return t
}
function Arena({arena}){
  const size=arena.bounds.maxX*2+4
  const maps=useMemo(()=>({
    pavers:tile('pavers',Math.round(size/9)),deck:tile('deck'),boost:tile('boost'),
    stone:createPixelTexture('stone'),leaves:createPixelTexture('leaves'),
    dirt:createPixelTexture('dirt',1,2),grass:createPixelTexture('grass'),
    oak:createPixelTexture('oak')
  }),[size])
  const groups=useMemo(()=>arenaSurround(arena),[arena])
  useEffect(()=>()=>Object.values(maps).forEach(t=>t.dispose()),[maps])
  return <group name="SHOWDOWN_ARENA">
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.035,0]} receiveShadow>
      <planeGeometry args={[size,size]}/><meshStandardMaterial map={maps.pavers} roughness={1}/>
    </mesh>
    <Cube at={[0,-.8,0]} size={[size+90,1.3,size+90]} color="#5c8546"/>
    {Object.entries(groups).map(([kind,items])=>
      <BlockBatch key={kind} items={items} map={maps[kind]} lit={kind==='lamps'}/>)}
    {arena.ramps.map(r=><Ramp key={r.id} r={r} deck={maps.deck} oak={maps.oak}/>)}
    {arena.boosts.map(b=><mesh key={b.id} rotation={[-Math.PI/2,0,0]} position={[b.x,.035,b.z]}>
      <planeGeometry args={[4.2,4.2]}/><meshBasicMaterial map={maps.boost}/>
    </mesh>)}
  </group>
}
// Batch each articulated part. The face, antenna, plating and boots use
// a handful of draw calls even with a full field of animated robots.
const STEEL='#354d68', GLASS='#071628', GLOW='#9cffff'
function blocks(parts) {
  return parts.map(([x,y,z,w,h,d,color])=>({x,y,z,w,h,d,color}))
}
const legParts=blocks([[0,-.36,0,.32,.72,.38,STEEL],[0,-.75,-.07,.4,.22,.58,GLASS],[0,-.56,-.19,.31,.1,.04,GLOW]])
const armParts=blocks([[0,-.38,0,.28,.78,.31,STEEL],[0,-.64,-.04,.37,.39,.44,GLASS],[0,-.52,-.27,.26,.08,.03,GLOW]])
const shellParts=blocks([
  [0,.88,0,.86,.28,.56,GLASS], [0,1.39,0,1.05,.84,.71,'#ffffff'],
  [0,1.43,-.37,.58,.38,.04,GLASS], [0,1.43,-.4,.27,.23,.05,GLOW],
  [0,1.4,.39,.71,.57,.18,STEEL], [0,1.44,.49,.44,.12,.04,GLOW],
  [0,1.87,0,.47,.32,.45,STEEL], [0,2.29,0,1.29,.8,.87,'#ffffff'],
  [0,2.27,-.45,1.14,.55,.09,GLASS], [0,2.13,-.51,.32,.045,.03,GLOW],
  [0,2.85,0,.11,.37,.11,STEEL], [0,3.06,0,.23,.23,.23,GLOW],
  [0,2.28,.45,.88,.32,.07,STEEL],[0,2.28,.5,.51,.1,.045,GLOW],
  [0,1.01,0,1.12,.11,.78,STEEL], [0,2.66,0,1.36,.1,.91,'#ffffff'],
  ...[-1,1].flatMap(s=>[
    [s*.25,2.33,-.51,.18,.22,.03,GLOW],
    [s*.68,2.29,0,.16,.44,.48,STEEL],
    [s*.8,2.29,0,.1,.3,.33,'#ffbd5d'],
    [s*.53,1.71,0,.4,.24,.61,'#ffffff']
  ])
])
const crownParts=blocks([[0,2.8,0,1.4,.27,.9,'#f6a024'],...[-1,0,1].map(s=>[s*.55,3,0,.24,.37,.87,'#ffec6b'])])
function Robot({def,rootRef,burstRef}){
  return <>
    <group ref={rootRef} name={`SHOWDOWN_${def.id}`}>
      <group name="body">
        {[-1,1].map(s=><group key={s}>
          <group name={s<0?'legL':'legR'} position={[s*.24,.88,0]}><BlockBatch items={legParts}/></group>
          <group name={s<0?'armL':'armR'} position={[s*.69,1.73,0]}><BlockBatch items={armParts}/></group>
        </group>)}
        <group name="shell"><BlockBatch items={shellParts}/></group>
        <group name="crown" visible={false}><BlockBatch items={crownParts}/></group>
      </group>
      <group name="bar" position={[0,3.47,0]}>
        <Cube at={[0,0,0]} size={[1.65,.18,.08]} color="#172c36"/>
        <mesh name="fill" position={[0,0,.05]}><boxGeometry args={[1.55,.1,.06]}/><meshBasicMaterial color="#c8fa58"/></mesh>
      </group>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,.02,0]}>
        <circleGeometry args={[.8,8]}/><meshBasicMaterial transparent opacity={.28} depthWrite={false} color="#0b1625"/>
      </mesh>
    </group>
    <instancedMesh ref={burstRef} args={[null,null,16]} visible={false} frustumCulled={false}>
      <boxGeometry/><meshBasicMaterial/>
    </instancedMesh>
  </>
}

function gameHud(engine, env, cue) {
  const s=engine.state
  return {remaining:Math.max(0,60-s.ticks/60),score:s.score,combo:s.combo,comboTicks:comboRemaining(s),cue,
    bestCombo:s.bestCombo,smashes:s.smashes,jumps:s.jumps,speed:s.player.speed,boosting:s.player.boostTimer>0,
    wave:s.wave,bossHp:s.wave===3?s.bots.find(n=>n.boss)?.health:null,weather:env.label,notice:engine.notice}
}
function PlayField({engineRef,inputRef,phase,arena,budget,onReady,onHud,onFinish,onReplayEnd,cameraMode}){
  const gltf=useGLTF(MODEL)
  const kart=useMemo(()=>{
    const original=gltf.scene.getObjectByName('PREFAB_kart_emerald')
    if(!original)throw new Error('The kart asset could not be found. Please reload.')
    const model=original.clone(true);model.position.set(0,0,0);model.rotation.set(0,0,0)
    return {model,resources:voxelizeSceneMaterials(model)}
  },[gltf.scene])
  useEffect(()=>{onReady(true);return()=>kart.resources.dispose()},[kart,onReady])
  const pointer=useRef(),targetRing=useRef(),kartRoot=useRef(),robots=useRef({}),bursts=useRef({}),hudTime=useRef(0),sun=useRef()
  const botDefs=useMemo(()=>new Map(arena.bots.map(d=>[d.id,d])),[arena])
  const envRef=useRef(showdownWeather(arena,0)),playerRef=useRef(engineRef.current.state.player)
  const scratch=useMemo(()=>({fragment:new THREE.Object3D(),tint:new THREE.Color(),target:new THREE.Vector3(),position:new THREE.Vector3(),sky:new THREE.Color(),overcast:new THREE.Color('#68818c')}),[])
  useLayoutEffect(()=>{
    if(phase!=='paused')return
    const engine=engineRef.current,s=engine.state,env=showdownWeather(engine.arena,s.ticks)
    onHud(gameHud(engine,env,targetCue(s,engine.arena)))
    hudTime.current=0
  },[phase,onHud,engineRef])
  useFrame(({camera,scene},rawDt)=>{
    const engine=engineRef.current,dt=Math.min(.25,Math.max(0,rawDt))
    if(phase==='running'&&!engine.state.done){
      const drive=drivingInput(inputRef.current)
      engine.accumulator+=dt
      while(engine.accumulator>=STEP&&!engine.state.done){
        engine.state=stepShowdown(engine.state,drive,engine.arena)
        recordReplay(engine.replay,engine.state)
        for(const event of engine.state.events){
          const now=performance.now()
          // A boost pad immediately after a smash should not erase its points.
          if(!event.points && engine.notice?.points && now-engine.notice.at<800)continue
          engine.notice={...event,at:now}
        }
        engine.accumulator-=STEP
      }
    }
    let state=engine.state
    if((phase==='replay'||phase==='exporting')&&engine.range){
      engine.replayTick=Math.min(engine.range.end,engine.replayTick+dt*60*.65)
      state=sampleReplay(engine.replay,engine.replayTick)||state
      if(engine.replayTick>=engine.range.end&&!engine.replayDone)engine.replayDone=true
    }
    engine.visual=state
    const p=state.player;playerRef.current=p
    const env=showdownWeather(engine.arena,state.tick??state.ticks??0);envRef.current=env
    scratch.sky.set('#99cbd8').lerp(scratch.overcast,env.cloudCover*.55)
    scene.background?.copy(scratch.sky)
    if(scene.fog){scene.fog.color.copy(scratch.sky);scene.fog.near=110-env.rain*30;scene.fog.far=250-env.snow*55}
    if(sun.current)sun.current.intensity=2.2-env.cloudCover*.6
    if(kartRoot.current){
      kartRoot.current.position.set(p.x,p.y,p.z)
      kartRoot.current.rotation.set(p.grounded?0:Math.max(-.22,Math.min(.28,p.vy*.025)),p.yaw,0,'YXZ')
    }
    const reduced=getPreferences().reducedMotion
    const cue=phase==='running'?targetCue(state,engine.arena):null
    if(pointer.current&&targetRing.current){
      pointer.current.visible=!!cue
      targetRing.current.visible=!!cue&&cue.kind!=='Ramp'
      if(cue){
        pointer.current.position.set(cue.x, cue.y+.25+(reduced?0:Math.sin(state.ticks*.09)*.22), cue.z)
        pointer.current.material.color.set(cue.kind==='Boss'?'#ff7059':cue.kind==='Gold'?'#ffdf3d':'#c8fa58')
        targetRing.current.material.color.copy(pointer.current.material.color)
        targetRing.current.position.set(cue.x,.03,cue.z)
        targetRing.current.scale.setScalar(cue.kind==='Boss'?1.7:1)
      }
    }
    for(const n of state.bots){
      const root=robots.current[n.id],burst=bursts.current[n.id]
      if(root){
        root.visible=n.health>0&&n.respawn<=0;root.position.set(n.x,0,n.z)
        const facing = n.boss || n.id==='bot-0' ? Math.atan2(n.x-p.x,n.z-p.z) : n.yaw
        root.rotation.y=facing
        const def=botDefs.get(n.id)
        if(!root.visible && !n.burst && !burst?.visible)continue
        const walk=reduced?0:Math.sin((state.ticks??state.tick??0)*STEP*(5+(def?.rate??.5)*6)+(def?.phase??0)*3)
        const legL=root.getObjectByName('legL'),legR=root.getObjectByName('legR'),armL=root.getObjectByName('armL'),armR=root.getObjectByName('armR'),body=root.getObjectByName('body')
        if(legL&&legR){legL.rotation.x=walk*.55;legR.rotation.x=-walk*.55}
        if(armL&&armR){armL.rotation.x=-walk*.45;armR.rotation.x=walk*.45}
        if(body){
          body.position.y=Math.abs(walk)*.06
          body.rotation.z=reduced?0:Math.max(0,(n.hitCooldown||0)-.6)*.55
        }
        const style=n.boss?'boss':n.gold?'gold':'base'
        if(root.userData.style!==style){
          root.userData.style=style
          root.scale.setScalar(n.boss?2:n.gold?1.13:1)
          root.getObjectByName('crown').visible=!!(n.gold||n.boss)
          const shell=root.getObjectByName('shell').children[0]
          const paint=new THREE.Color(n.boss?'#ff503d':n.gold?'#ffda4f':def.color)
          shellParts.forEach((part,i)=>{if(part.color==='#ffffff')shell.setColorAt(i,paint)})
          shell.instanceColor.needsUpdate=true
        }
        const bar=root.getObjectByName('bar'),fill=root.getObjectByName('fill')
        if(bar)bar.rotation.y=Math.atan2(camera.position.x-n.x,camera.position.z-n.z)-facing
        if(fill){const ratio=Math.max(.01,n.health/(n.maxHp||65));fill.scale.x=ratio;fill.position.x=-(1-ratio)*.77}
      }
      if(burst){
        burst.visible=!reduced&&n.burst>0
        if(burst.visible){
          const progress=1-n.burst/.8;burst.position.set(n.x,0,n.z)
          const bit=scratch.fragment
          for(let i=0;i<burst.count;i++){
            const angle=i*2.4,distance=.28+progress*(2+i%5),size=(.22+.11*(i%4))*(1-progress)
            bit.position.set(Math.cos(angle)*distance,1-progress+(2+i%4)*4*progress*(1-progress),Math.sin(angle)*distance)
            bit.rotation.set(angle+progress*5,progress*3,angle)
            bit.scale.setScalar(size)
            bit.updateMatrix()
            burst.setMatrixAt(i,bit.matrix)
            if(!burst.userData.colored)burst.setColorAt(i,scratch.tint.set(i%3===0?'#ffefa4':i%3===1?GLOW:botDefs.get(n.id).color))
          }
          burst.instanceMatrix.needsUpdate=true
          if(!burst.userData.colored){
            burst.userData.colored=true
            burst.instanceColor.needsUpdate=true
          }
        }
      }
    }
    scratch.target.set(p.x,1.25+p.y,p.z)
    if(phase==='lobby'){scratch.position.set(32,31,53);scratch.target.set(0,1,3)}
    else if(cameraMode==='aerial')scratch.position.set(p.x,42,p.z+12)
    else{
      const replaying=phase==='replay'||phase==='exporting',d=replaying?11:8.8+Math.abs(p.speed)*.06
      if(!replaying)scratch.target.set(p.x-2.35*Math.sin(p.yaw),1.84+p.y,p.z-2.35*Math.cos(p.yaw))
      scratch.position.set(p.x+Math.sin(p.yaw)*d+(replaying?2.8:0),p.y+(replaying?6:5.2),p.z+Math.cos(p.yaw)*d)
    }
    camera.up.set(0,1,0)
    if(engine.snap){camera.position.copy(scratch.position);engine.snap=false}else camera.position.lerp(scratch.position,1-Math.exp(-6*dt))
    camera.lookAt(scratch.target)
    hudTime.current+=dt
    if(hudTime.current>.1){
      hudTime.current=0
      if(phase==='running')onHud(gameHud(engine,env,cue))
    }
  })
  useFrame(({gl,scene,camera})=>{
    gl.render(scene,camera)
    const engine=engineRef.current
    try{engine.capture?.draw(gl.domElement)}catch{engine.capture?.cancel();engine.capture=null}
    if(engine.state.done&&!engine.finishedSent){
      engine.finishedSent=true
      try{engine.screenshot=gl.domElement.toDataURL('image/png')}catch{engine.screenshot=null}
      onFinish(engine.state)
    }
    if(engine.replayDone&&!engine.replayEndSent){engine.replayEndSent=true;onReplayEnd()}
  },1)
  return <>
    <ambientLight intensity={1.25}/><hemisphereLight args={['#e1f5fa','#5c7451',.9]}/>
    <directionalLight ref={sun} position={[-15,36,22]} intensity={2.1} castShadow={budget.shadows} shadow-mapSize={[512,512]} shadow-camera-left={-45} shadow-camera-right={45} shadow-camera-top={45} shadow-camera-bottom={-45}/>
    <BlockSky theme="arena" clockRef={envRef}/>
    <Arena arena={arena}/>
    <group ref={kartRoot}><KartKit model={kart.model} racerRef={playerRef}/></group>
    <mesh ref={targetRing} visible={false} rotation={[-Math.PI/2,0,0]}>
      <ringGeometry args={[1.18,1.4,12]}/><meshBasicMaterial color="#c8fa58"/>
    </mesh>
    <mesh ref={pointer} visible={false} rotation={[0,Math.PI/4,Math.PI]}>
      <coneGeometry args={[.65,.96,4]}/><meshBasicMaterial color="#c8fa58"/>
    </mesh>
    {arena.bots.map(def=><Robot key={def.id} def={def} rootRef={node=>{robots.current[def.id]=node}} burstRef={node=>{bursts.current[def.id]=node}}/>)}
    <WeatherParticles clockRef={envRef} playerRef={playerRef} phase={phase==='running'||phase==='replay'||phase==='exporting'?'racing':'paused'} budget={budget}/>
  </>
}
export default function ShowdownScene(props){
  return <Canvas dpr={Math.min(1.3,props.budget.dpr)} shadows={props.budget.shadows} camera={{position:[32,31,53],fov:57,near:.1,far:380}}
    gl={{alpha:false,antialias:props.budget.antialias,powerPreference:'high-performance'}}>
    <color attach="background" args={['#99cbd8']}/><fog attach="fog" args={['#99cbd8',70,140]}/>
    <Suspense fallback={null}><PlayField {...props}/></Suspense>
  </Canvas>
}
