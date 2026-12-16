import { readGarage, persistGarage } from '../studio/garage.js'
import { levelFor, sanitizeProfile, TRACK_NAMES, XP_PER_LEVEL } from './profile.js'

const DAY = 86400000
const dateKey = ms => new Date(ms).toISOString().slice(0,10)
export function periods(now=Date.now()) {
  const date=new Date(now)
  return {day:dateKey(date),week:dateKey(date.getTime()-((date.getUTCDay()+6)%7)*DAY)}
}

const DAILY=[
  ['races',1,'Finish a race',20],
  ['smashes',4,'Smash four bots',20],
  ['coins',3,'Collect three Grand Prix coins',20],
  ['podiums',1,'Finish on a podium',25],
]
const WEEKLY=[
  ['laps',12,'Complete twelve race laps',60],
  ['smashes',20,'Smash twenty bots',60],
  ['victories',2,'Win two races',80],
  ['cup',1,'Complete a championship',80],
]
export const BADGES=[
  ['gp',1,'First flag','Finish a Grand Prix'],
  ['battle',1,'Circuit regular','Complete a Battle race'],
  ['friend',1,'Racing buddies','Finish a private race'],
  ['combo',5,'Chain reaction','Reach a 5× Bot Smash combo'],
  ['district',10,'Pathfinder','Find all ten districts'],
  ['relic',10,'Curator','Collect all ten relics'],
  ['secret',3,'Treasure hunter','Find all three treasure chests'],
  ['mission',1,'Courier','Complete an Explore mission'],
  ['trophies',1,'Cup hero','Reach a cup podium'],
  ['victories',5,'Ace','Win five races'],
  ['goals',10,'Regular','Complete ten rotating goals'],
  ['villager',3,'Neighbour','Meet three villagers'],
]
function rotate(pool,date,length) {
  const shift=Math.floor((Date.parse(date)||0)/DAY)%pool.length
  return Array.from({length},(_,i)=>pool[(shift+i+pool.length)%pool.length])
}
export function careerGoals(career) {
  const output=[]
  for(const period of ['day','week']){
    const daily=period==='day'
    const {date,stats}=career[period]
    const rows=rotate(daily?DAILY:WEEKLY,date,daily?2:3)
    for(const [key,goal,label,xp] of rows){
      output.push({period,key,label,goal,xp,value:Math.min(stats[key],goal),done:stats[key]>=goal})
    }
  }
  return output
}

function currentProfile(raw,now) {
  const p=sanitizeProfile(raw)
  for(const [key,date] of Object.entries(periods(now))) {
    if(p[key].date!==date) p[key]={date,stats:sanitizeProfile(null).stats}
  }
  return p
}
export function readProgress(storage,now=Date.now()) {
  const garage=readGarage(storage)
  const p=currentProfile(garage.career,now)
  const level=levelFor(p.xp)
  return {...p,level,nextXp:level*XP_PER_LEVEL,credits:garage.credits,goals:careerGoals(p)}
}

const EXPLORATION={district:[10,0],relic:[15,5],villager:[5,2],mission:[35,20],secret:[20,10]}
const limited=(value,max)=>Number.isSafeInteger(value)?Math.min(max,Math.max(0,value)):0
function medal(profile,key,value) {
  if(value>0)profile.medals[key]=Math.max(profile.medals[key]||0,value)
}
const types=['gp','battle','friend','smash','explore','cup']
export function awardProgress(event,storage,now=Date.now()) {
  const garage=readGarage(storage)
  const p=currentProfile(garage.career,now)
  const level=levelFor(p.xp)
  const none={saved:false,duplicate:false,xp:0,credits:0,level}
  const {mode,id,kind,rank}=event||{}
  const explore=mode==='explore'
  if(!types.includes(mode)||typeof id!=='string'||!id||id.length>156)return none
  if(explore&&!Object.hasOwn(EXPLORATION,kind))return none
  if(!explore&&mode!=='smash'&&(!Number.isInteger(rank)||rank<1||rank>(mode==='gp'?8:4)))return none
  const seen=explore?p.explored:p.seen
  const key=(explore?kind:mode)+':'+id
  const missionMedal=['','bronze','silver','gold'].indexOf(String(event.medal).toLowerCase())
  if(seen.includes(key)){
    const improved=explore&&kind==='mission'&&missionMedal>(p.medals[key]||0)
    if(improved)medal(p,key,missionMedal)
    return {...none,duplicate:true,saved:improved?persistGarage({...garage,career:p},storage):true}
  }
  seen.push(key)
  const before=careerGoals(p)
  let xp=0,credits=0
  const stats=[p.stats,p.day.stats,p.week.stats]
  const add=(field,value=1)=>stats.forEach(s=>s[field]+=value)
  const best=(field,value)=>stats.forEach(s=>s[field]=Math.max(s[field],value))
  if(explore){
    ;[xp,credits]=EXPLORATION[kind]
    add(kind)
    if(kind==='mission')medal(p,key,missionMedal)
  }else if(mode==='cup'){
    add('cup')
    if(rank<=3){
      add('trophies')
      p.bestCup=p.bestCup?Math.min(p.bestCup,rank):rank
    }
    xp=rank===1?100:60
    credits=rank<=3?75:35
  }else if(mode==='smash'){
    const hits=limited(event.smashes,200)
    add('smash')
    add('smashes',hits)
    best('combo',limited(event.combo,5))
    best('score',limited(event.score,10000000))
    xp=15+Math.min(50,hits*3)
    credits=5+Math.min(60,hits*2)
  }else{
    const laps=limited(event.laps,10)||1
    add(mode)
    add('races')
    add('laps',laps)
    if(rank===1)add('victories')
    if(rank<=3)add('podiums')
    xp=12+laps*6+(rank===1?20:rank<=3?10:0)
    if(mode==='gp'){
      const coins=limited(event.coins,12)
      add('coins',coins)
      credits=15+coins*5+(rank===1?25:rank<=3?10:0)
      xp+=coins*2
    }
    // Battle pays its own garage prize in awardRace. Private racing uses stock karts.
    const track=mode==='gp'?'valley':event.track
    if(Object.hasOwn(TRACK_NAMES,track))medal(p,track,4-rank)
  }
  const bonuses=careerGoals(p).filter((goal,i)=>goal.done&&!before[i].done)
  xp+=bonuses.reduce((sum,goal)=>sum+goal.xp,0)
  add('goals',bonuses.length)
  p.xp+=xp
  credits=Math.min(credits,999999-garage.credits)
  const saved=persistGarage({...garage,credits:garage.credits+credits,career:p},storage)
  if(!saved)return none
  return {xp,credits,level:levelFor(p.xp),levelUp:levelFor(p.xp)>level,saved,duplicate:false,bonuses}
}
