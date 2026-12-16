import React,{useState} from 'react'
import {Navigation,Waves,X,Flag,Check,Trophy} from 'lucide-react'
import {ZONES,RELICS,mapPosition} from './openWorld.js'
import {WATER_DESTINATIONS,WATER_BODIES} from './water.js'
import {FRONTIER_ROADS,WORLD_SIZE} from './frontier.js'
import {VILLAGERS} from './villagerAI.js'
import {MISSIONS,TREASURES,findMission} from './expeditions.js'
import {loadPassport,resetPassport} from './passport.js'
import './expeditions.css'

export function MissionButton({hud,onClick}){
  const route=findMission(hud.mission?.id)
  const result=hud.missionResult
  const finished=result&&result.until>hud.elapsed
  return <button className="mission-status" type="button" onClick={onClick} data-testid="mission-status">
    {finished?<><Trophy size={13}/>{result.medal.toUpperCase()} · {result.seconds.toFixed(2)}s{result.first?' +20':result.improved?' PB':''}</>:
     route?<><Flag size={12}/>{hud.mission.start===null?'HOLD GAS':hud.elapsed-hud.mission.start<=route.gold?'GOLD '+route.gold+'s':hud.elapsed-hud.mission.start<=route.silver?'SILVER '+route.silver+'s':'FINISH'}</>:
     <><Flag size={12}/>MISSIONS {Object.keys(hud.medals||{}).length}/{MISSIONS.length}</>}
  </button>
}

function Journal({data,onReset}){
  const [clearing,setClearing]=useState(false)
  const [failed,setFailed]=useState(false)
  const clear=()=>{
    if(resetPassport())onReset()
    else setFailed(true)
  }
  return <>
    <p className="map-guide">Slow down near a villager and press T or tap Talk. Each first greeting earns two coins.</p>
    <h3>Friends · {data.metVillagers.length}/{VILLAGERS.length}</h3>
    <div className="friend-grid">{VILLAGERS.map(friend=><span key={friend.id} className={data.metVillagers.includes(friend.id)?'met':''}>
      {data.metVillagers.includes(friend.id)&&<Check size={12}/>}{friend.name}
    </span>)}</div>
    <h3>Hidden chests · {data.secrets.length}/{TREASURES.length}</h3>
    {TREASURES.map(t=><div className="journey-hint" key={t.id}>
      <b>{t.name}</b>{data.secrets.includes(t.id)?<strong>Found · +10</strong>:<small>{t.hint}</small>}
    </div>)}
    {clearing?<div className="journey-reset">
      <p>Clear discoveries, friends, medals and exploration coins on this device? Career rewards stay earned.</p>
      <button onClick={()=>setClearing(false)}>Keep progress</button>
      <button onClick={clear}>Clear journey</button>
      {failed&&<p role="alert">Storage unavailable. Could not clear progress.</p>}
    </div>:<button className="reset-link" onClick={()=>setClearing(true)}>Reset exploration progress</button>}
  </>
}

function MissionList({data,onTravel,setPreview}){
  return <>
    <p className="map-guide">Pick a route. Hold gas to start the clock and cross the gates in order. Finish at any pace for bronze and 20 coins on your first run.</p>
    {MISSIONS.map((m,i)=>{
      const best=data.medals[m.id]
      return <button key={m.id} className="map-place journey-route" data-testid={'mission-'+m.id}
        onFocus={()=>setPreview(m)} onMouseEnter={()=>setPreview(m)} onClick={()=>onTravel(m.id,m.id)}>
        <span className="map-place-icon">{i+1}</span>
        <span><b>{m.name}</b><small>{m.description}</small><em>Gold {m.gold}s · Silver {m.silver}s · {m.gates.length} gates</em></span>
        <span className="map-place-status">{best?<span className={'journey-medal '+best.medal}>{best.medal}<br/>{best.seconds.toFixed(2)}s</span>:'START'}<Flag size={13}/></span>
      </button>
    })}
  </>
}

