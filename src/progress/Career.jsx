import React, {useEffect, useRef, useState} from 'react'
import {Award, Check, Coins, Flag, Gauge, Lock, Shirt, Trophy, X} from 'lucide-react'
import {KART_STYLES, UPGRADE_TYPES, upgradeCost, upgradeSummary, buyKart, purchaseUpgrade, readGarage, persistGarage} from '../studio/garage.js'
import {BADGES, readProgress} from './career.js'
import {KITS, TRACK_NAMES, XP_PER_LEVEL, selectKit, isUnlocked} from './profile.js'
import './career.css'

const tabs = [['goals','Goals',Flag],['garage','Garage',Shirt],['tune','Tuning',Gauge],['awards','Awards',Trophy]]
const groups = {body:'Vehicle',finish:'Finish',wheels:'Wheels',trail:'Trail',suit:'Driver suit'}
const names = {engine:'Engine', grip:'Tires & grip', armor:'Armor', turbo:'Turbo'}
const medals = ['No medal','Bronze','Silver','Gold']
const percent=(value,total)=>Math.round(100*Math.min(1,value/total))+'%'

function Meter({value,total}){
  return <span className="cr-meter"><span style={{width:percent(value,total)}}/></span>
}
export function CareerButton({onClick}){
  const profile=readProgress()
  return <button className="career-button" data-testid="open-career" onClick={onClick} aria-label="Career and garage">
    <Trophy size={16}/><span>CAREER · LV {profile.level}<Meter value={profile.xp%XP_PER_LEVEL} total={XP_PER_LEVEL}/></span>
  </button>
}

function Goals({profile}){
  const upcoming=Object.values(KITS).flat().filter(x=>x.level===profile.level+1)
  return <>
    <div className="cr-stats">{[[profile.stats.victories,'Race wins'],[profile.stats.smashes,'Bots smashed'],[profile.stats.relic+'/10','Relics'],[profile.stats.trophies,'Cup trophies']].map(([value,label])=>
      <span key={label}><b>{value}</b>{label}</span>
    )}</div>
    {upcoming.length>0&&<p className="cr-unlock"><Award size={16}/> Level {profile.level+1} unlocks {upcoming.map(x=>x.name).join(' + ')}</p>}
    <div className="cr-grid">
      {['day','week'].map(period=><section key={period}>
        <h3>{period==='day'?'Daily goals':'Weekly goals'}</h3>
        {profile.goals.filter(x=>x.period===period).map(({key,label,xp,value,goal,done})=>
          <div className="cr-goal" key={key}>
            <div><b>{label}</b><strong>{done&&<Check size={14}/>} +{xp} XP</strong></div>
            <div><Meter value={value} total={goal}/><span>{value} / {goal}</span></div>
          </div>
        )}
      </section>)}
    </div>
    <p>Earn XP in every mode. Goal bonuses apply automatically. Daily goals reset at 00:00 UTC and weekly goals reset on Monday.</p>
  </>
}

function Awards({profile:p}){
  const count=BADGES.filter(([key,n])=>p.stats[key]>=n).length
  return <>
    <h3>Championship trophies · {p.stats.trophies}</h3>
    <p className="cr-unlock"><Trophy size={17}/>{p.bestCup?'Best finish · '+['','1st','2nd','3rd'][p.bestCup]+' · Cup gold driver suit unlocked':'Finish a cup in the top three to win the Cup gold driver suit.'}</p>
    <h3>Track medals</h3>
    <div className="cr-badges">{Object.entries(TRACK_NAMES).map(([id,label])=>{
      const rank=p.medals[id]||0
      return <div key={id} className={'cr-medal-'+rank}><Award size={24}/><div><b>{label}</b><span>{medals[rank]}</span></div></div>
    })}</div>
    <h3>Badges · {count} / {BADGES.length}</h3>
    <div className="cr-badges">{BADGES.map(([key,n,label,task])=>{
      const earned=p.stats[key]>=n
      return <div key={key} className={earned?'cr-earned':''}>
        {earned?<Check size={20}/>:<Lock size={17}/>}
        <div><b>{label}</b><span>{task}{!earned&&n>1?' · '+p.stats[key]+'/'+n:''}</span></div>
      </div>
    })}</div>
  </>
}

