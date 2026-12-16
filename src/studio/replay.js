/** Retain the last 15 seconds and a bounded clip around the best local play.
 * Frames are shared while their windows overlap. No full-race history grows. */
export const REPLAY_SAMPLE_TICKS=5
export const MAX_REPLAY_FRAMES=180
const LEAD=132,TAIL=108
const MOMENTS={
 'stunt-land':['BIG AIR',500], 'stunt-smash':['BLOCK SMASH',230],
 'gold-line':['GOLD LINE',600], overtake:['OVERTAKE',690], 'drift-boost':['DRIFT BOOST',360], crash:['KART COLLISION',120],
 knockout:['KNOCKOUT',300], damage:['IMPACT',80],
}
export function createRaceReplay(){return {frames:[],best:null,lastTick:-REPLAY_SAMPLE_TICKS}}
export function recordRaceReplay(replay,state,viewerIndex=0){
 const id=state.actors[viewerIndex]?.id
 const previousFrame=replay.frames.at(-1)
 replay.viewer=id
 if(state.tick-replay.lastTick>=REPLAY_SAMPLE_TICKS||state.done&&state.tick!==replay.lastTick){
  const frame={tick:state.tick,actors:state.actors.map(a=>({id:a.id,x:a.x,z:a.z,y:a.y||0,yaw:a.yaw,hp:a.hp,color:a.color,air:a.air?.lift||0,passed:a.passed,s:a.s}))}
  replay.frames.push(frame)
  replay.lastTick=state.tick
  if(replay.frames.length>MAX_REPLAY_FRAMES)replay.frames.shift()
  if(replay.best&&frame.tick<=replay.best.tick+TAIL)replay.best.frames.push(frame)
 }
 const consider=event=>{
   const data=MOMENTS[event.kind]
   if(!data||!(event.actor===id||event.source===id||event.other===id))return
   const scored=event.kind==='knockout'&&(event.source===id||event.other===id)
   const score=scored?1200:data[1]+(event.points||event.damage||0)
   if(score<=(replay.best?.score||0))return
   const label=event.points?data[0]+' +'+event.points:data[0]
   replay.best={label,score,tick:state.tick,frames:replay.frames.filter(f=>f.tick>=state.tick-LEAD)}
 }
 // Compare nearby karts on the same checkpoint sector, excluding rescues
 // and gaps across the start line. Reward genuine close passes.
 if(previousFrame&&previousFrame.tick!==replay.lastTick&&state.tick>120){
   const me=state.actors[viewerIndex],before=previousFrame.actors[viewerIndex]
   for(let i=0;i<state.actors.length;i++){
     const other=state.actors[i],prior=previousFrame.actors[i]
     if(!prior||i===viewerIndex||other.finished||me.finished||me.hp<=0||other.hp<=0)continue
     if(me.passed!==other.passed||before.passed!==prior.passed||me.s<=before.s||other.s<prior.s)continue
     if(before.s<=prior.s&&me.s>other.s&&Math.hypot(me.x-other.x,me.z-other.z,me.y-other.y)<8){
       consider({actor:id,kind:'overtake'})
     }
   }
 }
 for(const event of state.events||[])consider(event)
 // A guest's event may have taken place between two network snapshots.
 if(viewerIndex===1&&state.notice?.until>state.tick&&state.notice.until!==replay.lastNotice){
   replay.lastNotice=state.notice.until
   consider(state.notice)
 }
}
export function replayRange(replay,finish=false){
 if(replay.frames.length<2)return null
 if(!finish&&replay.best?.frames.length>1){
   const {frames,label}=replay.best
   return {start:frames[0].tick,end:frames.at(-1).tick,label,highlight:true}
 }
 const last=replay.frames.at(-1).tick
 return {start:Math.max(replay.frames[0].tick,last-240),end:last,label:'FINISH LINE',highlight:false}
}
export function sampleRaceReplay(replay,tick,highlight=true){
 const frames=highlight&&replay.best?.frames.length>1?replay.best.frames:replay.frames
 if(!frames.length)return null
 let lo=0,hi=frames.length-1
 while(lo<hi){const m=Math.ceil((lo+hi)/2);if(frames[m].tick<=tick)lo=m;else hi=m-1}
 const a=frames[lo],b=frames[Math.min(lo+1,frames.length-1)],t=a===b?0:Math.min(1,Math.max(0,(tick-a.tick)/(b.tick-a.tick)))
 function mix(x,y){
  // A checkpoint recovery jumps directly, never flies across the infield.
  if(Math.hypot(y.x-x.x,y.z-x.z)>12)return t<1?x:y
  return {...(t<1?x:y),x:x.x+(y.x-x.x)*t,y:x.y+(y.y-x.y)*t,z:x.z+(y.z-x.z)*t,
   air:x.air+(y.air-x.air)*t,yaw:x.yaw+Math.atan2(Math.sin(y.yaw-x.yaw),Math.cos(y.yaw-x.yaw))*t}
 }
 return {tick,actors:a.actors.map((n,i)=>mix(n,b.actors[i]||n))}
}
