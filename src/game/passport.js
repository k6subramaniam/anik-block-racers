// Exploration saves only permanent achievements, never in-flight physics.
import {ZONES,RELICS} from './openWorld.js'
import {VILLAGERS} from './villagerAI.js'
import {MISSIONS,TREASURES,medalFor} from './expeditions.js'

export const PASSPORT_KEY='anik-explore-v1'
const collections=[
  ['visited',ZONES,'district',0],
  ['collected',RELICS,'relic',5],
  ['metVillagers',VILLAGERS,'villager',2],
  ['secrets',TREASURES,'secret',10],
]

function validate(data){
  const saved={medals:{},coins:0}
  for(const [field,items,,value] of collections){
    const ids=Array.isArray(data?.[field])?data[field]:[]
    saved[field]=items.filter(p=>ids.includes(p.id)).map(p=>p.id)
    saved.coins+=saved[field].length*value
  }
  for(const route of MISSIONS){
    const seconds=data?.medals?.[route.id]?.seconds
    if(!Number.isFinite(seconds)||seconds<=0)continue
    saved.medals[route.id]={seconds,medal:medalFor(route,seconds)}
    saved.coins+=20
  }
  return saved
}

export function loadPassport(storage){
  try{return validate(JSON.parse((storage??globalThis.localStorage)?.getItem(PASSPORT_KEY)||'null'))}
  catch{return validate(null)}
}
export function resetPassport(storage){
  try{(storage??globalThis.localStorage).removeItem(PASSPORT_KEY);return true}
  catch{return false}
}

// Called from the simulation only on a change to durable progress, and on
// conversations. Include progress saved in other tabs before writing.
export function savePassport(before,after,onAward,storage){
  const previous=loadPassport(storage)
  const merged=validate(after)
  for(const [field] of collections){
    merged[field]=[...new Set([...merged[field],...previous[field]])]
  }
  for(const [id,result] of Object.entries(previous.medals)){
    if(!merged.medals[id]||merged.medals[id].seconds>result.seconds)merged.medals[id]=result
  }
  const next=validate(merged)
  let saved=false
  try{(storage??globalThis.localStorage).setItem(PASSPORT_KEY,JSON.stringify(next));saved=true}catch{}
  for(const [field,,kind] of collections){
    for(const id of next[field]){
      if(!previous[field].includes(id)&&!before[field]?.includes(id))onAward?.({mode:'explore',kind,id})
    }
  }
  for(const [id,{medal}] of Object.entries(next.medals)){
    if(previous.medals[id]?.medal!==medal && before.medals?.[id]?.medal!==medal)
      onAward?.({mode:'explore',kind:'mission',id,medal})
  }
  return {...after,...next,passportUnavailable:!saved}
}
