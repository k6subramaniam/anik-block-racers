import React, {useEffect,useLayoutEffect,useMemo,useSyncExternalStore,useRef,useState} from 'react'
import {useFrame} from '@react-three/fiber'
import * as THREE from 'three'
import {readGarage,garageModifiers} from '../studio/garage.js'
import {kartBlocks,selectedColor,chipPalette,chipCount} from './kartBlocks.js'
import {getPreferences,subscribePreferences} from '../preferences.js'

function loadKit() {
  const garage=readGarage()
  return {...garage.career.kit,paint:garageModifiers(garage).color}
}

function Blocks({items}){
  const ref=useRef()
  useLayoutEffect(()=>{
    const m=ref.current,pose=new THREE.Object3D(),color=new THREE.Color()
    items.forEach(([x,y,z,w,h,d,c],i)=>{
      pose.position.set(x,y,z)
      pose.scale.set(w,h,d)
      pose.updateMatrix()
      m.setMatrixAt(i,pose.matrix)
      m.setColorAt(i,color.set(c))
    })
    m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true
    m.computeBoundingSphere()
  },[items])
  return <instancedMesh ref={ref} args={[null,null,items.length]}>
    <boxGeometry/><meshStandardMaterial roughness={.76} flatShading/>
  </instancedMesh>
}

// Only the player's copy receives these parts. Future rivals and ghosts
// cloned from the source model retain their original geometry and paint.
function buildChassis(model,kit){
  const body=model.clone(true),paints=[]
  body.position.set(0,0,0)
  body.rotation.set(0,0,0)
  body.visible=true
  body.traverse(n=>{
    if(!n.isMesh)return
    if(/_(wheel_|driver$|helm$|face_visor$|rear_lamp_)/.test(n.name)){
      n.visible=false
      return
    }
    if(!/_(body|hood|rear_wing|front_spoiler)$/.test(n.name)||!n.material?.color)return
    const mat=n.material.clone()
    mat.color.set(kit.paint)
    if(kit.finish==='chrome'){
      mat.metalness=.32
      mat.roughness=.12
      mat.color.lerp({r:1,g:1,b:1},.32)
    }
    n.material=mat
    paints.push(mat)
  })
  return {body,sourceMesh:model.getObjectByProperty('isMesh',true),dispose:()=>paints.forEach(m=>m.dispose())}
}

// Drive the short arcs by metres travelled, so a pause freezes both dust
// and suspension. Eight pooled cubes cover even a full-speed boost.
function RoadChips({racerRef,driver}){
  const mesh=useRef()
  const t=useMemo(()=>({dummy:new THREE.Object3D(),color:new THREE.Color(),distance:0,x:0,z:0,yaw:0,turn:0}),[])
  useFrame(()=>{
    const p=racerRef?.current,m=mesh.current
    if(!m||!driver.current||!p)return
    const travel=Math.hypot(p.x-t.x,p.z-t.z)
    if(travel>0&&travel<10){
      t.turn=THREE.MathUtils.clamp(Math.sin(p.yaw-t.yaw)*8/travel,-1,1)
      t.distance+=travel
    }else if(travel>=10)t.turn=0
    t.x=p.x;t.z=p.z;t.yaw=p.yaw
    const count=chipCount(p,t.turn,getPreferences().reducedMotion)
    m.visible=!!count
    driver.current.position.y=count ? .022*Math.sin(t.distance*1.67):0
    driver.current.rotation.z=count?t.turn*.068:0
    if(!count)return
    const palette=chipPalette(p),boost=p.boostTimer>0||p.turbo>0
    m.count=count
    for(let i=0;i<count;i++){
      const f=(t.distance/3.25+i*.36)%1,side=i%2?-1:1
      const size=(.084+.035*(i%3))*(1-f*f)
      t.dummy.position.set(side*((boost ? .49 : .96)+(.55+i*.06)*f),
        (boost ? .48 : .2)+f*(1-f)*(1.12+.2*(i%3)),(boost?1.61:1.38)+2.3*f)
      t.dummy.scale.setScalar(size)
      t.dummy.rotation.set(f*3,f*2,i)
      t.dummy.updateMatrix()
      m.setMatrixAt(i,t.dummy.matrix)
      m.setColorAt(i,t.color.set(palette[i%3]))
    }
    m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true
  })
  return <instancedMesh ref={mesh} args={[null,null,8]} frustumCulled={false}>
    <boxGeometry/><meshBasicMaterial toneMapped={false}/>
  </instancedMesh>
}

export default function KartKit({model,racerRef}){
  const [kit,setKit]=useState(loadKit)
  const parts=useRef(),driver=useRef(),wake=useRef()
  const reduced=useSyncExternalStore(subscribePreferences,getPreferences,getPreferences).reducedMotion
  const chassis=useMemo(()=>buildChassis(model,kit),[model,kit])
  const blocks=useMemo(()=>kartBlocks(kit),[kit])
  useEffect(()=>()=>chassis.dispose(),[chassis])
  useEffect(()=>{
    const update=()=>setKit(loadKit())
    window.addEventListener('anik-kit-change',update)
    return ()=>window.removeEventListener('anik-kit-change',update)
  },[])
  useFrame(()=>{
    if(!parts.current)return
    parts.current.visible=model.visible
    parts.current.position.copy(model.position)
    parts.current.quaternion.copy(model.quaternion)
    // The scene updates the source when the graphics budget changes.
    const shadows=!!chassis.sourceMesh?.castShadow
    if(chassis.shadows!==shadows){
      chassis.shadows=shadows
      parts.current.traverse(n=>{if(n.isMesh && !n.material.isMeshBasicMaterial)n.castShadow=shadows})
    }
    if(!wake.current)return
    const speed=racerRef?.current?.speed||0
    wake.current.visible=speed>6
    wake.current.scale.z=Math.min(1.4,speed/21)
  })
  const trail=selectedColor(kit,'trail')
  return <group ref={parts}>
    <primitive object={chassis.body} dispose={null}/>
    <Blocks items={blocks.body}/>
    <group ref={driver}><Blocks items={blocks.driver}/></group>
    <RoadChips racerRef={racerRef} driver={driver}/>
    {trail&&!reduced&&<group ref={wake} position={[0,.23,1.32]}>
      {[-1,1].map(s=><mesh key={s} position={[s*.67,0,1.55]}>
        <boxGeometry args={[.16,.07,3.1]}/>
        <meshBasicMaterial color={trail} transparent opacity={.72} depthWrite={false} toneMapped={false}/>
      </mesh>)}
    </group>}
  </group>
}
