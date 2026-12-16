import React,{useEffect,useRef,useState} from 'react'
import {replayRange,sampleRaceReplay} from './replay.js'
import {LEVEL_ART} from '../battle/levelArt.js'
import {battleTrack} from '../battle/tracks.js'
import './creator.css'

export default function ReplayViewer({replay,trackId,onClose}){
 const [playing,setPlaying]=useState(true),[finish,setFinish]=useState(false)
 const [speed,setSpeed]=useState(.5)
 const track=battleTrack(trackId),range=replayRange(replay,finish)
 const canvasRef=useRef(),slider=useRef(),position=useRef(range?.start||0)
 useEffect(()=>{
   if(!range)return
   const canvas=canvasRef.current,ctx=canvas.getContext('2d')
   let last=performance.now(),raf
   function draw(now){
     const dt=Math.min(.1,(now-last)/1000);last=now
     if(playing)position.current+=dt*60*speed
     if(position.current>range.end||position.current<range.start)position.current=range.start
     const t=position.current
     const snap=sampleRaceReplay(replay,t,range.highlight)
     const me=snap.actors.find(a=>a.id===replay.viewer)||snap.actors[0]
     const scale=5
     const x=p=>canvas.width/2+(p-me.x)*scale
     const z=p=>canvas.height/2+(p-me.z)*scale
     ctx.fillStyle='#112b37';ctx.fillRect(0,0,canvas.width,canvas.height)
     ctx.lineJoin='round';ctx.beginPath()
     track.path.forEach((p,i)=>i?ctx.lineTo(x(p.x),z(p.z)):ctx.moveTo(x(p.x),z(p.z)));ctx.closePath()
     for(const [color,width] of [[track.color,track.width*scale+5],['#436571',track.width*scale],['#82a7ad',2]]){
       ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
     }
     const gate=track.gates[0]
     ctx.save();ctx.translate(x(gate.x),z(gate.z));ctx.rotate(-gate.yaw)
     for(let i=0;i<12;i++){ctx.fillStyle=i%2?'#fff':'#132632';ctx.fillRect((i/12-.5)*track.width*scale,-2,track.width*scale/12,4)}
     ctx.restore()
     for(const a of snap.actors){
       ctx.save();ctx.translate(x(a.x),z(a.z));ctx.rotate(-a.yaw)
       if(a===me){
         ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,18,0,2*Math.PI);ctx.stroke()
         ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(0,-28);ctx.lineTo(-6,-21);ctx.lineTo(6,-21);ctx.fill()
       }
       const lift=1+a.air*.06
       ctx.scale(lift,lift)
       ctx.fillStyle=a.hp>0?a.color:'#ffffff';ctx.fillRect(-7,-10,14,20)
       ctx.fillStyle='#1a3039';ctx.fillRect(-6,-5,12,5);ctx.restore()
     }
     ctx.fillStyle='#0a202ae8';ctx.fillRect(0,0,720,46)
     ctx.fillStyle='#d8ff80';ctx.font='bold 23px system-ui';ctx.fillText(range.label,18,31)
     ctx.fillStyle='#fff';ctx.fillText((t/60).toFixed(1)+' s',596,31)
     slider.current.value=String(Math.round(t))
     if(playing)raf=requestAnimationFrame(draw)
   }
   slider.current.oninput=()=>{position.current=Number(slider.current.value);if(!playing)draw(performance.now())}
   raf=requestAnimationFrame(draw)
   return()=>{cancelAnimationFrame(raf);if(slider.current)slider.current.oninput=null}
 },[replay,range?.start,range?.end,range?.highlight,track,playing,speed])
 const toggleClip=()=>{
   position.current=replayRange(replay,!finish).start
   setFinish(v=>!v);setPlaying(true)
 }
 return <div className="studio-overlay"><section className="studio-panel studio-replay" role="dialog" aria-modal="true" aria-label="Race highlight replay">
   <div className="studio-top"><div><small>YOUR RACE · {LEVEL_ART[track.id]?.name||track.name}</small><h2>RACE REPLAY</h2></div><button aria-label="Close replay" onClick={onClose}>✕</button></div>
   {range?<><p>Follow the white ring to watch your kart. Drag the timeline to review a turn.</p>
     <canvas ref={canvasRef} width={720} height={400} className="studio-replay-canvas" aria-label={range.label}/>
     <input className="studio-scrub" ref={slider} type="range" min={range.start} max={range.end} defaultValue={range.start} aria-label="Replay time"/>
     <div className="studio-buttons">
       <button className="studio-primary" onClick={()=>setPlaying(v=>!v)}>{playing?'PAUSE':'PLAY'}</button>
       <button onClick={()=>setSpeed(v=>v===1?.5:1)}>SPEED {speed}×</button>
       {replay.best?.frames.length>1&&<button onClick={toggleClip}>{finish?'HIGHLIGHT':'FINISH LINE'}</button>}
     </div>
   </>:<p>This run was too short to save a replay.</p>}
   <div className="studio-buttons"><button onClick={onClose}>BACK TO RESULTS</button></div>
 </section></div>
}
