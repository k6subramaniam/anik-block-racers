import {atDistance,crossedGate} from './tracks.js'
const cache=new WeakMap()
const WIDTH=3.2
/** Outer gold line after gate 7. The regular racing line remains unobstructed. */
export function fastLine(track){
  if(track.custom)return null
  if(!cache.has(track)){
    const lane=-track.width*.323
    const marks=Array.from({length:7},(_,i)=>atDistance(track,track.length*(.916+i*.0058),lane))
    cache.set(track,{lane,marks,entry:marks[0],exit:marks.at(-1),width:WIDTH})
  }
  return cache.get(track)
}

/** Enter and leave through both gold chevrons in order. No distance,
 * checkpoint or lap credit is awarded by this optional line. */
export function stepFastLine(a,old,track,tick){
  const line=fastLine(track)
  if(!line)return
  const eligible=a.passed%8===7&&!a.finished&&a.hp>0&&old.respawn<=0&&
    a.speed>=11&&a.stun<=0&&a.contactStun<=0&&a.wallHits===old.wallHits&&
    a.s>=line.entry.s-2&&a.s<=line.exit.s+2&&a.s>old.s&&a.fastLap!==a.lap
  if(!eligible){a.lineUntil=0;return}
  // crossedGate allows .6 metres of kart overlap on either edge.
  const crosses=gate=>crossedGate(gate,old,a,line.width-1.2)
  if(crosses(line.entry))a.lineUntil=tick+126
  if(!(a.lineUntil>=tick))return
  const lane=atDistance(track,a.s,line.lane)
  if(Math.hypot(a.x-lane.x,a.z-lane.z)>line.width/2+.3){a.lineUntil=0;return}
  if(crosses(line.exit)){
    a.fastLap=a.lap
    a.lineUntil=0
    a.fastNotice=tick+70
    a.turbo=Math.max(a.turbo,1.25)
    a.speed=Math.max(29,a.speed)
    a.turboCount=(a.turboCount||0)+1
    return true
  }
}
