// The entire career is embedded in the existing garage snapshot. This keeps
// coins, purchased items and one-time awards in the same localStorage write.
export const XP_PER_LEVEL = 100
export const levelFor = xp => 1 + Math.floor(xp / XP_PER_LEVEL)
export const KITS = {
  body: [
    {id:'kart',name:'Sprint kart',level:1},
    {id:'rally',name:'Rally buggy',level:2},
    {id:'formula',name:'Formula',level:5},
  ],
  finish: [
    {id:'stock',name:'Classic',level:1},
    {id:'stripe',name:'Twin stripe',level:2},
    {id:'chrome',name:'Chrome',level:6},
  ],
  wheels: [
    {id:'slick',name:'Road slicks',level:1},
    {id:'polar',name:'Ice rims',level:1,color:'#9eeaff'},
    {id:'gold',name:'Sunburst',level:4,color:'#ffb54d'},
  ],
  trail: [
    {id:'off',name:'Off',level:1},
    {id:'ion',name:'Ion glow',level:3,color:'#64e4ff'},
    {id:'plasma',name:'Plasma',level:8,color:'#ff76c6'},
  ],
  suit: [
    {id:'match',name:'Team colours',level:1},
    {id:'comet',name:'Comet',level:1,color:'#ff7b55'},
    {id:'nova',name:'Starlight',level:7,color:'#c493ff'},
    {id:'champ',name:'Cup gold',podium:true,color:'#ffdb54'},
  ],
}
export const TRACK_NAMES = {
  valley:'Voxel Valley', blast:'Block Kart', canyon:'Autumn Canyon',
  frost:'Alpine Lighthouse', skybridge:'Rainbow Skybridge', summit:'Neon Nitro',
}
export const STATS = ['gp','battle','friend','smash','cup','races','victories','podiums','laps','coins','smashes','combo','score','district','relic','secret','mission','villager','trophies','goals']
const int = value => Number.isSafeInteger(value) ? Math.min(99999999,Math.max(0,value)) : 0
const cleanStats = input => Object.fromEntries(STATS.map(k=>[k,int(input?.[k])]))
const period = v => ({date:typeof v?.date==='string'?v.date.slice(0,10):'',stats:cleanStats(v?.stats)})
const recent = (v,max) => Array.isArray(v) ? v.filter(s=>typeof s==='string'&&s.length<=200).slice(-max) : []
export function isUnlocked(profile,kit) {
  return kit.podium ? profile.stats.trophies>0 : levelFor(profile.xp)>=kit.level
}
export function sanitizeProfile(raw) {
  const career={
    xp:int(raw?.xp),stats:cleanStats(raw?.stats),
    day:period(raw?.day),week:period(raw?.week),
    seen:recent(raw?.seen,180),explored:recent(raw?.explored,300),
    medals:Object.fromEntries(Object.entries(raw?.medals||{}).filter(([k,m])=>
      (Object.hasOwn(TRACK_NAMES,k)||/^mission:.{1,156}$/.test(k))&&[1,2,3].includes(m)).slice(0,60)),
    bestCup:[1,2,3].includes(raw?.bestCup)?raw.bestCup:0,
    kit:{},
  }
  for(const [key,items] of Object.entries(KITS)) {
    career.kit[key]=items.find(x=>x.id===raw?.kit?.[key]&&isUnlocked(career,x))?.id||items[0].id
  }
  return career
}
export function selectKit(garage,slot,id){
  const profile=sanitizeProfile(garage.career)
  const item=Object.hasOwn(KITS,slot)&&KITS[slot].find(x=>x.id===id)
  if(!item||!isUnlocked(profile,item))return garage
  profile.kit[slot]=id
  return {...garage,career:profile}
}
