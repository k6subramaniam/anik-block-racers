import React, { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { classifyVoxelSurface, pixelTileData, PIXEL_SIZE, VOXEL_TERRAIN, groundPixels } from './voxelStyle.js'
import {gardenParts} from './blockGarden.js'

export function createPixelTexture(kind = 'stone', repeatX = 1, repeatY = 1) {
  const landscape = repeatX >= 12 && repeatY >= 12
  const n=landscape ? PIXEL_SIZE*4 : PIXEL_SIZE
  const texture = new THREE.DataTexture(landscape?groundPixels(kind):pixelTileData(kind), n, n, THREE.RGBAFormat)
  texture.name = `ANIK_${kind}_16px_original`
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestMipmapNearestFilter
  texture.generateMipmaps = true
  texture.colorSpace = THREE.SRGBColorSpace
  texture.repeat.set(repeatX*PIXEL_SIZE/n, repeatY*PIXEL_SIZE/n)
  texture.anisotropy = 1
  texture.needsUpdate = true
  return texture
}
export function voxelizeSceneMaterials(...scenes) {
  const textures = new Map(), materials = new Map(), facades = new Map()
  function textureFor(kind) {
    if (!textures.has(kind)) textures.set(kind, createPixelTexture(kind))
    return textures.get(kind)
  }
  for (const scene of scenes) scene.traverse(child => {
    if (!child.isMesh || !child.material) return
    // GLB cuboids use generic unwraps that stretch one tile over a whole
    // building. Project UVs along each face. Leave cached prefab data intact.
    const source = child.geometry
    const {position,normal}=source.attributes
    if (position && normal && !/^(PREFAB_kart_|TRACK_|TRIGGER_)/.test(child.name)) {
      if(!facades.has(source)){
        const copy=source.clone()
        const uv=new Float32Array(position.count*2)
        const size=/^OW_PATH/.test(child.name)?2.8:2
        for(let i=0;i<position.count;i++){
          const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
          uv[i*2]=(Math.abs(normal.getX(i))>.7?z:x)/size
          uv[i*2+1]=(Math.abs(normal.getY(i))>.7?z:y)/size
        }
        copy.setAttribute('uv',new THREE.BufferAttribute(uv,2))
        facades.set(source,copy)
      }
      child.geometry=facades.get(source)
    }
    const recolor = orig => {
      if (!orig || !orig.isMaterial || orig.isShaderMaterial) return orig
      const kind = classifyVoxelSurface(orig.name, child.name)
      const key = `${orig.uuid}:${kind}`
      if (!materials.has(key)) {
        const mat = orig.clone()
        mat.name = `ANIK_pixel_${kind}_${orig.name || 'original'}`
        mat.map = textureFor(kind)
        mat.flatShading = true
        if ('roughness' in mat) mat.roughness = Math.max(.62, mat.roughness || .7)
        if ('metalness' in mat && kind !== 'glass' && kind !== 'glow') mat.metalness = Math.min(.15, mat.metalness || 0)
        mat.needsUpdate = true
        materials.set(key, mat)
      }
      return materials.get(key)
    }
    child.material = Array.isArray(child.material) ? child.material.map(recolor) : recolor(child.material)
  })
  return { materials: materials.size, textures: textures.size,
    dispose: () => { for(const g of facades.values())g.dispose(); for (const m of materials.values()) m.dispose(); for (const t of textures.values()) t.dispose() } }
}
// Cut a pixel-stepped sightline through scenery between the chase camera
// and the kart. Depth testing and physical obstacles stay intact. We keep
// the normal Lambert shader and the same instanced draw on every device.
export function kartSightline(kart){
  return shader=>{
    shader.uniforms.uKart=kart
    shader.fragmentShader='uniform vec3 uKart;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      if(cameraPosition.y<16.0 && vViewPosition.z<18.0){
        vec3 car=-(viewMatrix*vec4(uKart,1.)).xyz;
        float t=vViewPosition.z/max(car.z,.01);
        if(t<1. && car.z>0.){
          vec2 offset=vViewPosition.xy-t*car.xy;
          float r=length(offset*vec2(.52,.41))/max(t,.52);
          vec2 pixel=floor(gl_FragCoord.xy/3.);
          float stipple=fract(dot(pixel,vec2(.375,.625)));
          if(r<.94+.38*stipple)discard;
        }
      }`)
  }
}

/** A single instanced draw per texture. All scale and color data is static. */
export function BlockBatch({items,texture,name,shade=false,sightline}) {
  const ref=useRef(null)
  React.useLayoutEffect(()=>{
    const mesh=ref.current
    if(!mesh)return
    const matrix=new THREE.Matrix4(),color=new THREE.Color()
    items.forEach(({x,y,z,w,h,d,color:tint},i)=>{
      mesh.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z))
      if(!shade)mesh.setColorAt(i,color.set(tint||'#fff'))
    })
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    mesh.computeBoundingSphere()
  },[items,shade])
  React.useLayoutEffect(()=>{
    if(sightline&&ref.current)ref.current.material.onBeforeCompile=sightline
  },[sightline,items.length])
  if(!items.length)return null
  return <instancedMesh ref={ref} name={name} args={[null,null,items.length]}>
    <boxGeometry/>
    {shade ? <meshBasicMaterial color="#16311c" transparent opacity={.27} depthWrite={false}/> :
      <meshLambertMaterial map={texture} flatShading/>}
  </instancedMesh>
}
export function VoxelLandscape({ budget,sightline }) {
  const eco=budget?.tier==='eco'
  const parts=useMemo(()=>gardenParts(eco),[eco])
  const textures = useMemo(() => ({
    caps:createPixelTexture('grass'), soil:createPixelTexture('dirt',2,1),
    sides:createPixelTexture('grassSide',2,1),leaves:createPixelTexture('leaves',2,1),
    wood:createPixelTexture('log',1,3),blooms:createPixelTexture('wool'),
  }), [])
  const ground = useMemo(() => VOXEL_TERRAIN.map(t => ({
    ...t, texture:createPixelTexture(t.type,Math.ceil(t.w/2.4),Math.ceil(t.h/2.4)),
  })), [])
  useEffect(() => () => { Object.values(textures).forEach(t=>t.dispose()); ground.forEach(g=>g.texture.dispose()) }, [textures,ground])
  return <group name="ANIK_ORIGINAL_PIXEL_WORLD_16PX">
    {ground.map(tile => <mesh key={tile.id} name={'VOXEL_TERRAIN_'+tile.id}
      position={[tile.x,tile.y,tile.z]} rotation={[-Math.PI/2,0,0]} receiveShadow={false}>
      <planeGeometry args={[tile.w,tile.h]}/>
      <meshLambertMaterial color={tile.color} map={tile.texture} polygonOffset polygonOffsetFactor={-1}/>
    </mesh>)}
    {Object.entries(parts).map(([key,items])=><BlockBatch key={key} items={items} name={'VOXEL_'+key} texture={textures[key]} sightline={key==='blooms'||key==='shadows'?null:sightline} shade={key==='shadows'}/>)}
  </group>
}
