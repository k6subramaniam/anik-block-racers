import React,{useState} from 'react'
import {ArrowLeft,Check,ChevronRight,Flag,Trophy} from 'lucide-react'
import BattleGame from '../battle/Game.jsx'
import {LEVEL_ART} from '../battle/levelArt.js'
import {battleRanking} from '../battle/simulation.js'
import {awardProgress} from '../progress/career.js'
import {SERIES,DRIVERS,newSeason,seasonTable,recordRound,readSeason,saveSeason} from './season.js'
import './cup.css'

const tips={
  blast:'Hold the inside of the first bend, then line up for a turbo crystal.',
  canyon:'Brake before the hairpin and release drift on the way out.',
  frost:'On snow, brake early and keep steering smooth.',
  skybridge:'At the crossing follow your deck. The other road passes above or below you.',
  summit:'Watch the wind on the high road and leave room to steer.'
}
const colours={player:'#c8fa58',bolt:'#ffb35c',nova:'#c58cff',pixel:'#5fd8ff'}
function podium(rows){
  return <div className="cup-podium" aria-label="Podium">{[1,0,2].map(i=>{
    const row=rows[i]
    return <div key={i} style={{'--team':colours[row.id],'--height':[86,61,48][i]+'px'}}><b>{DRIVERS[row.id]}</b><span>{i+1}</span></div>
  })}</div>
}
export default function Championship({onExit}){
  const [season,setSeason]=useState(readSeason)
  const [playing,play]=useState(null),[saved,setSaved]=useState(true),[bonus,setBonus]=useState(null)
  const series=season&&SERIES[season.series],index=season?.rounds.length||0
  const track=series?.tracks[index],rows=season?seasonTable(season):[]
  const done=!!season&&!track
  const start=id=>{
    const fresh=newSeason(id)
    setSaved(saveSeason(fresh));setSeason(fresh);setBonus(null)
  }
  const enter=()=>{
    const config={track,laps:series.laps,weather:track==='frost'?'snow':track==='blast'?'clear':'dynamic',
      panel:<div className="cup-panel"><strong>{series.title} · Race {index+1}/{series.tracks.length}</strong>
      <p>{LEVEL_ART[track].name} · {series.laps===1?'1 lap':'2 laps'}</p><small>{tips[track]}</small></div>,
      onBack:()=>play(null),
      finish:state=>{
        if(!state.done||state.trackId!==track||!state.actors[0]?.finished)return
        const next=recordRound(season,track,battleRanking(state).map(a=>a.id))
        if(next===season)return
        setSeason(next)
        const stored=saveSeason(next)
        setSaved(stored)
        if(next.rounds.length===series.tracks.length){
          const rank=seasonTable(next).findIndex(a=>a.id==='player')+1
          setBonus(awardProgress({id:next.id,mode:'cup',cup:series.title,rank}))
        }
      }}
    play(config)
  }
  if(playing)return <BattleGame key={playing.track} cup={playing} onExit={playing.onBack}/>
  return <div data-testid="championship" className="ar-cup">
    <div className="cup-head"><button onClick={onExit}><ArrowLeft size={17}/> HOME</button><span>ANIK / CHAMPIONSHIP</span></div>
    <main><section><div className="cup-kicker"><Trophy size={18}/>{done?'FINAL STANDINGS':season?'CHAMPIONSHIP IN PROGRESS':'CHAMPIONSHIP'}</div>
    <h1>{series?.title||'Choose a cup'}</h1>
    {done&&podium(rows)}
    {bonus?.saved&&!bonus.duplicate&&<p className="cup-win">+{bonus.xp} XP · +{bonus.credits} credits {rows.slice(0,3).some(x=>x.id==='player')?'· Podium trophy earned':''}</p>}
    {(!saved||bonus?.saved===false)&&<p role="alert">Device storage is unavailable. Keep this session open to continue.</p>}
    {(!season||done)&&<div className="cup-select">{Object.entries(SERIES).map(([key,item])=>
      <button key={key} data-testid={'cup-'+key} onClick={()=>start(key)}><Flag size={20}/><span>{item.title}<small>{item.tracks.length} circuits · {item.laps===1?'one lap':'two laps'} each</small></span><ChevronRight/></button>)}</div>}
    {track&&<><p className="cup-brief">Up next · {index+1} of {series.tracks.length}</p>
      <h2>{LEVEL_ART[track].name}</h2><p>{LEVEL_ART[track].scene} · {series.laps===1?'1 lap':'2 laps'}</p>
      <button data-testid="cup-next" className="cup-primary" onClick={enter}>RACE {index+1} <ChevronRight/></button>
      <p className="cup-help">Your progress saves after each finish. You can return from Home at any time.</p>
      <button className="cup-reset" onClick={()=>{if(window.confirm('End this cup? Completed races stay in your career.')){if(saveSeason(null)||!saved){setSeason(null);setSaved(true)}else setSaved(false)}}}>End this cup</button></>}
    </section><aside>
      {season&&<><h3>Championship points</h3>
      <ol className="cup-scores">{rows.map((row,i)=><li key={row.id} style={{'--team':colours[row.id]}}><span>{i+1}</span><strong>{DRIVERS[row.id]}</strong><span>{row.wins} {row.wins===1?'win':'wins'}</span><b>{row.points} pts</b></li>)}</ol></>}
      <h3>Scoring</h3>
      <p>1st earns 10 points, 2nd earns 6, 3rd earns 4 and 4th earns 2. Ties go to the driver with more wins, then the better result in the last race. Rivals still driving are ranked at your finish.</p>
      <p>Finish in the top three for a trophy, the Cup gold suit and 75 bonus credits. Fourth place earns 35.</p>
      {season&&<div className="cup-list">{series.tracks.map((id,n)=><div key={id} className={n===index?'here':''}>{n<index?<Check size={14}/>:n+1}<span>{LEVEL_ART[id].name}</span><strong>{n<index?'P'+(season.rounds[n].indexOf('player')+1):n===index?'NEXT':''}</strong></div>)}</div>}
    </aside></main>
  </div>
}
