import React, { useSyncExternalStore, useEffect, useMemo, useState } from 'react'
import {PixelIcon} from './PixelIcon.jsx'
import { ChevronRight, Trophy, Download, Settings2 } from 'lucide-react'
import { loadBest } from '../game/records.js'
import { ordinal } from '../game/standings.js'
import { formatTime } from '../game/simulation.js'
import { readGarage } from '../studio/garage.js'
import { SCORE_KEY, validResult, browserStorage } from '../showdown/storage.js'
import {loadPassport} from '../game/passport.js'
import {getOfflineStatus,subscribeOffline} from '../offline.js'
import {SettingsDialog} from '../PlayerOptions.jsx'
import {readSeason, SERIES} from '../cup/season.js'
import Career, {CareerButton} from '../progress/Career.jsx'
import './home.css'

function bestSmashScore(storage = browserStorage()) {
  try {
    const rows = JSON.parse(storage?.getItem(SCORE_KEY) || '[]')
    const scores = (Array.isArray(rows) ? rows : []).filter(validResult).map(r => r.score)
    return scores.length ? Math.max(...scores) : null
  } catch { return null }
}
function lastPlayed() { try { return localStorage.getItem('anik-last-mode') } catch { return null } }

/** The home screen: every way to play, one tap each, with your progress on each card. */
export default function Home({ onOpen }) {
  const [career,setCareer]=useState(false)
  const [settings,setSettings]=useState(false)
  const offline=useSyncExternalStore(subscribeOffline,getOfflineStatus,getOfflineStatus)
  const passport=useMemo(()=>loadPassport(),[])
  const season=useMemo(()=>readSeason(),[])
  const resume=season&&season.rounds.length<SERIES[season.series].tracks.length
  const [installPrompt, setInstallPrompt] = useState(null)
  const progress = useMemo(() => {
    const gp = loadBest(), garage = readGarage(), smash = bestSmashScore()
    return {
      grandprix: gp ? `BEST ${ordinal(gp.position)} · ${formatTime(gp.time)}` : 'NO RACES YET',
      battle: garage.races ? `${garage.wins} ${garage.wins===1?'WIN':'WINS'} · ${garage.races} ${garage.races===1?'RACE':'RACES'}` : 'NO RACES YET',
      smash: smash != null ? `HIGH SCORE ${smash}` : 'NO SCORE YET',
    }
  }, [])
  const last = useMemo(lastPlayed, [])
  useEffect(() => {
    const handler = e => { e.preventDefault(); setInstallPrompt(e) }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])
  const modes = [
    { id: 'grandprix', view: 'world', title: 'GRAND PRIX', blurb: '8 karts · 3 laps · power-ups', accent: '#c8fa58', progress: progress.grandprix },
    { id: 'battle', view: 'battle', title: 'BATTLE CIRCUITS', blurb: '5 circuits · track creator', accent: '#ffb35c', progress: progress.battle },
    { id: 'smash', view: 'showdown', title: 'BOT SMASH', blurb: '60 seconds · waves · daily', accent: '#5fd8ff', progress: progress.smash },
    { id: 'explore', view: 'world', options: { explore: true }, title: 'EXPLORE', blurb: 'Sky Workshop · 10 missions', accent: '#c58cff', progress: passport.visited.length||passport.collected.length ? `${passport.visited.length}/10 DISTRICTS · ${passport.collected.length}/10 RELICS · ${Object.keys(passport.medals).length} MEDALS` : 'FREE ROAM' },
  ]
  const open = mode => {
    try { localStorage.setItem('anik-last-mode', mode.id) } catch {}
    onOpen(mode.view, mode.options)
  }
  return <div className="home" data-testid="home">
    <div className="home-bg" aria-hidden="true" />
    <header className="home-top">
      <div className="home-brand"><span aria-hidden="true"/><b>ANIK</b></div>
      <div className="ar-tools"><span className="ar-cache" aria-live="polite">{offline}</span><CareerButton onClick={()=>setCareer(true)}/><button data-testid="home-settings" aria-label="Driver settings" className="home-install" onClick={()=>setSettings(true)}><Settings2 size={19}/></button>
      {installPrompt && <button aria-label="Install game" className="home-install" onClick={async () => { try { await installPrompt.prompt() } catch {} setInstallPrompt(null) }}><Download size={16} /> INSTALL</button>}
    </div></header>
    <main className="home-main">
      <section className="home-hero">
        <h1>BLOCK <em>RACERS</em></h1>
      </section>
      <nav className="home-modes" aria-label="Game modes">
        {modes.map(mode => {
          return <button key={mode.id} className="home-card" style={{ '--accent': mode.accent }} onClick={() => open(mode)} data-testid={`home-${mode.id}`}>
            <span className="home-card-icon"><PixelIcon name={mode.id}/></span>
            <span className="home-card-text">
              <b>{mode.title}{last === mode.id && <i>LAST PLAYED</i>}</b>
              <small>{mode.blurb}</small>
              <em><Trophy size={11} /> {mode.progress}</em>
            </span>
            <ChevronRight className="home-card-go" size={22} />
          </button>
        })}
      </nav>
      <div className="ar-extras"><button className="home-invite ar-enter-cup" data-testid="home-cup" onClick={()=>onOpen('cup')}><PixelIcon name="cup"/><span><b>{resume?'RESUME CUP':'CHAMPIONSHIP'}</b><small>{resume?SERIES[season.series].title+' · Race '+(season.rounds.length+1):'Rookie Cup · World Tour'}</small></span><ChevronRight size={18}/></button>
      <button className="home-invite" onClick={() => onOpen('battle', { invite: true })} data-testid="quick-invite-friend">
        <PixelIcon name="invite"/><span><b>INVITE A FRIEND</b><small>Private race · one link</small></span><ChevronRight size={20} />
      </button>
      </div>
      <div className="ar-cache-small">{offline} · v6.2</div>
    </main>
    {career&&<Career onClose={()=>setCareer(false)}/>}
    {settings&&<SettingsDialog onClose={()=>setSettings(false)}/>}
  </div>
}
