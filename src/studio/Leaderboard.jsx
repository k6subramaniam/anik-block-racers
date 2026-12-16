import React,{useEffect,useMemo,useState} from 'react'
import {rankingConfig,getVerifiedTimes} from './global.js'
import {readTimes,boardKey} from './leaderboards.js'
import {LEVEL_ART} from '../battle/levelArt.js'
import './creator.css'

function fmt(t){
 const n=Math.round(t*100/60)
 return `${Math.floor(n/6000)}:${String(Math.floor(n/100)%60).padStart(2,'0')}.${String(n%100).padStart(2,'0')}`
}
function label(row,index){
 const custom=row.track==='custom'
 const name=custom?(row.design?`${row.courseName} #${index}`:'Archived custom runs'):LEVEL_ART[row.track]?.name||row.track
 const className=row.difficulty?`${row.difficulty} · ${row.assisted?'assisted':'standard'}`:'legacy'
 return `${name} · ${row.laps} lap${row.laps===1?'':'s'} · ${row.weather} · ${className}`
}
export default function Leaderboard({track,laps,weather,driving,onClose}){
 const [selection,setSelection]=useState(0)
 const boards=useMemo(()=>{
  const chosen={track:track.id,design:track.design,courseName:track.name,laps,weather,...driving}
  const groups=new Map([[boardKey(chosen),{setup:chosen,runs:[]}]])
  for(const row of readTimes()){
   const key=boardKey(row)
   if(!groups.has(key))groups.set(key,{setup:row,runs:[]})
   groups.get(key).runs.push(row)
  }
  const designs=[...new Set([...groups.values()].map(g=>g.setup.design).filter(Boolean))]
  return [...groups.values()].map(g=>({...g,label:label(g.setup,designs.indexOf(g.setup.design)+1),
    runs:g.runs.sort((a,b)=>a.ticks-b.ticks).slice(0,10)}))
 },[track,laps,weather,driving])
 const {setup,runs}=boards[selection]||boards[0]
 const archived=setup.track==='custom'&&!setup.design
 const [remote,setRemote]=useState(null),[offline,setOffline]=useState(false)
 useEffect(()=>{
   if(!rankingConfig()||setup.track==='custom')return
   let cancelled=false
   getVerifiedTimes().then(r=>{if(!cancelled)setRemote(r)}).catch(()=>{if(!cancelled)setOffline(true)})
   return()=>{cancelled=true}
 },[setup])
 const globalRows=remote?.filter(r=>r.track===setup.track&&r.laps===setup.laps&&r.weather===setup.weather)
 return <div className="studio-overlay"><section className="studio-panel studio-leaderboard" role="dialog" aria-modal="true" aria-label="Local race results">
   <div className="studio-top"><div><small>PERSONAL BEST TIMES</small><h2>RACE LEADERBOARD</h2></div><button aria-label="Close standings" onClick={onClose}>✕</button></div>
   <p>Solo times are saved on this browser only. Select a race setup to compare your runs.</p>
   <select className="studio-board-select" aria-label="Race setup" value={selection} onChange={e=>setSelection(Number(e.target.value))}>
     {boards.map((g,i)=><option key={i} value={i}>{g.label}</option>)}
   </select>
   {archived&&<p>Older custom runs have no saved layout, so they appear here without a ranking.</p>}
   {runs.length?<div className="studio-times">{runs.map((r,i)=><div key={r.id}>
     <span>{archived?'–':i+1}</span><strong>{fmt(r.ticks)}</strong>
     <span>{archived?'':i?'+'+((r.ticks-runs[0].ticks)/60).toFixed(2)+'s':'Best'}</span>
     <b>{r.stunts} stunt pts</b></div>)}</div>:<p>No runs yet. Complete this setup to set your first time.</p>}
   {rankingConfig()&&setup.track!=='custom'&&<>
      <h3>VERIFIED TIMES</h3>
      {offline?<p>Verified times are temporarily unavailable.</p>:!globalRows?<p>Checking verified runs…</p>:globalRows.length?
       <div className="studio-times">{globalRows.map((r,i)=><div key={i}><strong>{fmt(r.ticks)}</strong><b>{r.stunt_points} stunt pts</b></div>)}</div>:
       <p>No matching track, lap count and weather in recent results.</p>}
   </>}
   <div className="studio-buttons"><button className="studio-primary" onClick={onClose}>BACK TO RACING</button></div>
 </section></div>
}
