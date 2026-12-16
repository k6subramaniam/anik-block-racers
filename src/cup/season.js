export const SERIES={
  sprint:{title:'Rookie Cup',tracks:['blast','canyon','skybridge'],laps:1},
  tour:{title:'World Tour',tracks:['blast','canyon','frost','skybridge','summit'],laps:2}
}
export const DRIVERS={player:'You',bolt:'Bolt',nova:'Nova',pixel:'Pixel'}
const KEY='anik-championship-1'
const validOrder=order=>Array.isArray(order)&&order.length===4&&new Set(order).size===4&&
  order.every(id=>Object.hasOwn(DRIVERS,id))
export function newSeason(series){
  if(!Object.hasOwn(SERIES,series))throw new Error('Unknown cup')
  return {series,id:globalThis.crypto?.randomUUID?.()||String(Date.now()),rounds:[]}
}
export function seasonTable(season){
  const racers=Object.keys(DRIVERS).map(id=>{
    const places=season.rounds.map(order=>order.indexOf(id))
    return {id,points:places.reduce((sum,n)=>sum+[10,6,4,2][n],0),wins:places.filter(n=>n===0).length,last:places.at(-1)??0}
  })
  return racers.sort((a,b)=>b.points-a.points||b.wins-a.wins||a.last-b.last)
}
export function recordRound(season,track,order){
  if(!validOrder(order)||!track||SERIES[season.series].tracks[season.rounds.length]!==track)return season
  return {...season,rounds:[...season.rounds,[...order]]}
}
export function readSeason(storage){
  try{
    const data=JSON.parse((storage??localStorage).getItem(KEY))
    if(typeof data?.id!=='string'||!data.id||data.id.length>80||!Object.hasOwn(SERIES,data.series)
      ||!Array.isArray(data.rounds)||data.rounds.length>SERIES[data.series].tracks.length
      ||!data.rounds.every(validOrder))return null
    return data
  }catch{return null}
}
export function saveSeason(season,storage){
  try{(storage??localStorage).setItem(KEY,JSON.stringify(season));return true}catch{return false}
}
