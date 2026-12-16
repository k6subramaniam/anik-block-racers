import React,{useMemo,useState,useRef} from 'react'
import {newBlueprint,draftIssue,validateBlueprint,encodeBlueprint,decodeBlueprint,saveBlueprint,readBlueprints,makeShareUrl,editPoint,MIN_NODES,MAX_NODES} from './builder.js'
import {trackPath,TRACK_WIDTH_SCALE} from '../battle/tracks.js'
import './creator.css'
function SavedPreview({track,onLoad,index}){
  const line=useMemo(()=>trackPath(track.points).map(p=>`${p.x},${p.z}`).join(' '),[track])
  const height=Math.max(...track.points.map(p=>p[2]))
  return <button onClick={onLoad}>
    <svg viewBox="-155 -155 310 310" aria-hidden="true"><polygon points={line} fill="none"
      stroke="#bbffaf" strokeWidth={track.width*TRACK_WIDTH_SCALE} strokeLinejoin="round"/></svg>
    <span>{index+1}. {track.name}<small>{track.theme} · {height} m high</small></span>
  </button>
}
export default function TrackEditor({value,onUse,onClose}){
  const [draft,setDraft]=useState(()=>value||readBlueprints()[0]||newBlueprint())
  const [selected,setSelected]=useState(0),[drag,setDrag]=useState(false),[status,setStatus]=useState('')
  const [saved,setSaved]=useState(()=>readBlueprints())
  const [history,setHistory]=useState([])
  const gesture=useRef(null)
  const [code,setCode]=useState('')
  const valid=useMemo(()=>validateBlueprint(draft),[draft])
  const points=draft.points||[]
  const issue=useMemo(()=>draftIssue(draft),[draft])
  const poly=useMemo(()=>trackPath(points).map(p=>`${p.x},${p.z}`).join(' '),[points])
  const width=draft.width*TRACK_WIDTH_SCALE
  const remember=(from=draft)=>{
    setHistory(h=>[...h.slice(-24),from])
    setStatus('')
  }
  const load=track=>{remember();setDraft(track);setSelected(0)}
  const undo=()=>{
    if(!history.length)return
    setDraft(history.at(-1));setHistory(history.slice(0,-1));setSelected(0);setStatus('')
  }
  const endGesture=()=>{
    if(gesture.current&&gesture.current!==draft)remember(gesture.current)
    gesture.current=null;setDrag(false)
  }
  const moveKey=(e,i)=>{
    const shift={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
    if(!shift)return
    e.preventDefault();e.stopPropagation()
    const [x,z]=points[i],step=e.shiftKey?5:1
    remember();setSelected(i)
    setDraft(editPoint(draft,i,{0:x+step*shift[0],1:z+step*shift[1]}))
  }
  const update=(patch)=>setDraft(old=>({...old,...patch}))
  const setPoint=(x,y)=>{
    const edit=editPoint(draft,selected,{'0':x,'1':y})
    if(edit)setDraft(edit)
  }
  const pointFromEvent=e=>{
    const svg=e.currentTarget,point=svg.createSVGPoint();point.x=e.clientX;point.y=e.clientY
    const transformed=svg.getScreenCTM()?.inverse();if(!transformed)return null
    const v=point.matrixTransform(transformed);return {x:Math.round(v.x),z:Math.round(v.y)}
  }
  const save=()=>{if(saveBlueprint(draft)){setSaved(readBlueprints());setStatus('Saved on this device.');return true}setStatus('Track invalid or local storage unavailable.');return false}
  const launch=()=>{if(!valid){setStatus('Add 6–20 spaced nodes forming a full circuit.');return}save();onUse(valid)}
  const share=async()=>{
    if(!valid)return setStatus('Complete a valid track first.')
    const url=makeShareUrl(location.href,valid)
    try{if(navigator.share){await navigator.share({title:`ANIK: ${valid.name}`,url});setStatus('Shared track invitation.');return}}
    catch(e){if(e.name==='AbortError')return}
    try{await navigator.clipboard.writeText(url);setStatus('Track link copied. Send it to a friend!')}
    catch{setCode(url);setStatus('Copy the track link below.')}
  }
  const importCode=()=>{
    const text=code.trim()
    let candidate=decodeBlueprint(text)
    if(!candidate)try{candidate=decodeBlueprint(new URL(text,location.href).searchParams.get('trackcode'))}catch{}
    if(candidate){load(candidate);setStatus('Shared track loaded. Press Test Drive to race it.')}
    else setStatus('Invalid share code or track link.')
  }
  return <div className="studio-overlay"><section className="studio-panel studio-editor" role="dialog" aria-modal="true" aria-label="Voxel track builder">
    <div className="studio-top"><div><small>ANIK CREATOR STUDIO</small><h2>BUILD YOUR TRACK</h2></div><button onClick={onClose} aria-label="Close track builder">✕</button></div>
    <p>Drag a point or focus it and use the arrow keys. Raise points to build bridges and climbs.</p>
    <div className="creator-top">
      <select aria-label="Load a saved track" value="" onChange={e=>{if(e.target.value!=='')load(saved[Number(e.target.value)])}}>
        <option value="" disabled>Saved on this device ({saved.length}/12)</option>
        {saved.map((t,i)=><option key={i} value={i}>{i+1}. {t.name} · {t.theme} · {t.points.length} points</option>)}
      </select>
      <button onClick={undo} data-testid="studio-undo" disabled={!history.length}>↶ UNDO</button>
    </div>
    {saved.length>0&&<details className="creator-list">
      <summary>Preview saved tracks</summary>
      <div>{saved.map((track,i)=><SavedPreview key={i} track={track} index={i} onLoad={()=>load(track)}/>)}</div>
    </details>}
    {issue&&<div className="creator-error" role="status">{issue.message}</div>}
    <div className="studio-builder-layout"><svg viewBox="-150 -150 300 300" className="studio-editor-map" data-testid="studio-editor-map" role="group" aria-label="Editable top-down track map"
      onPointerMove={e=>{if(!drag)return;const p=pointFromEvent(e);if(p)setPoint(p.x,p.z)}} onPointerUp={endGesture} onPointerCancel={endGesture} onLostPointerCapture={endGesture}>
      <defs><pattern id="studio-grid" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M 25 0 L 0 0 0 25" fill="none" stroke="#85a3a4" strokeOpacity=".24" strokeWidth="1"/></pattern></defs>
      <rect x="-150" y="-150" width="300" height="300" fill="#182d35"/><rect x="-150" y="-150" width="300" height="300" fill="url(#studio-grid)"/>
      <polygon points={poly} fill="none" stroke="#0a2028" strokeWidth={width+4} strokeLinejoin="round"/>
      <polygon points={poly} fill="none" stroke="#98ecba" strokeWidth={width} strokeLinejoin="round"/>
      <polygon points={poly} fill="none" stroke="#eef9d4" strokeWidth=".7" strokeDasharray="3 5"/>
      {issue?.points.length===2&&<polyline points={issue.points.map(i=>points[i].slice(0,2).join(',')).join(' ')}
        stroke="#ff8058" strokeWidth="5" strokeLinecap="round"/>}
      {points.map((p,i)=><g key={i} transform={`translate(${p[0]} ${p[1]})`}>
        <circle r="9" fill="transparent" stroke={issue?.points.includes(i)?'#ff966e':'transparent'} strokeWidth="2" tabIndex={0} role="button" aria-label={`Move waypoint ${i+1}`} onKeyDown={e=>moveKey(e,i)} onFocus={()=>setSelected(i)} onPointerDown={e=>{e.stopPropagation();gesture.current=draft;setSelected(i);setDrag(true);e.currentTarget.setPointerCapture(e.pointerId)}}/>
        <circle r={i===selected?6:4} pointerEvents="none" stroke={i===selected?'#ffcd76':'#11252d'} strokeWidth="2" fill={i===0?'#f1fc90':p[2]>0?'#d6a5fb':'#7ce5f6'}/>
        {i===selected&&<text y="-10" fill="white" textAnchor="middle" fontSize="9">{i+1} · {p[2]}m</text>}
      </g>)}
    </svg>
    <div className="studio-editor-tools">
      <label>TRACK NAME<input data-testid="studio-track-name" maxLength={28} value={draft.name} onChange={e=>update({name:e.target.value})}/></label>
      <label>BIOME<select value={draft.theme} onChange={e=>{remember();update({theme:e.target.value})}}>{['forest','desert','snow','neon'].map(x=><option key={x} value={x}>{x.toUpperCase()}</option>)}</select></label>
      <label>ROAD WIDTH<input type="range" min={10} max={17} step={1} value={draft.width} onChange={e=>{remember();update({width:Number(e.target.value)})}}/><span>{width} m</span></label>
      <label>SELECTED HEIGHT<input data-testid="studio-height" type="range" min={0} max={36} step={2} value={points[selected]?.[2]||0} onChange={e=>{remember();const next=editPoint(draft,selected,{'2':Number(e.target.value)});if(next)setDraft(next)}}/><span>{points[selected]?.[2]||0} m</span></label>
      <div className="studio-buttons"><button disabled={points.length>=MAX_NODES} onClick={()=>{remember();const a=points[selected],b=points[(selected+1)%points.length],next=[...points];next.splice(selected+1,0,[Math.round((a[0]+b[0])/2),Math.round((a[1]+b[1])/2),Math.round((a[2]+b[2])/2)]);setDraft({...draft,points:next});setSelected(selected+1)}}>+ WAYPOINT</button><button disabled={points.length<=MIN_NODES} onClick={()=>{remember();setDraft({...draft,points:points.filter((_,i)=>i!==selected)});setSelected(0)}}>− WAYPOINT</button></div>
      <div className="studio-buttons"><button onClick={()=>load(newBlueprint())}>RESET</button><button onClick={save} disabled={!valid}>SAVE TRACK</button></div>
    </div></div>
    <div className="studio-buttons studio-main-actions"><button className="studio-primary" data-testid="studio-test-track" disabled={!valid} onClick={launch}>▶ TEST DRIVE TRACK</button><button onClick={share} disabled={!valid}>↗ SHARE TRACK</button></div>
    <details><summary>Import a friend's track code or link</summary><div className="studio-import"><textarea aria-label="Shared track code or link" value={code} rows={2} onChange={e=>setCode(e.target.value)} placeholder="Paste vc1_ code or link"/><button onClick={importCode}>IMPORT</button></div></details>
    {status&&<div className="studio-status" role="status">{status}</div>}
    <small>This device keeps your 12 latest designs. A test drive saves the current design.</small>
  </section></div>
}
