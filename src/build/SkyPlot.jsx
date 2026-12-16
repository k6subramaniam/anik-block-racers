import React,{useEffect,useLayoutEffect,useMemo,useRef} from 'react'
import {useThree} from '@react-three/fiber'
import * as THREE from 'three'
import {createPixelTexture} from '../game/VoxelVisuals.jsx'
import {WIDTH,MATERIALS} from './plot.js'

// Suspended well above traffic, clear of the arch, race road and all routes.
// Hide the island in the driving overhead view to keep the kart unobstructed.
const ANCHOR=[-19,19,-79]
const half=(WIDTH-1)/2
const pos=i=>[i%WIDTH-half,Math.floor(i/WIDTH)-half]
const baseTiles=Array.from({length:WIDTH*WIDTH},(_,index)=>{
  const [x,z]=pos(index)
  return {x,z,y:-.18,index,color:index%2?'#85c64e':'#95d65a'}
})
const earth=[]
for(const {x,z} of baseTiles){
  const depth=Math.max(Math.abs(x),Math.abs(z))
  earth.push({x,z,y:-.85,color:'#b07a51'})
  if(depth<3)earth.push({x,z,y:-1.84,color:'#936042'})
  if(depth<2)earth.push({x,z,y:-2.83,color:'#815440'})
}

function WorkshopCamera({turn,top}){
  const set=useThree(state=>state.set),get=useThree(state=>state.get)
  const {width,height}=useThree(state=>state.size)
  const camera=useMemo(()=>new THREE.OrthographicCamera(-1,1,1,-1,.1,24),[])
  useLayoutEffect(()=>{
    const previous=get().camera
    set({camera})
    return()=>set({camera:previous})
  },[camera,get,set])
  useLayoutEffect(()=>{
    const portrait=width<height
    const availableH=height-(portrait?230:80)
    const availableW=width-(portrait?16:150)
    const zoom=Math.max(8,Math.min(availableW/(top?7.35:10.35),availableH/(top?7.35:11.6)))
    const angle=turn*Math.PI/2+(top?0:.62)
    const focus=new THREE.Vector3(...ANCHOR)
    focus.y+=top?0:1.55
    camera.up.set(0,1,0)
    if(top)camera.up.set(-Math.sin(angle),0,-Math.cos(angle))
    camera.position.copy(focus).add(new THREE.Vector3(Math.sin(angle)*(top?0:12),top?17:12,Math.cos(angle)*(top?0:12)))
    camera.lookAt(focus)
    Object.assign(camera,{left:-width/2,right:width/2,top:height/2,bottom:-height/2,zoom,manual:true})
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  },[camera,turn,top,width,height])
  return null
}

// Per-face shading makes the grid and building materials readable at night.
const shades=new Float32Array([.55,.63,1,.45,.77,.7].flatMap(value=>Array(12).fill(value)))
function Pile({items,kind,plot,active}){
  const ref=useRef()
  const texture=useMemo(()=>createPixelTexture(kind),[kind])
  useEffect(()=>()=>texture.dispose(),[texture])
  useLayoutEffect(()=>{
    const mesh=ref.current, matrix=new THREE.Matrix4(),tint=new THREE.Color()
    items.forEach(({x,y,z,color},i)=>{
      mesh.setMatrixAt(i,matrix.makeTranslation(x,y,z))
      mesh.setColorAt(i,tint.set(color))
    })
    mesh.count=items.length
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    mesh.computeBoundingSphere()
  },[items])
  const hit=(e,place)=>{
    const i=items[e.instanceId]?.index
    if(i==null)return
    e.stopPropagation()
    if(place&&e.button===0)plot.tap(i)
    else if(e.pointerType==='mouse')plot.select(i)
  }
  return <instancedMesh ref={ref} args={[undefined,undefined,items.length]}
    onPointerDown={active?(e)=>hit(e,true):undefined}
    onPointerMove={active?(e)=>hit(e,false):undefined}>
    <boxGeometry args={[.992,kind==='grass'?.36:.992,.992]}>
      <bufferAttribute attach="attributes-color" args={[shades,3]}/>
    </boxGeometry>
    <meshBasicMaterial vertexColors map={texture} toneMapped={false} color={kind==='glow'?[1.5,1.25,1]:[1,1,1]}/>
  </instancedMesh>
}

export default function SkyPlot({plot,active}){
  const groups=useMemo(()=>{
    const columns=MATERIALS.map(()=>[])
    plot.cells.forEach((stack,index)=>{
      const [x,z]=pos(index)
      Array.from(stack).forEach((id,y)=>columns[id].push({index,x,z,y:y+.5,color:MATERIALS[id].color}))
    })
    return columns
  },[plot.cells])
  const [x,z]=pos(plot.cursor)
  return <group position={ANCHOR} name="Sky Workshop">
    {active&&<WorkshopCamera turn={plot.turn} top={plot.top}/>}
    <Pile kind="grass" items={baseTiles} active={active} plot={plot}/>
    <Pile kind="dirt" items={earth}/>
    {groups.map((items,i)=>items.length>0&&<Pile key={i} kind={MATERIALS[i].id} items={items} active={active} plot={plot}/>)}
    {active&&<>
      <gridHelper args={[WIDTH,WIDTH,0x567336,0x567336]} position={[0,.005,0]}/>
      <mesh position={[x,plot.cells[plot.cursor].length+.016,z]} rotation={[-Math.PI/2,0,0]}>
        <ringGeometry args={[.54,.71,4,1,Math.PI/4]}/>
        <meshBasicMaterial color={plot.tool===-1?'#ff543f':'#ffffce'} toneMapped={false}/>
      </mesh>
    </>}
  </group>
}
