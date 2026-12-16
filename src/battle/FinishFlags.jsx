import React,{useLayoutEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import * as THREE from 'three'

/** Both checkered pennants, one draw call. Fixed poses in reduced motion. */
export default function FinishFlags({track,reduced,active}){
  const ref=useRef(),last=useRef(-1)
  const paint=useMemo(()=>{
    const matrix=new THREE.Object3D(),dark=new THREE.Color('#102430'),light=new THREE.Color('#f8ffe8')
    const edge=track.width/2+1.82
    return (mesh,time,color)=>{
      let i=0
      for(const side of [-1,1])for(let col=0;col<6;col++){
        const phase=time*4-col*.85+side
        const sway=col*.075*Math.sin(phase)
        for(let row=0;row<3;row++){
          matrix.position.set(side*(edge+.22+col*.44),4.87-row*.44,sway)
          matrix.rotation.y=side*.42*Math.cos(phase)
          matrix.scale.set(.48,.45,.12)
          matrix.updateMatrix()
          mesh.setMatrixAt(i,matrix.matrix)
          if(color)mesh.setColorAt(i,(col+row)%2?dark:light)
          i++
        }
      }
      mesh.instanceMatrix.needsUpdate=true
      if(color)mesh.instanceColor.needsUpdate=true
    }
  },[track])
  useLayoutEffect(()=>{paint(ref.current,0,true)},[paint,reduced])
  useFrame(({clock})=>{
    if(!active||reduced||!ref.current||clock.elapsedTime-last.current<1/18)return
    last.current=clock.elapsedTime
    paint(ref.current,clock.elapsedTime,false)
  })
  const start=track.gates[0]
  return <instancedMesh name="FINISH_PENNANTS" ref={ref} args={[null,null,36]} position={[start.x,start.y,start.z]} rotation={[0,start.yaw,0]}>
    <boxGeometry/><meshBasicMaterial toneMapped={false}/>
  </instancedMesh>
}
