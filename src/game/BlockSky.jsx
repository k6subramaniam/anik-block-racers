import React,{useLayoutEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import * as THREE from 'three'
import {getPreferences} from '../preferences.js'
import {skyBlocks,SKY_TINTS} from './skyBlocks.js'

// Draw at the far clip plane. Depth testing skips pixels already covered by
// the kart, terrain and track. Translation never affects the distant horizon.
const skyVertex=`
  varying vec3 vLook;
  void main(){
    vLook=position;
    vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
    gl_Position=clip.xyww;
  }`
const skyFragment=`
  varying vec3 vLook;
  uniform vec3 horizon,zenith,disc;
  uniform float daylight,cover;
  void main(){
    vec3 dir=normalize(vLook);
    float h=clamp(dir.y,0.,1.);
    float t=1.-pow(1.-h,4.5);
    vec3 color=mix(horizon,zenith,t);
    vec3 axis=normalize(cross(vec3(0.,1.,0.),disc));
    vec2 uv=vec2(dot(axis,dir),dot(cross(disc,axis),dir));
    float r=max(abs(uv.x),abs(uv.y));
    if(daylight<.8 && h>.08){
      vec3 cell=floor(dir*132.);
      float star=fract(sin(dot(cell,vec3(13.4,109.7,45.73)))*4242.13);
      color+=vec3(.48,.62,.77)*step(.998,star)*(.8-daylight);
    }
    if(dot(disc,dir)>0.9){
      vec3 glow=mix(vec3(.44,.64,1.),vec3(1.,.83,.39),daylight);
      color+=glow*(1.-cover)*(.23*(1.-smoothstep(.05,.24,r))+.22*step(r,.076));
      if(r<.05){
        vec2 p=floor((uv+.05)*120.);
        float crater=step(.72,fract(dot(floor(p/2.),vec2(.32,.57))));
        vec3 surface=mix(vec3(.78,.93,1.)-crater*.22,vec3(1.,.99,.78),daylight);
        color=mix(color,surface,1.-cover*.84);
      }
    }
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
  }`
const blocks=skyBlocks()
const cloudVertex=`
  varying float lightness;
  uniform vec2 drift;
  void main(){
    vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
    p.xz+=drift;
    lightness=.84+.12*normal.y+.07*normal.x+.04*normal.z;
    vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*p,1.);
    gl_Position=clip.xyww;
    gl_Position.z-=clip.w*.00001;
  }`
const cloudFragment=`
  varying float lightness;
  uniform vec3 cloud;
  void main(){
    gl_FragColor=vec4(cloud*lightness,1.);
    #include <colorspace_fragment>
  }`
export function BlockSky({theme='valley',clockRef}){
  const clouds=useRef(null)
  const vars=useMemo(()=>({
    zenith:{value:new THREE.Color()},horizon:{value:new THREE.Color()},
    disc:{value:new THREE.Vector3()},cloud:{value:new THREE.Color()},
    cover:{value:0},daylight:{value:1},drift:{value:new THREE.Vector2()}
  }),[])
  const palette=useMemo(()=>{
    const [sky,edge]=SKY_TINTS[theme]||SKY_TINTS.valley
    return {sky:new THREE.Color(sky),edge:new THREE.Color(edge),
      midnight:new THREE.Color('#09113e'),twilight:new THREE.Color('#465789'),
      storm:new THREE.Color('#62799a'),haze:new THREE.Color('#a5c2d5'),cloud:new THREE.Color('#fafbff'),
      dusk:new THREE.Color('#ffa986'),shade:new THREE.Color('#38476b')}
  },[theme])
  useLayoutEffect(()=>{
    const matrix=new THREE.Matrix4()
    blocks.forEach(([x,y,z,w,h,d],i)=>{
      matrix.makeScale(w,h,d).setPosition(x,y,z)
      clouds.current.setMatrixAt(i,matrix)
    })
    clouds.current.instanceMatrix.needsUpdate=true
  },[])
  const drift=useRef(0)
  useFrame((_,dt)=>{
    const e=clockRef?.current||{}
    const day=theme==='summit'?0:e.daylight??1,overcast=e.cloudCover||0
    const angle=e.sunAngle??.57
    vars.daylight.value=day
    vars.cover.value=overcast
    const night=theme==='summit'?0:1-day
    vars.zenith.value.copy(palette.sky).lerp(palette.storm,overcast).lerp(palette.midnight,night)
    vars.horizon.value.copy(palette.edge).lerp(palette.haze,overcast)
      .lerp(palette.twilight,night).lerp(palette.dusk,3.2*day*(1-day))
    vars.cloud.value.copy(palette.cloud).lerp(palette.haze,overcast).lerp(palette.shade,1-day)
    const path=theme==='valley'?angle-.57:theme==='arena'?1.13:3.56
    vars.disc.value.set(-Math.cos(path),.085+Math.abs(Math.sin(angle))*.19,Math.sin(path)).normalize()
    if(!getPreferences().reducedMotion)drift.current+=Math.min(.08,dt)*(.022+.036*(e.wind||0))
    vars.drift.value.set(15*Math.sin(drift.current),8*Math.cos(drift.current))
  })
  return <group>
    <mesh renderOrder={990} frustumCulled={false}>
      <boxGeometry args={[2,2,2]}/>
      <shaderMaterial uniforms={vars} vertexShader={skyVertex} fragmentShader={skyFragment}
        side={THREE.BackSide} depthWrite={false} toneMapped={false}/>
    </mesh>
    <instancedMesh ref={clouds} renderOrder={991} args={[null,null,blocks.length]} frustumCulled={false}>
      <boxGeometry/>
      <shaderMaterial uniforms={vars} vertexShader={cloudVertex} fragmentShader={cloudFragment}
        depthWrite={false} toneMapped={false}/>
    </instancedMesh>
  </group>
}
export default BlockSky
