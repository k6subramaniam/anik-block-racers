import React,{useEffect} from 'react'
import {ArrowUp} from 'lucide-react'
import {COMBO_TICKS, waveNames} from './waves.js'
import {getAudioContext,getMixer} from '../game/audioMix.js'
import {getPreferences} from '../preferences.js'

// A pentatonic cue rises with each link. Pause, replay and glancing hits do
// not extend the chain or retrigger a previous sound.
export function useComboChime(notice) {
  useEffect(()=>{
    if(!getPreferences().sfx || !['smash','land'].includes(notice?.kind)) return
    try {
      const ctx=getAudioContext()
      if(ctx?.state!=='running') return
      const tone=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime
      tone.frequency.value=[523,587,659,784,880][notice.combo-1]
      gain.gain.setValueAtTime(.001,now)
      gain.gain.linearRampToValueAtTime(.11,now+.018)
      gain.gain.exponentialRampToValueAtTime(.001,now+.27)
      tone.connect(gain).connect(getMixer(ctx).sfx)
      tone.start(now)
      tone.stop(now+.28)
    } catch { /* The countdown still communicates the same information visually. */ }
  },[notice])
}

export function ComboMeter({hud}){
  const ticks=hud.comboTicks||0
  return <div className="sd-stat sd-combo">
    <div className="sd-meter">
      <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" strokeWidth="4">
        <circle cx="20" cy="20" r="17" stroke="#375563"/>
        <circle data-testid="sd-combo-ring" cx="20" cy="20" r="17" transform="rotate(-90 20 20)"
          stroke={ticks<=60?'#ffb15f':'#c8fa58'} pathLength="1" strokeDasharray="1" strokeDashoffset={1-ticks/COMBO_TICKS}/>
      </svg>
      <strong data-testid="sd-combo">{hud.combo}×</strong>
    </div>
    <div><small>COMBO</small><b data-testid="sd-combo-time">{ticks?`${(Math.ceil(ticks/6)/10).toFixed(1)}s`:'—'}</b>
      <span>{hud.wave?`WAVE ${hud.wave}/3`:hud.weather}</span></div>
  </div>
}

export function NavigationCue({hud}){
  const {cue,wave,bossHp}=hud
  return <div className="sd-guide" data-testid="sd-guide">
    {wave&&<span className="sd-objective">{bossHp===0?'Boss defeated':waveNames[wave-1]}{bossHp>0?` · ${bossHp} HP`:''}</span>}
    {cue&&<span className="sd-arrow" data-kind={cue.kind}>
      <ArrowUp size={18} strokeWidth={3} style={{transform:`rotate(${cue.angle}rad)`}}/>
      {cue.kind} · {cue.distance} m
    </span>}
  </div>
}
