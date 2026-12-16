import React,{useSyncExternalStore,useEffect,useRef,useState} from 'react'
import {SlidersHorizontal,X} from 'lucide-react'
import {getPreferences,subscribePreferences,setPreferences} from './preferences.js'
import {RADIO_STATIONS,stationById} from './game/sound.js'
export const usePreferences=()=>useSyncExternalStore(subscribePreferences,getPreferences,getPreferences)

export function PlayerOptions({handling=true,radio=true}){
  const p=usePreferences()
  const [station,setStation]=useState(()=>{try{return stationById(localStorage.getItem('anik-radio')).id}catch{return 'turbo'}})
  const field=(name,label)=> <button key={name} type="button" data-testid={'pref-'+name} aria-pressed={p[name]} onClick={()=>setPreferences({[name]:!p[name]})}>
    <span>{label}</span><strong>{p[name]?'ON':'OFF'}</strong></button>
  return <div className="ar-options">
    <h3>Driving &amp; display</h3>
    <div>{handling&&field('assisted','Wall assist')}{field('autoGas','Auto gas')}{field('mirror','Left-hand pedals')}{field('raised','Raise controls')}{field('large','Larger controls')}{field('reducedMotion','Reduce motion')}{field('captions','Rival captions')}{field('haptics','Vibration')}</div>
    <p>Auto gas applies during races and arena play. Hold brake to override. Assisted handling helps you recover along walls.</p>
    <h3>Audio</h3>
    <div>{field('voice','Announcer')}{field('chatter','Rival voices')}{field('engine','Engine')}{field('sfx','Sound effects')}{field('music','Music')}
    {radio&&<label>Station<select aria-label="Radio station" value={station} onChange={e=>{
      setStation(e.target.value);try{localStorage.setItem('anik-radio',e.target.value)}catch{}
      window.dispatchEvent(new Event('anik-radio'))
    }}>{RADIO_STATIONS.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}</div>
  </div>
}
export function SettingsDialog({onClose}){
  const ref=useRef(null)
  useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[])
  return <dialog className="ar-dialog" ref={ref} onCancel={onClose} aria-labelledby="settings-title"><div className="ar-dialog-head"><h2 id="settings-title"><SlidersHorizontal size={22}/> DRIVER SETTINGS</h2><button aria-label="Close settings" onClick={onClose}><X/></button></div><PlayerOptions/><button className="ar-done" onClick={onClose}>DONE</button></dialog>
}
export function preferenceClasses(){
  const p=getPreferences()
  for(const name of ['mirror','raised','large','reducedMotion','captions']){
    document.documentElement.classList.toggle('ar-'+name,p[name])
  }
}