// Static, instant preview on phones, with no additional WebGL context.
function KartPreview({garage}){
  const kit=garage.career.kit
  const paint=KART_STYLES.find(s=>s.id===garage.selected)
  const option=slot=>KITS[slot].find(i=>i.id===kit[slot])
  const stripe=kit.finish==='stripe', light=kit.finish==='chrome'
  const body=paint.color, helmet=option('suit').color||body
  const rim=option('wheels').color||'#71888a'
  const rally=kit.body==='rally',formula=kit.body==='formula'
  return <div className="cr-preview">
    <svg role="img" aria-label={option('body').name+' in '+paint.name} viewBox="0 0 244 126">
      <ellipse cx="126" cy="108" rx="101" ry="9" fill="#030f17" opacity=".8"/>
      {option('trail').color&&<path d="M0 83H56V89H0ZM9 97H58V102H9Z" fill={option('trail').color}/>}
      <path fill={body} d="M35 69h107v-7h24v5h24v8h20v6h15v16H30V77h5Z"/>
      <path fill="#001f27" opacity=".42" d="M35 83h186v12H35z"/>
      <path fill="#0a2431" d="M78 49h18v19h50v11H78Z"/>
      <rect x="104" y="45" width="27" height="24" fill={helmet}/>
      <path fill={helmet} d="M100 19h29v6h6v24h-35v-5h-5V26h5Z"/>
      <path fill="#152433" d="M113 28h23v12h-23Z"/>
      <path fill="#a9f3ff" d="M116 29h17v4h-17Z"/>
      <path fill={body} d="M41 71V48H28V40H77V50H54V71Z"/>
      {rally&&<path stroke={body} strokeWidth="8" fill="none" d="M75 73V14H144L165 66"/>}
      {formula&&<path fill={body} d="M15 28H63V36H51V56H38V36H15ZM186 94h52v7h-52z"/>}
      {stripe&&<path fill="#effffb" d="M89 69H97V96H89ZM103 69H111V96H103Z"/>}
      {light&&<path fill="#effffb" opacity=".65" d="M40 71h143v5H40Z"/>}
      <path fill="#effffc" d="M199 77h17v7h-17Z"/>
      <path fill="#ff632b" d="M24 79h11v8H24Z"/>
      {[60,179].map(x=><g key={x} transform={'translate('+x+' 88)'}>
        <path fill="#07181f" d="M-14-23H14V-17H22V15H16V22H-15V16H-22V-16H-14Z"/>
        <rect width="24" height="24" x="-12" y="-12" rx="5" fill={rim}/>
        <rect width="10" height="10" x="-5" y="-5" fill="#183b42"/>
      </g>)}
    </svg>
    <div><b>{option('body').name}</b><span>{paint.name} · {option('finish').name}</span></div>
  </div>
}

function Customise({garage,apply}){
  const profile=garage.career
  return <div className="cr-custom">
    <div><KartPreview garage={garage}/>
    <p>Level up to unlock body kits, rims, suits and trails. Your look stays with you in every mode. All designs use the same handling.</p></div>
    <div>
      <h3>Paint</h3>
      <div className="cr-options">{KART_STYLES.map(style=>{
        const owned=garage.owned.includes(style.id),active=garage.selected===style.id
        return <button key={style.id} aria-pressed={active} disabled={!owned&&garage.credits<style.price}
          onClick={()=>apply(g=>buyKart(g,style.id),style.name)}>
          <i style={{background:style.color}}/>{style.name}{!owned&&<small>◈ {style.price}</small>}
        </button>
      })}</div>
      <p>Finish races or challenges to earn credits. Each Grand Prix coin adds five credits at the finish.</p>
      {Object.entries(KITS).map(([slot,items])=><section key={slot}>
        <h3>{groups[slot]}</h3>
        <div className="cr-options">{items.map(item=>{
          const locked=!isUnlocked(profile,item)
          return <button key={item.id} disabled={locked} aria-pressed={profile.kit[slot]===item.id} onClick={()=>apply(g=>selectKit(g,slot,item.id),item.name)}>
            {item.color&&<i style={{background:item.color}}/>}
            {item.name}{locked&&<small><Lock size={11}/>{item.podium?'Cup podium':'LV '+item.level}</small>}
          </button>
        })}</div>
      </section>)}
    </div>
  </div>
}

