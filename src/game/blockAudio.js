import { MAX_SPEED } from './simulation.js'

// Procedural contact sounds. A short pitched knock gives each material its
// weight. Small filtered noise bursts give the loose pieces a different timbre.
const TIMBRES = {
  earth:   { pitch: 155, grit: 1260, ring: 0,    tail: .105 },
  timber:  { pitch: 263, grit: 2100, ring: 505,  tail: .155 },
  clay:    { pitch: 348, grit: 1910, ring: 686,  tail: .145 },
  lantern: { pitch: 440, grit: 2760, ring: 1319, tail: .25 },
  mineral: { pitch: 195, grit: 3200, ring: 905,  tail: .125 },
  prism:   { pitch: 392, grit: 3900, ring: 1568, tail: .34 },
}

const finish = {
  oak:'timber', stone:'mineral', brick:'clay', leaves:'earth', ice:'prism', glow:'lantern'
}
export function blockTimbre(material) {
  return TIMBRES[finish[material]] || TIMBRES.mineral
}

export function playBlockImpact({kind, material}, tone, burst) {
  if (kind !== 'place' && kind !== 'break') return
  const { pitch, grit, ring, tail } = blockTimbre(material)
  const scatter = kind === 'break'
  const factor = (.95 + Math.random() * .1) * (scatter ? 1.22 : 1)
  tone({ type:'triangle', from:pitch * factor, to:pitch * factor * .64, volume:scatter ? .14 : .23, duration:tail })
  if (ring) tone({ type:'sine', from:ring * factor, start:.008, volume:.078, duration:tail * 1.1 })
  burst({ from:grit, to:320, filter:'bandpass', duration:scatter ? .25 : .115, volume:.26, offset:Math.random() * .6 })
  if (scatter) {
    for (let i = 1; i <= 3; i++) {
      const start = .035 * i + Math.random() * .021
      burst({ start, from:grit * (.6 + Math.random() * .7), to:480, duration:.13, volume:.2 / i, offset:Math.random() * .7 })
    }
  }
}

// A short continuous grain bed changes speed with the wheels. It is generated
// once, avoiding oscillators, intervals or repeated sampling on each HUD update.
export function fillTread(data, sampleRate) {
  let strength = 0, next = 0, value = 0
  const decay = Math.exp(-1 / (.018 * sampleRate))
  for (let i = 0; i < data.length; i++) {
    if (i >= next) {
      strength = .45 + Math.random() * .55
      next += Math.round((.018 + .067 * Math.random()) * sampleRate)
    }
    if (i % 3 === 0) value = Math.random() * 2 - 1
    const taper = Math.min(1, i / 256, (data.length - 1 - i) / 256)
    data[i] = value * (.1 + .9 * strength) * taper
    strength *= decay
  }
}

export function treadParams(zone, speed) {
  const motion = Math.min(1, Math.abs(speed) / MAX_SPEED)
  const paved = /CITY|RIDGE|PEAKS|REDROCK|VILLAGE/.test(zone)
  const soft = /CANYON|SUNSET|AURORA/.test(zone)
  return {
    volume:zone && motion > .04 ? (.025 + motion * .062) * (paved ? .67 : 1) : 0,
    cutoff:(paved ? 730 : soft ? 1130 : 1720) + motion * 480,
    rate:.45 + 1.28 * motion,
  }
}
