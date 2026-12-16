import {KITS} from './profile.js'

export function selectedColor(kit,key) {
  return KITS[key].find(x=>x.id===kit[key])?.color
}

const sides=[-1,1],steel='#435566',carbon='#172332',rubber='#192433',trim='#fcf4cc'

// Centred on the original player's axles. All measurements are in metres.
// A pair of stepped profile blocks forms each wheel. Face accents make the
// tire tread and the selected rim visible even from the high chase camera.
export function kartBlocks(kit){
  const paint=kit.paint,suit=selectedColor(kit,'suit')||paint
  const rim=selectedColor(kit,'wheels')||steel
  const body=[],driver=[]
  const add=(...v)=>body.push(v)
  const helmet=(...v)=>driver.push(v)
  for(const s of sides){
    const x=s*.96
    for(const z of [-.89,.89]){
      add(x,.46,z,.46,.86,.58,rubber)
      add(x,.46,z,.49,.54,.84,carbon)
      for(const t of sides){
        add(x,.46+.29*t,z,.48,.14,.72,'#273546')
        add(x,.89,z+.18*t,.48,.038,.12,steel)
        add(x,.46+.13*t,z+.424,.47,.08,.034,steel)
      }
      add(s*1.22,.46,z,.068,.48,.29,rim)
      add(s*1.224,.46,z,.07,.29,.48,rim)
      add(s*1.27,.46,z,.045,.16,.16,trim)
    }
    add(x,.46,1.323,.31,.085,.035,rim)
    // Body rails, rear light bezels and split exhausts.
    add(s*.85,.58,0,.19,.26,.86,carbon)
    add(s*.9,.75,0,.2,.16,.91,paint)
    add(s*.54,.76,1.31,.42,.245,.12,carbon)
    add(s*.54,.77,1.39,.31,.145,.06,'#ff4434')
    add(s*.64,.78,1.426,.085,.11,.025,'#ffd567')
    add(s*.49,.485,1.43,.23,.205,.28,steel)
    add(s*.49,.485,1.58,.14,.12,.04,carbon)
    add(s*.65,1.01,1.2,.12,.29,.16,steel)
    add(s*.91,1.23,1.23,.16,.25,.31,carbon)
  }
  add(0,.36,1.12,1.48,.2,.42,carbon)
  add(0,.75,1.299,.61,.29,.1,steel)
  for(let i=-1;i<=1;i++)add(i*.165,.75,1.37,.088,.19,.05,carbon)
  if(kit.body==='rally'){
    add(0,1.54,1.14,1.62,.16,.16,paint)
    add(0,.52,1.41,1.93,.27,.16,steel)
    for(const s of sides){
      add(s*.72,1.27,1.14,.14,.48,.15,carbon)
      add(s*.57,1.68,1.14,.25,.16,.15,'#ffd85f')
      add(s*.97,.965,.88,.49,.1,.99,paint)
    }
  }else if(kit.body==='formula'){
    add(0,1.4,1.32,2.28,.16,.52,paint)
    add(0,.7,1.44,.65,.45,.22,carbon)
    for(const s of sides){
      add(s*1.1,1.3,1.32,.11,.42,.61,steel)
      add(s*.85,.67,0,.52,.39,.84,paint)
    }
  }
  const formula=kit.body==='formula'
  if(kit.finish==='stripe')for(const s of sides){
    add(s*.225,formula?1.494:1.345,formula?1.32:1.24,.156,.04,formula ? .56 : .31,trim)
    add(s*.225,formula?1.4:1.22,formula?1.59:1.37,.156,formula ? .18 : .25,.04,trim)
    add(s*.225,.92,-.92,.156,.04,.75,trim)
  }
  // The driver faces -Z. The pixel A on the back of the helmet is legible
  // from behind, and the face shield is visible from the front or side.
  helmet(0,1.29,.36,.74,.82,.64,suit)
  helmet(0,1.89,.36,.87,.71,.8,suit)
  helmet(0,1.851,.36,.916,.315,.84,carbon)
  helmet(0,1.87,-.086,.82,.224,.084,'#258da4')
  helmet(-.19,1.927,-.131,.32,.061,.016,'#b4ffff')
  helmet(0,1.93,.8,.616,.598,.09,carbon)
  helmet(0,2.254,.36,.16,.041,.82,trim)
  for(const s of sides){
    helmet(s*.454,1.916,.446,.124,.207,.22,steel)
    helmet(s*.468,1.31,.17,.214,.4,.364,suit)
    helmet(s*.47,1.298,-.075,.218,.192,.24,carbon)
    helmet(s*.172,1.89,.865,.111,.365,.054,trim)
  }
  helmet(0,2.109,.865,.241,.105,.054,trim)
  helmet(0,1.892,.867,.244,.09,.052,trim)
  return {body,driver}
}

const GRAVEL=['#aca997','#e7d9bf','#73777f']
const GRASS=['#a7cf4c','#935b3a','#6b9d52']
const ICE=['#acf4ff','#d9f4fb','#7294c6']
const SAND=['#e7a664','#ffda84','#b3663d']
const GLOW=['#ffbb28','#fffaa4','#ff7b32']

export function chipPalette(actor){
  if(actor.boostTimer>0||actor.turbo>0)return GLOW
  if(!actor.zoneName)return GRAVEL
  if(/RIDGE|AURORA/.test(actor.zoneName))return ICE
  if(/MESA|CANYON|SUNSET/.test(actor.zoneName))return SAND
  return /CITY|EMBER/.test(actor.zoneName)?GRAVEL:GRASS
}

export function chipCount(actor,turn,reduced){
  if(!actor||reduced||actor.grounded===false||actor.air?.lift>0||actor.inWater||
    actor.finished||actor.respawn>0||!(actor.speed>=4))return 0
  if(actor.boostTimer>0||actor.turbo>0)return 8
  if(actor.driftCharge>0||Math.abs(turn)>.34)return 6
  return actor.speed>19?2:4
}
