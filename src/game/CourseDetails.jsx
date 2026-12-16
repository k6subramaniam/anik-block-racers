import React,{useMemo,useLayoutEffect,useEffect,useRef} from 'react'
import * as THREE from 'three'
import {coursePixels,gateBlocks} from './courseArt.js'
import {createPixelTexture} from './VoxelVisuals.jsx'

export function useCourseMap(kind, repeatX=1) {
  const texture=useMemo(()=>{
    if(kind==='stone')return createPixelTexture('stone')
    const size=kind==='pavers'?64:16
    const map=new THREE.DataTexture(coursePixels(kind),size,size)
    map.wrapS=map.wrapT=THREE.RepeatWrapping
    map.generateMipmaps=true
    map.minFilter=THREE.NearestMipmapLinearFilter
    map.magFilter=THREE.NearestFilter
    map.colorSpace=THREE.SRGBColorSpace
    map.repeat.set(repeatX,1)
    map.needsUpdate=true
    return map
  },[kind,repeatX])
  useEffect(()=>()=>texture.dispose(),[texture])
  return texture
}

export function CourseGates({gates,width,color}) {
  const solid=useRef(), lights=useRef(), stone=useCourseMap('stone')
  const parts=useMemo(()=>{
    const groups=[[],[]]
    for(const g of gates) for(const p of gateBlocks(width,g.color||color,!g.index)){
      groups[+p.lit].push({...p,x:g.x+Math.cos(g.yaw)*p.x,z:g.z-Math.sin(g.yaw)*p.x,y:(g.y||0)+p.y,yaw:g.yaw})
    }
    return groups
  },[gates,width,color])
  useLayoutEffect(()=>{
    const transform=new THREE.Object3D(), tint=new THREE.Color()
    parts.forEach((list,i)=>{
      const mesh=(i?lights:solid).current
      list.forEach((p,j)=>{
        transform.position.set(p.x,p.y,p.z)
        transform.rotation.y=p.yaw
        transform.scale.set(p.w,p.h,p.d)
        transform.updateMatrix()
        mesh.setMatrixAt(j,transform.matrix)
        mesh.setColorAt(j,tint.set(p.color))
      })
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor.needsUpdate=true
      mesh.computeBoundingSphere()
    })
  },[parts])
  return <group name="COURSE_LANTERN_GATES">
    <instancedMesh ref={solid} args={[null,null,parts[0].length]}><boxGeometry/><meshStandardMaterial map={stone} roughness={1}/></instancedMesh>
    <instancedMesh ref={lights} args={[null,null,parts[1].length]}><boxGeometry/><meshBasicMaterial toneMapped={false}/></instancedMesh>
  </group>
}
