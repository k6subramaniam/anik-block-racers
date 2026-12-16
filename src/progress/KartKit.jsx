import React, {useEffect, useLayoutEffect, useSyncExternalStore, useRef, useState} from 'react'
import {useFrame} from '@react-three/fiber'
import {readGarage,garageModifiers} from '../studio/garage.js'
import {KITS} from './profile.js'
import {getPreferences,subscribePreferences} from '../preferences.js'

function loadKit() {
  const garage=readGarage()
  const kit=garage.career.kit
  return {...kit,paint:garageModifiers(garage).color}
}
function Block({pos,size,color}){
  return <mesh position={pos} scale={size}>
    <boxGeometry/><meshStandardMaterial color={color} roughness={.48}/>
  </mesh>
}
function selectedColor(kit,key) {
  return KITS[key].find(x=>x.id===kit[key])?.color
}

// Change only the driver's copy of the material. The same model is also the
// source for rival karts, so editing its shared materials can tint the scenery.
function paintDriver(model,kit){
  const restore=[]
  const suit=selectedColor(kit,'suit')
  model.traverse(n=>{
    if(!n.isMesh||!n.material?.color)return
    const body=/_(body|hood|rear_wing|front_spoiler)$/.test(n.name)
    if(!body&&!/_(driver|helm)$/.test(n.name))return
    const original=n.material
    const mat=original.clone()
    mat.color.set(body?kit.paint:(suit||kit.paint))
    if(body&&kit.finish==='chrome'){
      mat.metalness=.32
      mat.roughness=.12
      mat.color.lerp({r:1,g:1,b:1},.32)
    }
    n.material=mat
    restore.push(()=>{n.material=original;mat.dispose()})
  })
  return ()=>restore.forEach(dispose=>dispose())
}

// This mesh decoration never changes a collision body or screen-space positions.
export default function KartKit({model,racerRef}){
  const [kit,setKit]=useState(loadKit)
  const parts=useRef(),wake=useRef()
  const reduced=useSyncExternalStore(subscribePreferences,getPreferences,getPreferences).reducedMotion
  useEffect(()=>{
    const update=()=>setKit(loadKit())
    window.addEventListener('anik-kit-change',update)
    return ()=>window.removeEventListener('anik-kit-change',update)
  },[])
  useLayoutEffect(()=>paintDriver(model,kit),[model,kit])
  useFrame(()=>{
    if(!parts.current)return
    parts.current.visible=model.visible
    parts.current.position.copy(model.position)
    parts.current.quaternion.copy(model.quaternion)
    if(!wake.current)return
    const speed=racerRef?.current?.speed||0
    wake.current.visible=speed>6
    wake.current.scale.z=Math.min(1.4,speed/21)
  })
  const rims=selectedColor(kit,'wheels')
  const suit=selectedColor(kit,'suit')
  const trail=selectedColor(kit,'trail')
  return <>
    <primitive object={model} dispose={null}/>
    <group ref={parts}>
      {kit.body==='rally'&&<>
        <Block pos={[0,1.54,1.14]} size={[1.62,.16,.16]} color={kit.paint}/>
        <Block pos={[0,.52,1.41]} size={[1.93,.27,.16]} color="#323e42"/>
        {[-1,1].map(s=><group key={s}>
          <Block pos={[s*.72,1.27,1.14]} size={[.14,.48,.15]} color="#343f48"/>
          <Block pos={[s*.57,1.68,1.14]} size={[.25,.16,.15]} color="#ffd85f"/>
          <Block pos={[s*.97,.9,.88]} size={[.49,.15,.99]} color={kit.paint}/>
        </group>)}
      </>}
      {kit.body==='formula'&&<>
        <Block pos={[0,1.39,1.32]} size={[2.28,.14,.52]} color={kit.paint}/>
        <Block pos={[0,.7,1.42]} size={[.65,.45,.22]} color="#15222d"/>
        {[-1,1].map(s=><group key={s}>
          <Block pos={[s*1.1,1.3,1.32]} size={[.11,.42,.65]} color="#212c3f"/>
          <Block pos={[s*.85,.67,0]} size={[.52,.39,.84]} color={kit.paint}/>
        </group>)}
      </>}
      {kit.finish==='stripe'&&[-1,1].map(s=><group key={s}>
        <Block pos={[s*.25,kit.body==='formula'?1.47:1.34,1.28]} size={[.15,.05,.54]} color="#f5fff7"/>
        <Block pos={[s*.25,.75,1.31]} size={[.15,.49,.06]} color="#f5fff7"/>
      </group>)}
      {suit&&<Block pos={[0,2.207,.36]} size={[.19,.05,.78]} color="#f7faff"/>}
      {rims&&[-1,1].map(s=><group key={s}>
        {[-.89,.89].map(z=><mesh key={z} position={[s*1.19,.46,z]} rotation={[0,0,Math.PI/2]}>
          <cylinderGeometry args={[.235,.235,.07,8]}/><meshStandardMaterial color={rims}/>
        </mesh>)}
        <Block pos={[s*.95,.46,1.24]} size={[.25,.12,.06]} color={rims}/>
      </group>)}
      {trail&&!reduced&&<group ref={wake} position={[0,.23,1.32]}>
        {[-1,1].map(s=><mesh key={s} position={[s*.67,0,1.55]}>
          <boxGeometry args={[.16,.07,3.1]}/>
          <meshBasicMaterial color={trail} transparent opacity={.72} depthWrite={false} toneMapped={false}/>
        </mesh>)}
      </group>}
    </group>
  </>
}
