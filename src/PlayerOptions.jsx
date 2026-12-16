import React,{useSyncExternalStore,useEffect,useRef,useState} from 'react'
import {SlidersHorizontal,X,Play,Square,Radio,Mic} from 'lucide-react'
import {getPreferences,subscribePreferences,setPreferences} from './preferences.js'
import {RADIO_STATIONS,readStation,saveStation} from './game/sound.js'
import {previewMix,stopPreview} from './game/previewMix.js'
import './audioControls.css'

export const usePreferences=()=>useSyncExternalStore(subscribePreferences,getPreferences,getPreferences)

function Station(){
  const [station,setStation]=useState(readStation)
  function choose(e){
    const id=e.target.value
    setStation(id)
    saveStation(id)
    window.dispatchEvent(new Event('anik-radio'))
  }
  return <label className="mix-radio"><Radio aria-hidden size={16}/>Station
    <select aria-label="Radio station" value={station} onChange={choose}>
      {RADIO_STATIONS.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
  </label>
}

function SoundCheck({silent}){
  const [playing,setPlaying]=useState(false)
  useEffect(()=>()=>stopPreview(),[])
  function toggle(){
    if(playing){stopPreview();setPlaying(false);return}
    setPlaying(true)
    previewMix(()=>setPlaying(false))
  }
  return <button type="button" className="sound-check" aria-pressed={playing} data-testid="sound-check"
    disabled={silent&&!playing} onClick={toggle}>
    {playing?<Square size={13} fill="currentColor" aria-hidden/>:<Play size={13} fill="currentColor" aria-hidden/>}
    {playing?'Stop check':silent?'All muted':'Sound check'}
  </button>
}

const channels=[['music','Music'],['sfx','Effects'],['engine','Engine'],['voice','Voices']]
// Keep the browser's native arrow, Space and Enter actions in settings.
// Racing modes bind those same keys to the kart on window.
function keepControlKeys(e){if(e.key!=='Escape')e.stopPropagation()}

export function PlayerOptions({handling=true,radio=true}){
  const p=usePreferences()
  const enabled=name=>name==='voice'?p.voice||p.chatter:p[name]
  const silent=channels.every(([name])=>!enabled(name)||p[name+'Level']===0)
  const field=(name,label)=> <button key={name} type="button" data-testid={'pref-'+name} aria-pressed={p[name]} onClick={()=>setPreferences({[name]:!p[name]})}>
    <span>{label}</span><strong>{p[name]?'ON':'OFF'}</strong></button>
  return <div className="driver-options" onKeyDown={keepControlKeys} onKeyUp={keepControlKeys}>
    <section className="ar-options drive-options">
      <h3>Driving &amp; display</h3>
      <div>{handling&&field('assisted','Wall assist')}{field('autoGas','Auto gas')}{field('mirror','Left-hand pedals')}{field('raised','Raise controls')}{field('large','Larger controls')}{field('reducedMotion','Reduce motion')}{field('captions','Rival captions')}{field('haptics','Vibration')}</div>
      <p>Hold brake to override auto gas. {handling&&'Wall assist helps you recover after a collision.'}</p>
    </section>
    <section className="ar-options mix-options" aria-label="Audio mix">
      <header><h3>Audio mix</h3><SoundCheck silent={silent}/></header>
      {radio&&<Station/>}
      {channels.map(([name,label])=>{
        const key=name+'Level', level=p[key]
        return <div key={key} className="mix-row">
          {name==='voice'?<span className="mix-voices"><Mic size={14} aria-hidden/>Voices</span>:field(name,label)}
          <input type="range" min="0" max="100" step="1" aria-label={label+' volume'} aria-valuetext={level+'%'}
            disabled={!enabled(name)} value={level} data-testid={'pref-'+key} style={{'--level':level+'%'}}
            onChange={e=>setPreferences({[key]:e.target.valueAsNumber})}/>
          <span className="mix-percent" aria-hidden>{level}%</span>
        </div>
      })}
      <div>{field('voice','Announcer')}{field('chatter','Rival voices')}</div>
    </section>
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
