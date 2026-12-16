/** Records live on this device. Legacy laps remain available on a separate board. */
export const BOARD_KEY='anik-race-times-v4'
const normalize=r=>r&&typeof r==='object'&&typeof r.track==='string'&&r.track.length<=40&&Number.isInteger(r.laps)&&r.laps>=1&&r.laps<=10&&
 Number.isInteger(r.ticks)&&r.ticks>0&&r.ticks<=60*3600&&typeof r.id==='string'&&r.id.length<120&&
 typeof r.weather==='string'&&r.weather.length<=20&&Number.isFinite(r.stunts)&&r.stunts>=0&&r.stunts<=1000000&&
 (r.design==null||typeof r.design==='string'&&r.design.length<700)&&
 (r.courseName==null||typeof r.courseName==='string'&&r.courseName.length<64)&&
 (r.difficulty==null||['easy','normal','hard'].includes(r.difficulty))&&
 (r.assisted==null||typeof r.assisted==='boolean')
function deviceStore(){try{return globalThis.localStorage}catch{return null}}
export function readTimes(storage=deviceStore()){
 try{const r=JSON.parse(storage?.getItem(BOARD_KEY)||'[]');return Array.isArray(r)?r.filter(normalize).slice(0,100):[]}catch{return []}
}
export function boardKey(r){
 return JSON.stringify([r.track,r.laps,r.weather,r.design||null,r.difficulty||null,r.assisted??null])
}
export function recordTime(run,storage=deviceStore()){
 if(!normalize(run)||!storage)return false
 const old=readTimes(storage);if(old.some(x=>x.id===run.id))return true
 // Prefer dropping an older non-best over deleting a hard-earned record.
 const kept=[run,...old]
 if(kept.length>100){
  const best=new Map()
  for(const r of kept){const key=boardKey(r);if(!best.has(key)||best.get(key).ticks>r.ticks)best.set(key,r)}
  const remove=kept.findLastIndex(r=>best.get(boardKey(r))!==r)
  kept.splice(remove<0?100:remove,1)
 }
 try{storage.setItem(BOARD_KEY,JSON.stringify(kept));return true}catch{return false}
}
export function topTimes(track,laps,weather,storage,settings={}){
 const key=boardKey({...settings,track,laps,weather})
 return readTimes(storage).filter(x=>boardKey(x)===key).sort((a,b)=>a.ticks-b.ticks).slice(0,10)
}
export function recordBattleResult(state,id,storage=deviceStore()){
 const p=state.actors[0]
 if(state.remoteActive||!p.finished)return {saved:false,personalBest:false,message:''}
 const row={id,track:state.trackId,laps:state.laps,weather:state.weatherMode,ticks:p.finishTick,
  stunts:p.stuntScore||0,design:state.design,courseName:state.courseName,
  difficulty:state.difficulty,assisted:state.assisted}
 const best=topTimes(row.track,row.laps,row.weather,storage,row)[0]
 const saved=recordTime(row,storage)
 const gap=best?row.ticks-best.ticks:0
 const seconds=(Math.abs(gap)/60).toFixed(2)
 const message=!saved?'Could not save this time on your device.':!best?'FIRST TIME FOR THIS SETUP':
  gap===0?'PERSONAL BEST MATCHED':gap<0?`NEW PERSONAL BEST · ${seconds}s FASTER`:`+${seconds}s TO PERSONAL BEST`
 return {saved,personalBest:saved&&(!best||gap<0),message}
}
