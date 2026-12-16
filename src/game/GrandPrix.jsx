import React from 'react'
import {formatTime} from './simulation.js'
import './grandPrix.css'

export function PracticeResult({time, onRepeat, onRace, goal, onHome, locked}) {
  const qualified=time<=goal
  return <div className="dialog-backdrop"><div className="final-panel gp-qualifying" data-testid="practice-result">
    <div className="card-eyebrow">VOXEL VALLEY · PRACTICE COMPLETE</div>
    <h1>{locked?'LAP COMPLETE':qualified?'FRONT ROW!':'NICE LAP!'}</h1>
    <div className="finish-grid">
      <div><small>YOUR TIME</small><strong>{formatTime(time)}</strong></div>
      {!locked&&<div><small>FRONT ROW TARGET</small><strong>{formatTime(goal)}</strong></div>}
    </div>
    <div className="gp-outcome">{locked?'Your challenge uses the same grid as your friend.':qualified?'You earned a front row start.':`Cut ${(time-goal).toFixed(2)}s to earn a front row start.`}</div>
    <div className="finish-actions">
      <button className="primary-button" onClick={onRace} data-testid="practice-race">RACE 3 LAPS</button>
      <button className="secondary-button" onClick={onRepeat}>TRY AGAIN</button>
      <button className="secondary-button" onClick={onHome}>HOME</button>
    </div>
  </div></div>
}

export function PracticeCoach({hud,skip}) {
  const hint = hud.wrongWay ? 'Turn around and follow the arrows'
    : hud.elapsed<4 && !hud.coins ? 'Hold gas. Collect the gold coin, then steer into the bend'
    : hud.elapsed<4 ? 'Coin collected! Steer into the bend'
    : hud.driftCharge>=.99 ? 'Release DRIFT now for turbo'
    : hud.checkpoint===0 ? 'Steer and hold DRIFT until sparks turn gold'
    : hud.checkpoint===1 ? 'Aim for the amber gate. Green pads boost you'
    : 'Cross the chequered line to finish'
  return <div className="gp-coach" data-testid="practice-coach">
    <span>{hint}</span><button type="button" onClick={skip} data-testid="practice-skip">SKIP TO RACE</button>
  </div>
}
