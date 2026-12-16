import {CourseGates,useCourseMap} from './CourseDetails.jsx'
import React, {useLayoutEffect, useMemo, useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import * as THREE from 'three'
import {TRACK, ROAD_WIDTH, LANE_OFFSETS, trackPoint, FINISH_INDEX, CHECKPOINT_1_INDEX, CHECKPOINT_2_INDEX, BOOST_PADS, COINS} from './track.js'

/** The six-lane Voxel Valley Grand Circuit, built from the track samples so the
 * visible road, lane markings, gates and pickups always match the race rules.
 * Everything is merged or instanced to keep draw calls low on Galaxy phones.
 */
const N = TRACK.length
const HALF = ROAD_WIDTH / 2
const GATES = [FINISH_INDEX,CHECKPOINT_1_INDEX,CHECKPOINT_2_INDEX].map((sample,index)=>({
  ...trackPoint(sample), index, color:['#bcff56','#69efff','#ffb357'][index]
}))

// A flat strip between two lateral offsets; `keep(i)` drops samples to make dashes.
function strip(inner, outer, y, keep = () => true) {
  const positions = []
  for (let i = 0; i < N; i++) {
    if (!keep(i)) continue
    const a0 = trackPoint(i, inner), a1 = trackPoint(i, outer), b0 = trackPoint(i + 1, inner), b1 = trackPoint(i + 1, outer)
    // inner < outer, so (a0, a1, b0) is counter-clockwise from above and faces up.
    positions.push(a0.x, y, a0.z, a1.x, y, a1.z, b0.x, y, b0.z, a1.x, y, a1.z, b1.x, y, b1.z, b0.x, y, b0.z)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  // World-aligned blocks keep their proportions around hairpins.
  if (outer-inner >= ROAD_WIDTH) {
    const uv=[]
    for(let i=0;i<positions.length;i+=3) uv.push(positions[i]/7,positions[i+2]/7)
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  }
  geometry.computeVertexNormals()
  return geometry
}

function useStrips() {
  return useMemo(() => {
    const dividers = LANE_OFFSETS.slice(0, -1).map((o, i) => (o + LANE_OFFSETS[i + 1]) / 2)
    const merge = list => {
      const positions = list.flatMap(g => Array.from(g.getAttribute('position').array))
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      g.computeVertexNormals()
      list.forEach(x => x.dispose())
      return g
    }
    return {
      // Same height as the original Higgsfield road ribbon: above terrain tiles (y <= .062)
      // and the dirt trails to each zone (top y .076) where they cross the circuit.
      road: strip(-HALF, HALF, .16),
      edges: merge([strip(-HALF + .25, -HALF + .5, .17), strip(HALF - .5, HALF - .25, .17)]),
      dashes: merge(dividers.map(d => strip(d - .09, d + .09, .17, i => i % 2 === 0))),
    }
  }, [])
}

function Curbs() {
  const ref = useRef()
  const stone=useCourseMap("stone")
  const count = N * 2
  useLayoutEffect(() => {
    const m = new THREE.Object3D(), red = new THREE.Color('#d8483c'), white = new THREE.Color('#f2eee6')
    let k = 0
    for (let i = 0; i < N; i++) for (const side of [-1, 1]) {
      const a = trackPoint(i, side * (HALF + .45)), b = trackPoint(i + 1, side * (HALF + .45))
      m.position.set((a.x + b.x) / 2, .17, (a.z + b.z) / 2)
      m.rotation.set(0, Math.atan2(-(b.x - a.x), -(b.z - a.z)), 0)
      m.scale.set(1, 1, Math.hypot(b.x - a.x, b.z - a.z) + .02)
      m.updateMatrix()
      ref.current.setMatrixAt(k, m.matrix)
      ref.current.setColorAt(k++, i % 2 ? red : white)
    }
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.instanceColor.needsUpdate = true
    ref.current.computeBoundingSphere()
  }, [])
  return <instancedMesh ref={ref} args={[null, null, count]} receiveShadow>
    <boxGeometry args={[.9, .31, 1]}/><meshStandardMaterial map={stone} roughness={.85}/>
  </instancedMesh>
}

function FinishLine() {
  const ref = useRef(), p = trackPoint(FINISH_INDEX), cols = 16
  useLayoutEffect(() => {
    const m = new THREE.Object3D(), black = new THREE.Color('#1d1f23'), white = new THREE.Color('#f4f4f0')
    for (let row = 0; row < 2; row++) for (let c = 0; c < cols; c++) {
      m.position.set(-HALF + (c + .5) * ROAD_WIDTH / cols, .175, (row - .5) * .9)
      m.updateMatrix()
      ref.current.setMatrixAt(row * cols + c, m.matrix)
      ref.current.setColorAt(row * cols + c, (row + c) % 2 ? black : white)
    }
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.instanceColor.needsUpdate = true
  }, [])
  return <group position={[p.x, 0, p.z]} rotation={[0, p.yaw, 0]} name="GRAND_CIRCUIT_finish">
    <instancedMesh ref={ref} args={[null, null, cols * 2]}><boxGeometry args={[ROAD_WIDTH / cols, .02, .9]}/><meshStandardMaterial roughness={.7}/></instancedMesh>
  </group>
}

// One batch for all four pads and their stepped, double-width chevrons.
function BoostPads() {
  const ref=useRef()
  useLayoutEffect(()=>{
    const m=new THREE.Object3D(), tint=new THREE.Color()
    let count=0
    for(const pad of BOOST_PADS){
      const c=Math.cos(pad.yaw), s=Math.sin(pad.yaw)
      const add=(x,y,z,w,h,d,color)=>{
        m.position.set(pad.x+c*x+s*z,y,pad.z-s*x+c*z)
        m.rotation.y=pad.yaw
        m.scale.set(w,h,d)
        m.updateMatrix()
        ref.current.setMatrixAt(count,m.matrix)
        ref.current.setColorAt(count++,tint.set(color))
      }
      add(0,.194,0,3.1,.05,3.6,'#243145')
      for(const side of [-1,1])add(side*1.425,.237,0,.16,.036,3.5,'#f98c36')
      for(let row=-1;row<=1;row++)for(let x=-3;x<=3;x++){
        add(x*.35,.239,row*1.12+Math.abs(x)*.19-.27,.35,.04,.4,row?'#ffbc34':'#fff8ab')
      }
    }
    ref.current.instanceMatrix.needsUpdate=true
    ref.current.instanceColor.needsUpdate=true
    ref.current.computeBoundingSphere()
  },[])
  return <instancedMesh ref={ref} args={[null,null,BOOST_PADS.length*24]}>
    <boxGeometry/><meshBasicMaterial toneMapped={false}/>
  </instancedMesh>
}

function Coins({spent,coins}) {
  const coin=useCourseMap("coin")
  const ref = useRef(), m = useMemo(() => new THREE.Object3D(), [])
  useFrame(({clock}) => {
    if (!ref.current) return
    const t = clock.elapsedTime
    let count=0
    coins.forEach((c,i) => {
      if(spent.current.has(c.index)) return
      m.position.set(c.x, .95 + Math.sin(t * 2.2 + i) * .12, c.z)
      m.rotation.set(0, t * 1.8 + i, 0)
      m.updateMatrix()
      ref.current.setMatrixAt(count++, m.matrix)
    })
    ref.current.count=count
    ref.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[null, null, COINS.length]} frustumCulled={false}>
    <boxGeometry args={[.98,.98,.42]}/><meshBasicMaterial map={coin} toneMapped={false}/>
  </instancedMesh>
}

export default function RaceCircuit({spent,coins=COINS}) {
  const pavement=useCourseMap("pavers")
  const {road, edges, dashes} = useStrips()
  return <group name="GRAND_CIRCUIT">
    <mesh geometry={road} receiveShadow><meshStandardMaterial map={pavement} color="#717882" roughness={.93}/></mesh>
    <mesh geometry={edges}><meshStandardMaterial color="#f3f1ea" roughness={.8}/></mesh>
    <mesh geometry={dashes}><meshStandardMaterial color="#f3f1ea" roughness={.8}/></mesh>
    <Curbs/>
    <FinishLine/>
    <CourseGates gates={GATES} width={ROAD_WIDTH}/>
    <BoostPads/>
    {spent&&<Coins spent={spent} coins={coins}/>}
  </group>
}
