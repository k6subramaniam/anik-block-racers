import React, {useEffect, useMemo, useRef} from 'react'
import {BlockBatch,createPixelTexture} from './VoxelVisuals.jsx'
import {WATER_BODIES} from './water.js'
import {useFrame} from '@react-three/fiber'
import * as THREE from 'three'
import {nearestRoad,ROAD_WIDTH} from './track.js'
import {LANDMARK_OBSTACLES,RELICS,ZONES} from './openWorld.js'

/** Instanced ambient vegetation adds life across the large world at just a
 * handful of draw calls, keeping Galaxy GPU load lower than hundreds of meshes.
 * These are small, non-collidable foliage pieces, not solid obstacles.
 */
function deterministicRandom(seed){
  let x=seed>>>0
  return ()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296}
}

const PATCHES=(()=>{
  const rng=deterministicRandom(61029), bushes=[],rocks=[],mushrooms=[]
  for(let k=0;k<850;k++){
    const x=(rng()-.5)*285,z=(rng()-.5)*238
    if(WATER_BODIES.some(b=>((x-b.x)/b.rx)**2+((z-b.z)/b.rz)**2<1.2))continue
    if(nearestRoad({x,z}).distance<ROAD_WIDTH/2+2.6)continue
    if(Math.abs(x)<6 && z< -33 && z> -110)continue // central portal pathway
    if(ZONES.some(p=>Math.hypot(p.x-x,p.z-z)<13))continue
    if(LANDMARK_OBSTACLES.some(o=>Math.hypot(o.x-x,o.z-z)<o.radius+3))continue
    const item={x,z,scale:.48+rng()*.75}
    const count=bushes.length+rocks.length+mushrooms.length
    if(count>=260)break
    if(x < -39 && z>35)rocks.push(item)
    else if(x>39&&z>35)rocks.push(item)
    else if(x>39&&z< -34)mushrooms.push(item)
    else bushes.push(item)
  }
  return {bushes,rocks,mushrooms}
})()

const sprouts=PATCHES.bushes.flatMap(({x,z,scale:s},i)=>[
  {x,z,y:.36*s,w:1.7*s,h:.73*s,d:1.43*s,color:'#508c46'},
  {x:x+.21,z,y:.95*s,w:s,h:.46*s,d:.85*s,color:i%3===1?'#93bf43':'#76b350'},
])
const pebbles=PATCHES.rocks.flatMap(({x,z,scale:s})=>[
  {x,z,y:.37*s,w:1.39*s,h:.76*s,d:1.45*s,color:x<0?'#d5a574':'#896357'},
  {x:x-.87*s,z:z+.52*s,y:.18*s,w:.68*s,h:.38*s,d:.55*s,color:'#c29a7d'},
])
const toadstools=PATCHES.mushrooms.flatMap(({x,z,scale:s},i)=>[
  {x,z,y:.32*s,w:.32*s,h:.66*s,d:.32*s,color:'#f6e5bb'},
  {x,z,y:.82*s,w:1.18*s,h:.34*s,d:1.09*s,color:i%2?'#fb6242':'#b367fd'},
  {x:x+.27*s,z:z-.18*s,y:1.01*s,w:.24*s,h:.06*s,d:.24*s,color:'#ffebc9'},
])

export function OpenWorldDecor(){
  const maps=useMemo(()=>['leaves','stone','wool'].map(k=>createPixelTexture(k)),[])
  useEffect(()=>()=>maps.forEach(t=>t.dispose()),[maps])
  return <group name="OW_GPU_instanced_landscape">
    <BlockBatch items={sprouts} texture={maps[0]} name="OW_bushes"/>
    <BlockBatch items={pebbles} texture={maps[1]} name="OW_pebbles"/>
    <BlockBatch items={toadstools} texture={maps[2]} name="OW_toadstools"/>
  </group>
}

export function RelicMarkers({collected=[]}){
  const groupRef=useRef()
  useFrame(({clock})=>{
    if(!groupRef.current)return
    groupRef.current.children.forEach((node,i)=>{
      node.rotation.y=clock.elapsedTime*.8+i*.7
      node.position.y=1.85+Math.sin(clock.elapsedTime*2+i*.6)*.3
    })
  })
  const found=useMemo(()=>new Set(collected),[collected])
  return <group ref={groupRef} name="OW_world_relics">
    {RELICS.map((relic,i)=>found.has(relic.id)?null:<group key={relic.id} name={`OW_PICKUP_${relic.id}`} position={[relic.x,1.85,relic.z]}>
      <mesh rotation={[.28,Math.PI/4,.28]}><octahedronGeometry args={[1.38,0]}/><meshStandardMaterial color={relic.color} roughness={.23} metalness={.1} emissive={relic.color} emissiveIntensity={.4}/></mesh>
      <mesh position={[0,-1.13,0]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[1.2,1.5,24]}/><meshBasicMaterial color={relic.color} transparent opacity={.78} side={THREE.DoubleSide}/></mesh>
    </group>)}
  </group>
}