export default function JourneyMap({hud,onClose,onTravel,onReset,initialTab='travel'}){
  const [tab,setTab]=useState(initialTab)
  const [preview,setPreview]=useState(findMission(hud.mission?.id)||MISSIONS[0])
  const [passport]=useState(()=>hud.medals?hud:loadPassport())
  const me=mapPosition({x:hud.x??5,z:hud.z??-37})
  const route=tab==='missions'?[preview.start,...preview.gates].map(p=>mapPosition(p)):[]
  return <div className="map-backdrop" role="presentation" onClick={onClose}><section className="world-map-panel journey-panel" role="dialog" aria-modal="true" aria-label="Explore world map" onClick={e=>e.stopPropagation()}>
    <header className="map-panel-header"><div><small>{passport.passportUnavailable?'STORAGE UNAVAILABLE · SESSION ONLY':'VOXEL VALLEY · WORLD MAP'}</small><h2>EXPLORE THE REALM</h2></div><button aria-label="Close map" onClick={onClose}><X size={21}/></button></header>
    <nav className="journey-tabs" aria-label="Explore">
      {['travel','missions','journal'].map(t=><button key={t} data-testid={'map-'+t} aria-pressed={t===tab} onClick={()=>setTab(t)}>{t}{t==='missions'?' · '+Object.keys(passport.medals).length+'/'+MISSIONS.length:''}</button>)}
    </nav>
    <div className="map-layout"><div className="map-graphic">
    <svg viewBox="0 0 240 190" role="img" aria-label="Map of ten districts and three lakes">
      <rect width="240" height="190" fill="#1e3336" rx="8"/><path d="M120 0V190 M0 95H240" stroke="#466065" strokeWidth=".8" strokeDasharray="4 5"/>
      <rect x="80" y="63.33" width="80" height="63.34" fill="#395c43" stroke="#9fe276" strokeWidth="1.2" strokeDasharray="3 2"/>
      {FRONTIER_ROADS.map(r=>{const a=mapPosition({x:r.a[0],z:r.a[1]}),b=mapPosition({x:r.b[0],z:r.b[1]});return <line key={r.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#a5b98b" strokeWidth="1.7"/>})}
      <text x="120" y="98" textAnchor="middle" fill="#c3f2a8" fontSize="7" fontWeight="bold">VOXEL VALLEY</text>
      {WATER_BODIES.map(w=>{const p=mapPosition(w);return <ellipse key={w.id} cx={p.x} cy={p.y} rx={w.rx*240/WORLD_SIZE.width} ry={w.rz*190/WORLD_SIZE.depth} fill="#49b9df" stroke="#c9f8ff" strokeWidth="1.2" opacity=".8"/>})}
      {ZONES.map(z=>{const p=mapPosition(z);return <g key={z.id}><circle cx={p.x} cy={p.y} r={z.biome?15:6} fill={z.color} opacity=".23" stroke={z.color} strokeWidth="1.1"/><circle cx={p.x} cy={p.y} r="3" fill={z.color}/><text x={p.x} y={p.y-(z.biome?18:8)} textAnchor="middle" fill="white" fontSize={z.biome?6.5:3.6} fontWeight="700">{z.name}</text></g>})}

      {route.length>0&&<g><polyline points={route.map(p=>[p.x,p.y].join(',')).join(' ')} stroke="#d6ff53" strokeWidth="1.8" fill="none"/>
        {route.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r="2" stroke="#123" strokeWidth=".4" fill={i===route.length-1?'#ffca58':'#d6ff53'}/>)}
      </g>}
      <circle cx={me.x} cy={me.y} r="4" fill="#c4fa65" stroke="#102115" strokeWidth="1.3"/><text x={me.x} y={Math.min(185,me.y+13)} textAnchor="middle" fontSize="6" fill="#d4ff8b">YOU</text>
    </svg><p><Navigation size={14}/> {tab==='missions'?preview.name+' · '+preview.gates.length+' gates':'Diamonds on your radar mark unclaimed relics.'}</p></div>
    <div className="map-destinations" key={tab}>
      {hud.mission&&tab!=='journal'&&<p className="map-guide journey-warning">Travel or a new route ends your current mission.</p>}
      {tab==='missions'?<MissionList data={passport} onTravel={onTravel} setPreview={setPreview}/>:
       tab==='journal'?<Journal data={passport} onReset={onReset}/>:<>
      <p className="map-guide">Fast travel to a district, then drive to its relic. Progress saves automatically on this device.</p>
      {ZONES.map(zone=><button key={zone.id} className="map-place" data-testid={'travel-'+zone.id} onClick={()=>onTravel(zone.id)}><span className="map-place-icon" style={{color:zone.color,borderColor:zone.color}}>{zone.icon}</span><span><b>{zone.name}</b><small>{zone.label}</small></span><span className="map-place-status">{passport.collected.includes('relic-'+zone.id)?'RELIC ✓':passport.visited.includes(zone.id)?'VISITED':'DISCOVER'}<Navigation size={14}/></span></button>)}
      <p className="lake-map-heading"><Waves size={14}/> WATER EXPLORATION</p>
      {WATER_DESTINATIONS.map(zone=><button key={zone.id} className="map-place water-map-place" data-testid={'travel-'+zone.id} onClick={()=>onTravel(zone.id)}><span className="map-place-icon" style={{color:zone.color,borderColor:zone.color}}>{zone.icon}</span><span><b>{zone.name}</b><small>Plunge, splash, sink and auto-rescue</small></span><span className="map-place-status">GO <Navigation size={14}/></span></button>)}
    </>}</div></div><footer className="map-footer"><span>{passport.visited.length} / {ZONES.length} AREAS DISCOVERED · {passport.collected.length} / {RELICS.length} RELICS FOUND</span><button onClick={onClose}>CLOSE MAP</button></footer>
  </section></div>
}
