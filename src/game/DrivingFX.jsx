import React,{useEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import * as THREE from 'three'
import {ghostAt} from './ghost.js'
import {getPreferences} from '../preferences.js'

export function GhostKart({kart, trace, playerRef}) {
  const model=useMemo(()=>{
    const body=kart.clone(true)
    const material=new THREE.MeshBasicMaterial({color:'#89eaff',transparent:true,opacity:.32,depthWrite:false})
    body.traverse(node=>{
      if(node.isMesh){node.material=material; node.castShadow=false}
    })
    return {body,material}
  },[kart])
  useEffect(()=>()=>model.material.dispose(),[model])
  useFrame(()=>{
    const p=playerRef.current
    const g=ghostAt(trace,p.elapsed)
    model.body.visible=!!g && Math.hypot(g.x-p.x,g.z-p.z)>1.5
    if (!model.body.visible) return
    model.body.position.set(g.x,.05,g.z)
    model.body.rotation.set(0,g.yaw,0)
  })
  return <primitive object={model.body} dispose={null}/>
}

/** Two short streaks and a small pool of sparks behind the driven wheels.
 * Cyan means charging; gold means releasing drift will boost. */
export function DriftSparks({playerRef}) {
  const mesh=useRef()
  const dummy=useMemo(()=>new THREE.Object3D(),[])
  useFrame(()=>{
    const p=playerRef.current,m=mesh.current
    if(!m) return
    m.visible=p.driftCharge>0
    if(!m.visible)return
    const quiet=getPreferences().reducedMotion
    const ready=p.driftCharge>=.99
    m.material.color.set(ready?'#ffd14e':'#70eaff')
    const cos=Math.cos(p.yaw),sin=Math.sin(p.yaw)
    let count=0
    for(const side of [-1,1]) for(let i=0;i<(quiet?1:7);i++){
      const t=i?(p.elapsed*3+i*.17)%1:0
      const x=side*(.72+.38*t),z=1.05+t*(.8+p.driftCharge)
      dummy.position.set(p.x+x*cos+z*sin,.23+1.6*t*(1-t),p.z+z*cos-x*sin)
      dummy.rotation.set(i?t*3:0,p.yaw,0)
      dummy.scale.set(.09,.09,i?.15:.25+.6*p.driftCharge)
      dummy.updateMatrix()
      m.setMatrixAt(count++,dummy.matrix)
    }
    m.count=count
    m.instanceMatrix.needsUpdate=true
  })
  return <instancedMesh ref={mesh} args={[null,null,14]} frustumCulled={false}>
    <boxGeometry/><meshBasicMaterial toneMapped={false}/>
  </instancedMesh>
}
