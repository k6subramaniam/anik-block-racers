import React,{useEffect,useRef,useState} from 'react'
import {Blocks,CarFront,Eraser,Grid2X2,RotateCw,Undo2} from 'lucide-react'
import {MATERIALS,LIMIT,WIDTH,readPlot,savePlot,editPlot,moveCursor} from './plot.js'
import './workshop.css'

export function BuildButton({onClick}){
  return <button className="mission-status sky-open" data-testid="open-build" aria-label="Build in Sky Workshop" onClick={onClick}><Blocks size={14}/> BUILD</button>
}

export function useWorkshop(){
  const [cells,setCells]=useState(readPlot)
  const [cursor,select]=useState(Math.floor(WIDTH*WIDTH/2))
  const [tool,pick]=useState(0)
  const [top,setTop]=useState(false),[turn,rotate]=useState(0)
  const [saved,confirm]=useState(null)
  const [hint,setHint]=useState('')
  const history=useRef([])
  function update(next,index){
    const placed=next[index].length>cells[index].length
    const material=MATERIALS[Number((placed?next:cells)[index].at(-1))]
    setCells(next)
    select(index)
    confirm(savePlot(next))
    setHint('')
    window.dispatchEvent(new CustomEvent('anik:block',{detail:{kind:placed?'place':'break',material:material.id}}))
  }
  function tap(index,action=tool){
    select(index)
    const next=editPlot(cells,index,action)
    if(next===cells){setHint(action===-1?'This tile is empty.':`Height limit reached · ${LIMIT} blocks`);return}
    history.current.push({cells,index})
    if(history.current.length>60)history.current.shift()
    update(next,index)
  }
  function undo(){
    const last=history.current.pop()
    if(last)update(last.cells,last.index)
  }
  return {cells,cursor,tool,top,turn,saved,hint,select,tap,undo,canUndo:history.current.length>0,
    choose:n=>{pick(n);setHint('')},
    spin:()=>rotate(n=>(n+1)%4),overview:()=>setTop(prev=>!prev)}
}

export function WorkshopControls({plot,onExit}){
  const {cells,cursor,tool,top,turn,saved,hint,select,tap,undo,canUndo,choose,spin,overview}=plot
  const total=cells.reduce((n,c)=>n+c.length,0)
  const panel=useRef(null)
  useEffect(()=>{panel.current.focus()},[])
  function press(e){
    if(e.altKey||e.metaKey||e.ctrlKey)return
    if(e.code==='Escape')onExit()
    else if(e.code.startsWith('Arrow')){select(moveCursor(cursor,e.code,turn));panel.current.focus()}
    else if(e.code==='Enter'||e.code==='Space'){
      if(e.target?.tagName==='BUTTON')return
      if(!e.repeat)tap(cursor)
    }else if(e.code==='Backspace'||e.code==='Delete')tap(cursor,-1)
    else if(/^[1-6]$/.test(e.key)){choose(Number(e.key)-1);panel.current.focus()}
    else if(e.code==='KeyZ')undo()
    else if(e.code==='KeyC')spin()
    else return
    e.preventDefault()
  }
  useEffect(()=>{
    window.addEventListener('keydown',press)
    return()=>window.removeEventListener('keydown',press)
  })
  return <section ref={panel} tabIndex={-1} className="sky-controls" aria-label="Sky Workshop" data-testid="workshop" data-count={total}>
    <div className="sky-info"><strong>SKY WORKSHOP</strong><span aria-live="polite">{total} {total===1?'block':'blocks'} · {saved===false?'Save unavailable':saved?'Saved':'Free build'}</span></div>
    <button className="sky-drive" data-testid="build-drive" onClick={onExit}><CarFront size={20}/> DRIVE</button>
    <div className="sky-tools">
      {MATERIALS.map(({id,color,label},i)=><button key={id} data-testid={'build-'+id} aria-label={label} aria-pressed={tool===i} onClick={()=>choose(i)}><i style={{'--block':color}}/><b>{label}</b></button>)}
      <button aria-label="Remove top block" aria-pressed={tool===-1} onClick={()=>choose(-1)} data-testid="build-remove"><Eraser size={21}/><b>Remove</b></button>
    </div>
    <div className="sky-views">
      <button aria-label="Undo last block change" data-testid="build-undo" disabled={!canUndo} onClick={undo}><Undo2/><b>Undo</b></button>
      <button aria-label="Rotate view" data-testid="build-rotate" onClick={spin}><RotateCw/><b>Turn</b></button>
      <button aria-label="Overhead view" data-testid="build-overhead" aria-pressed={top} onClick={overview}><Grid2X2/><b>{top?'Tilt':'Top'}</b></button>
    </div>
    <div className="sky-tip" role="status">{hint||(tool===-1?'Tap a stack to remove its top block.':'Tap a tile to build. Tap again to stack up to 5.')}<span>Arrows to move · 1–6 materials · Space to build · Delete to remove · Z to undo</span></div>
  </section>
}
