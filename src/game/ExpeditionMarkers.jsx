import React, {useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import {findMission,TREASURES} from './expeditions.js'

function Gate({route,index,active}){
  const gate=route.gates[index]
  if(!gate)return null
  const previous=route.gates[index-1]||route.start
  const color=index===route.gates.length-1?'#ffd655':'#bcfa59'
  const paint=<meshBasicMaterial color={color} transparent={!active} opacity={active?1:.4}/>
  return <group position={[gate.x,.22,gate.z]} rotation-y={Math.atan2(gate.x-previous.x,gate.z-previous.z)}>
    {[-1,1].map(side=><mesh key={side} position={[4.5*side,2.7,0]}>
      <boxGeometry args={[.32,5.4,.32]}/>{paint}
    </mesh>)}
    <mesh position={[0,5.5,0]}><boxGeometry args={[9.3,.5,.4]}/>{paint}</mesh>
    <mesh rotation-x={-Math.PI/2}><ringGeometry args={[4.15,4.5,32]}/>{paint}</mesh>
    {active&&[-1,1].map(side=><mesh key={side} position={[side*.72,7,0]} rotation-z={side*.54}>
      <boxGeometry args={[1.95,.65,.45]}/>{paint}
    </mesh>)}
  </group>
}

function Treasure({place}){
  const star=useRef()
  useFrame(({clock})=>{
    if(!star.current)return
    star.current.rotation.y=clock.elapsedTime*1.9
    star.current.position.y=2.6+.25*Math.sin(clock.elapsedTime*3)
  })
  return <group position={[place.x,.18,place.z]}>
    <mesh position-y={.7}><boxGeometry args={[2,1.4,1.4]}/><meshStandardMaterial color="#a25b21"/></mesh>
    <mesh position-y={1.4}><boxGeometry args={[2.1,.36,1.5]}/><meshStandardMaterial color="#ffbe29"/></mesh>
    {[-.7,.7].map(x=><mesh key={x} position={[x,.8,0]}>
      <boxGeometry args={[.23,1.64,1.54]}/><meshStandardMaterial color="#4b3433"/>
    </mesh>)}
    <mesh position-y={1}><boxGeometry args={[.38,.45,1.6]}/><meshBasicMaterial color="#fff679"/></mesh>
    <mesh ref={star}><octahedronGeometry args={[.62]}/><meshBasicMaterial color="#fff167"/></mesh>
  </group>
}

export default function ExpeditionMarkers({mission,secrets=[]}){
  const route=mission&&findMission(mission.id)
  return <>
    {route&&<><Gate route={route} index={mission.gate} active/><Gate route={route} index={mission.gate+1}/></>}
    {TREASURES.filter(t=>!secrets.includes(t.id)).map(t=><Treasure key={t.id} place={t}/>)}
  </>
}
