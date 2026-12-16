import { TRACK, ROAD_WIDTH, nearestRoad } from './track.js'
import { VOXEL_TREES, VOXEL_HILLS, VOXEL_FLOWERS } from './voxelStyle.js'
import { WATER_BODIES } from './water.js'

const green=['#427b38','#508a3a','#50894a','#659637']
const petals=['#ffbd32','#ff6564','#dfa3fa','#f8fff4']

/** Build once. Dimensions are visual only, the centre of each trunk remains
 * directly on its collider. Crossed branch arms keep the silhouettes readable. */
export function gardenParts(eco=false) {
  const wood=[],leaves=[],shadows=[],blooms=[],soil=[],sides=[],caps=[]
  const box=(group,x,y,z,w,h,d,color)=>group.push({x,y,z,w,h,d,color})
  VOXEL_TREES.forEach(({x,z,canopy:w,height:h},i)=>{
    const thick=i%6===0
    box(wood,x,h/2,z,1.12,h,1.12,thick?'#bd9663':'#996442')
    const leaf=green[i%green.length]
    box(leaves,x,h+.05,z,w*.68,2.1,w*.68,leaf)
    for(const side of [-1,1]){
      box(leaves,x+side*w*.43,h+.12,z,w*.2,1.8,w*.64,leaf)
      box(leaves,x,h+.2,z+side*w*.435,w*.65,1.8,w*.21,leaf)
    }
    box(leaves,x,h+1.75,z,w*.62,1.3,w*.62,thick?'#84b451':'#69aa48')
    if(!eco&&i%3===0)box(leaves,x,h+2.94,z,w*.31,1.08,w*.31,'#93bd56')
    box(shadows,x,.071,z,w*.79,.01,w*.79)
    if(!eco)box(shadows,x,.083,z,1.8,.01,1.8)
  })
  VOXEL_HILLS.forEach(({x,z,height:h},i)=>{
    const n=h>2.6 ? 2 : 1
    for(let j=0;j<n-1;j++)box(soil,x,.71+j*1.42,z,3.2,1.42,3.2,'#b17950')
    box(sides,x,n*1.42-.71,z,3.2,1.42,3.2,'#ffffff')
    box(caps,x,n*1.42+.015,z,3.2,.03,3.2,'#7abc48')
  })
  const bloom=(x,z,h,i)=>{
    const color=petals[i%4]
    box(blooms,x,h/2,z,.117,h,.117,'#538233')
    box(blooms,x,h+.04,z,.46,.21,.29,color)
    if(!eco){
      box(blooms,x,h+.06,z,.28,.2,.48,color)
      box(blooms,x,h+.18,z,.17,.13,.17,'#ffdc53')
      box(blooms,x-.09,h*.44,z,.34,.14,.14,'#88be46')
    }
  }
  for(const f of VOXEL_FLOWERS.slice(0,eco?85:170))bloom(f.x,f.z,f.size,f.color)
  // Short, pass-through verge grasses just beyond the circuit kerbs.
  TRACK.forEach((p,i)=>{
    if(eco&&i%2)return
    for(const side of [-1,1]){
      const next=TRACK[(i+1)%TRACK.length]
      const xDir=next.x-p.x,zDir=next.z-p.z
      const shift=side*(ROAD_WIDTH/2+1.64+(i%4)*.45)/Math.hypot(xDir,zDir)
      const x=p.x-zDir*shift,z=p.z+xDir*shift
      if(nearestRoad({x,z}).distance<ROAD_WIDTH/2+1.5)continue
      if(WATER_BODIES.some(b=>((x-b.x)/b.rx)**2+((z-b.z)/b.rz)**2<1.05))continue
      if(!eco&&i%3===0)bloom(x,z,.49+(i%5)*.09,i)
      for(let k=0;k<3;k++){
        const h=[.35,.52,.31][k]+(i%5)*.045
        box(blooms,x+.25*k,.055+h/2,z+.2*k,.19,h,.18,['#81b841','#a4ce50','#71b544'][k])
      }
    }
  })
  return {wood,leaves,shadows,blooms,soil,sides,caps}
}