function Tuning({garage,apply}){
  const specs=upgradeSummary(garage)
  return <>
    <h3>Solo Battle performance</h3>
    <p>Use credits to upgrade your kart in solo Battle Circuits. Private races use equal performance for both drivers.</p>
    <div className="cr-grid">{UPGRADE_TYPES.map((key,i)=>{
      const level=garage.upgrades[key],cost=upgradeCost(key,level)
      return <div className="cr-tune" key={key}>
        <div><h3>{names[key]}</h3><span>LV {level} / 3</span></div>
        <Meter value={level} total={3}/>
        <div><span>{specs[i]}</span>
          <button data-testid={'garage-upgrade-'+key} disabled={cost===null||garage.credits<cost} onClick={()=>apply(g=>purchaseUpgrade(g,key),names[key])}>
            {cost===null?'MAXED':'UPGRADE · ◈ '+cost}
          </button>
        </div>
      </div>
    })}</div>
  </>
}

export default function Career({onClose,onChange,initialTab='goals',value}){
  const ref=useRef()
  const [tab,setTab]=useState(initialTab)
  const [garage,setGarage]=useState(()=>readGarage())
  const [message,setMessage]=useState('')
  const [profile,setProfile]=useState(()=>readProgress())
  useEffect(()=>{
    const dialog=ref.current
    dialog.showModal()
    const refresh=()=>{setGarage(readGarage());setProfile(readProgress())}
    window.addEventListener('storage',refresh)
    const id=setInterval(refresh,60000)
    return ()=>{window.removeEventListener('storage',refresh);clearInterval(id);dialog.close()}
  },[])
  function apply(change,label) {
    const current=readGarage()
    const result=change(current)
    if(result.ok===false||result===current){setMessage('That choice is unavailable.');return}
    const next=result.garage??result
    if(!persistGarage(next)){setMessage('Could not save. Check browser storage.');return}
    setGarage(next)
    setProfile(readProgress())
    onChange?.(next)
    window.dispatchEvent(new Event('anik-kit-change'))
    setMessage(label+' saved')
  }
  return <dialog className="cr-panel" role="dialog" aria-modal="true" aria-label={value?'ANIK kart garage':'Driver career'} ref={ref}
    onCancel={e=>{e.preventDefault();onClose()}} onKeyDown={e=>e.stopPropagation()}>
    <div className="cr-top">
      <div className="cr-title"><Trophy size={22}/><span>{value?'Kart garage':'Driver career'}</span></div>
      <div className="cr-progress">
        <div><b>LV {profile.level}</b><span>{profile.xp%XP_PER_LEVEL} / {XP_PER_LEVEL} XP</span></div>
        <Meter value={profile.xp%XP_PER_LEVEL} total={XP_PER_LEVEL}/>
      </div>
      <b className="cr-money" data-testid="garage-credits" aria-label={garage.credits+' credits'}><Coins size={18}/>{garage.credits.toLocaleString()}</b>
      <button className="cr-close" aria-label={value?'Close kart garage':'Close career'} onClick={onClose}><X size={20}/></button>
    </div>
    <nav className="cr-tabs" aria-label="Driver views">{tabs.map(([id,label,Icon])=>
      <button key={id} aria-pressed={tab===id} onClick={()=>{setTab(id);setMessage('')}}><Icon size={16}/>{label}</button>
    )}</nav>
    <div className="cr-content" key={tab}>
      {tab==='goals'&&<Goals profile={profile}/>}
      {tab==='garage'&&<Customise garage={garage} apply={apply}/>}
      {tab==='tune'&&<Tuning garage={garage} apply={apply}/>}
      {tab==='awards'&&<Awards profile={profile}/>}
    </div>
    <div className="cr-bottom"><span role="status">{message||'Progress is saved in this browser.'}</span>
      <button onClick={onClose}>{value?'Back to track':'Back to Home'}</button>
    </div>
  </dialog>
}
