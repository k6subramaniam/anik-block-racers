import React from 'react'
import {getPreferences,setPreferences} from '../preferences.js'
import './driving.css'

const AI_KEY='anik-battle-rivals-v1'
export function readDriving(){
  let difficulty='normal'
  try{difficulty=localStorage.getItem(AI_KEY)||difficulty}catch{}
  return {assisted:getPreferences().assisted, difficulty:['easy','normal','hard'].includes(difficulty)?difficulty:'normal'}
}
export function DrivingSetup({value,onChange}){
  function change(next){
    onChange(next)
    setPreferences({assisted:next.assisted})
    try{localStorage.setItem(AI_KEY,next.difficulty)}catch{}
  }
  return <>
    <div className="br-race-setup br-driving">
      <label>RIVALS<select value={value.difficulty} data-testid="battle-rivals"
        onChange={e=>change({...value,difficulty:e.target.value})}>
        <option value="easy">EASY</option><option value="normal">NORMAL</option><option value="hard">HARD</option>
      </select></label>
      <label>HANDLING<select value={value.assisted?'assisted':'standard'} data-testid="battle-handling"
        onChange={e=>change({...value,assisted:e.target.value==='assisted'})}>
        <option value="assisted">ASSISTED</option><option value="standard">STANDARD</option>
      </select></label>
    </div>
    <small className="br-driving-tip">{value.assisted?'Barriers help you steer.':'Wall contact costs speed.'} Hold drift while turning, then release for a boost. Follow both gold arrows on the final straight for extra speed.</small>
  </>
}
export function guideMessage(hud){
  if(hud.respawn>0)return ''
  if(hud.wrongWay>.55)return '↶ TURN AROUND · RESET IN '+Math.ceil(3-hud.wrongWay)+'s'
  if(hud.recoveryNotice>0)return 'BACK AT CHECKPOINT'
  if(hud.fastNotice)return 'GOLD LINE BOOST!'
  if(hud.onLine)return 'HOLD THE GOLD LINE'
  if(hud.driftNotice>0)return 'DRIFT BOOST!'
  if(hud.driftCharge>=.5)return 'RELEASE DRIFT TO BOOST'
  if(hud.driftCharge>.12)return 'DRIFT · '+Math.round(200*hud.driftCharge)+'%'
  return ''
}
