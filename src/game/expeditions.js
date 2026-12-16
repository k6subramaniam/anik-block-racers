// Routes are defined in the same x / z metres as the world. A route begins
// on first acceleration and never times out. The tighter targets are optional.
export const MISSIONS=Object.freeze([
  ['village','Market delivery','Carry Pip’s bread from Blockhaven to Portal Grove.',10,16,
    [[-63,-28],[-54,-42],[-22,-49],[-5,-67],[0,-94]]],
  ['crystal','Crystal slalom','Weave between the ice spires for Noor.',8,14,
    [[-125,-59],[-110,-65],[-95,-59],[-78,-52],[-65,-39]]],
  ['grove','Portal run','Drive straight north through the glowing portal.',4,7,
    [[0,-61],[0,-76],[0,-92],[0,-102]]],
  ['city','Neon express','Deliver Coda’s power cell to the northern tower.',8,13,
    [[58,-26],[73,-52],[97,-55],[110,-63],[110,-83]]],
  ['canyon','Temple trail','Trace the road from the valley to the temple.',7,12,
    [[-43,30],[-60,33],[-80,47],[-91,70],[-112,79]]],
  ['ember','Dragon watch','Carry a warning from the bridge to the dragon.',8,13,
    [[48,21],[67,34],[85,55],[96,76],[90,96]]],
  ['evergreen','Forest freight','Take the forest highway up to the giant oak.',14,20,
    [[-159,-73],[-195,-115],[-240,-156],[-280,-193],[-310,-220],[-322,-250]]],
  ['aurora','Polar crossing','Ride the northern ring to the ice fields.',18,25,
    [[0,-220],[70,-220],[150,-220],[225,-220],[290,-220],[310,-240]]],
  ['sunset','Sunset rush','Follow the sandy road to the outpost.',12,18,
    [[-159,92],[-195,130],[-236,166],[-266,192],[-310,230]]],
  ['redrock','Mesa sprint','Follow the red rock road and finish at the lookout.',15,22,
    [[159,92],[195,130],[241,170],[277,201],[310,230],[339,216]]],
].map(([id,name,description,gold,silver,points])=>{
  const [start,...gates]=points.map(([x,z])=>({x,z}))
  return {id,name,description,gold,silver,gates,
    start:{...start,yaw:Math.atan2(start.x-gates[0].x,start.z-gates[0].z)}}
}))
export const TREASURES=Object.freeze([
  {id:'harvest',name:'Mill keeper',hint:'Check just east of the Blockhaven windmill.',x:-108,z:-23},
  {id:'frost',name:'Winter star',hint:'Search south of the Aurora lookout tower.',x:336,z:-260},
  {id:'ruins',name:'Buried sun',hint:'Look beside the cabin south of Sunset Outpost.',x:-324,z:284},
])
export const findMission=id=>MISSIONS.find(m=>m.id===id)
export const medalFor=(route,seconds)=>seconds<=route.gold?'gold':seconds<=route.silver?'silver':'bronze'

export function beginMission(state,id) {
  const route=findMission(id)
  if(!route)return state
  return {...state,...route.start,portalCooldown:0,speed:0,boostTimer:0,mission:{id,gate:0,start:null},missionResult:null}
}

export function advanceExpedition(next,input){
  const secrets=next.secrets||[]
  const chest=TREASURES.find(p=>!secrets.includes(p.id)&&Math.hypot(next.x-p.x,next.z-p.z)<3.2)
  if(chest) next={...next,secrets:[...secrets,chest.id],coins:(next.coins||0)+10,event:'treasure'}
  const m=next.mission
  if(!m)return next
  const route=findMission(m.id)
  const aim=route.gates[m.gate]
  if(m.start==null){
    if(!(input.forward||input.backward))return next
    return {...next,mission:{...m,start:next.elapsed}}
  }
  if(Math.hypot(next.x-aim.x,next.z-aim.z)>4.5)return next
  if(m.gate<route.gates.length-1) return {...next,mission:{...m,gate:m.gate+1},event:'mission-gate'}
  const seconds=Math.max(.01,Math.ceil((next.elapsed-m.start)*100)/100)
  const medal=medalFor(route,seconds),best=next.medals?.[m.id],improved=!best||seconds<best.seconds
  const medals=improved?{...next.medals,[m.id]:{medal,seconds}}:next.medals
  return {...next,mission:null,medals,missionResult:{id:m.id,medal,seconds,improved,first:!best,until:next.elapsed+6},
    coins:(next.coins||0)+(best?0:20),event:'mission-complete'}
}
