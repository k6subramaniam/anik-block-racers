import {atDistance} from './tracks.js'

export const PACES=Object.freeze({easy:.84,normal:1,hard:1.12})
export const DRIFT_READY=.5
export const RECOVER_AFTER=3

/** Each rival uses the same pickups as the player. Bolt cuts inside, Nova
 * moves towards crystals, Pixel takes a safe line past fixed hazards. */
export function racingLine(actor,track,state,road) {
  const ahead=s=>(s-road.s+track.length)%track.length
  if(actor.hp<55 && track.repairs.some(p=>ahead(p.s)<26))return 0
  if(actor.id==='bolt'){
    const turn=atDistance(track,road.s+18)
    const bend=road.dx*turn.dz-road.dz*turn.dx
    if(Math.abs(bend)>.2)return Math.sign(bend)*Math.min(track.width*.22,2.8)
  }
  if(actor.id==='nova'){
    const boost=state.powerups.find(p=>p.cooldown<=0 && ahead(p.s)<(track.id==='summit'?26:24))
    if(boost)return boost.lane
  }
  if(actor.id==='pixel'){
    const danger=state.hazards.find(h=>h.persistent && h.cooldown<=0 && ahead(h.s)<19)
    if(danger)return (danger.x-road.x)*(-road.dz)+(danger.z-road.z)*road.dx>0?-2.8:2.8
  }
  return actor.lane
}

/** Charge by committing to a clean turn. Scraping a wall or being stunned
 * cancels the charge. The burst uses the regular turbo cap. */
export function applyDrift(a,input,steer,along,hitWall,dt){
  a.driftNotice=Math.max(0,(a.driftNotice||0)-dt)
  const valid=!hitWall&&a.speed>9&&along>.25&&a.stun<=0&&a.contactStun<=0&&!(a.air?.lift>0)
  if(valid&&input.drift){
    a.driftCharge=Math.min(1,Math.max(0,(a.driftCharge||0)+(Math.abs(steer)>.3?dt:-dt*.75)))
  }else{
    if(valid&&a.driftCharge>=DRIFT_READY){
      a.turbo=Math.max(a.turbo,.4+a.driftCharge*.55)
      a.driftBoosts=(a.driftBoosts||0)+1
      a.driftNotice=.85
    }
    a.driftCharge=0
  }
}

/** Automatic return follows a sustained reversal. Preserve damage, validated
 * gates and race time. Never sweep the return path through intervening items. */
export function restoreDirection(a,track,dt){
  if(a.respawn>0||a.finished)return a
  const road=atDistance(track,a.s)
  const forward=-Math.sin(a.yaw)*road.dx-Math.cos(a.yaw)*road.dz
  a.recoveryNotice=Math.max(0,(a.recoveryNotice||0)-dt)
  a.wrongWay=forward<-.25&&a.speed>1?(a.wrongWay||0)+dt:0
  if(a.wrongWay<RECOVER_AFTER)return a
  return {...a,...atDistance(track,a.safeS,a.lane),air:null,speed:0,slipX:0,slipZ:0,
    kickX:0,kickZ:0,wrongWay:0,turbo:0,driftCharge:0,recoveryNotice:1.25,
    recoveries:(a.recoveries||0)+1,shield:Math.max(a.shield,1)}
}
