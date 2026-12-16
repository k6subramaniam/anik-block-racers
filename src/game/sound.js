// Kart engine, terrain, event effects, adaptive score and selectable radio.
import { MAX_SPEED } from './simulation.js'
import { fillTread, playBlockImpact, treadParams } from './blockAudio.js'

import {getMixer,unlockAudio,fade} from './audioMix.js'
import {createScore} from './score.js'
import {prepareStation} from './radioLoops.js'
export {getAudioContext} from './audioMix.js'

export const SFX_FOR_EVENT = {
  coin: 'coin',
  boost: 'boost',
  wall: 'bump',
  obstacle: 'bump',
  border: 'bump',
  lava: 'bump',
  'npc-hit': 'hit',
  'npc-smash': 'smash',
  'checkpoint-1': 'chime',
  'checkpoint-2': 'chime',
  lap: 'fanfare',
  finished: 'fanfare',
  discovery: 'sparkle',
  relic: 'sparkle',
  portal: 'sparkle',
  travel: 'sparkle',
  'water-splash': 'splash',
  'item-pickup': 'sparkle',
  'turbo-pickup': 'crystal',
  'item-turbo': 'boost',
  'item-shield': 'chime',
  'rocket-launch': 'rocket',
  'rival-rocket': 'rocket',
  'oil-dropped': 'splash',
  'oil-spin': 'spin',
  'rival-spin': 'spin',
}

export function sfxFor(event) {
  return SFX_FOR_EVENT[event] || null
}

// Engine pitch and loudness follow kart speed; turbo adds a little extra whine.
export function engineParams(speed = 0, boosting = false) {
  const ratio = Math.min(1, Math.abs(speed) / MAX_SPEED)
  return {
    frequency: 48 + ratio * 104 + (boosting ? 26 : 0),
    gain: 0.03 + ratio * 0.05 + (boosting ? 0.015 : 0),
    cutoff: 380 + ratio * 1300 + (boosting ? 500 : 0),
  }
}

// 16-step patterns at 132 BPM in A minor. Numbers are MIDI notes, null is a rest.
export const MUSIC_BPM = 132
export const MUSIC_BARS = [
  { bass: [45, null, 45, 57, null, 45, 57, null, 45, null, 45, 57, null, 45, 52, 55], lead: [69, null, 72, null, 76, null, 74, 72, null, 69, null, 67, 69, null, null, null] },
  { bass: [41, null, 41, 53, null, 41, 53, null, 41, null, 41, 53, null, 41, 48, 52], lead: [65, null, 69, null, 72, null, 74, 72, null, 69, null, 72, 74, null, null, null] },
  { bass: [48, null, 48, 60, null, 48, 60, null, 48, null, 48, 60, null, 48, 55, 59], lead: [72, null, 76, null, 79, null, 76, 74, null, 72, null, 74, 76, null, 79, null] },
  { bass: [43, null, 43, 55, null, 43, 55, null, 43, null, 43, 55, null, 43, 50, 54], lead: [74, null, 71, null, 67, null, 71, 74, null, 76, null, 74, 71, null, 67, null] },
]
export const midiToHz = note => 440 * 2 ** ((note - 69) / 12)

// In-game radio. File stations are Higgsfield-generated loops (Seedance 2.0 Mini native
// audio): each plays its intro once, then loops whole bars between `loop.start` and `loop.end`.
export const RADIO_STATIONS = Object.freeze([
  { id: 'score', name: 'ANIK LIVE', genre: 'Adaptive score', synth: true },
  { id: 'turbo', name: 'TURBO FM', genre: 'Electro racing', bpm: 120, file: 'music.mp3', loop: { start: 4.39, end: 12.39 } },
  { id: 'neon', name: 'NEON NIGHTS', genre: 'Synthwave', bpm: 100, file: 'radio-synthwave.mp3', loop: { start: 1.47, end: 11.07 } },
  { id: 'riff', name: 'RIFF RADIO', genre: 'Rock', bpm: 150.5, file: 'radio-rock.mp3', loop: { start: 6.917, end: 13.296 } },
  { id: 'chill', name: 'CHILL CRUISE', genre: 'Lo-fi beats', bpm: 85, file: 'radio-lofi.mp3', loop: { start: 5.717, end: 11.364 } },
  { id: 'bass', name: 'BASS DRIVE', genre: 'Drum & bass', bpm: 172.25, file: 'radio-dnb.mp3', loop: { start: 7.923, end: 13.497 } },
  { id: 'arcade', name: '8-BIT ARCADE', genre: 'Chiptune', bpm: MUSIC_BPM, synth: true },
])
export const DEFAULT_STATION = RADIO_STATIONS[0].id
export const stationById = id => RADIO_STATIONS.find(station => station.id === id) || RADIO_STATIONS[0]
export function nextStation(id, direction = 1) {
  const n = RADIO_STATIONS.length, i = Math.max(0, RADIO_STATIONS.findIndex(station => station.id === id))
  return RADIO_STATIONS[(i + direction + n) % n].id
}

// v6.1 wrote Turbo FM on every world visit, even when nobody used the
// radio. Treat that implicit default as automatic until a station is picked.
let pendingStation
export function readStation(){
  if(pendingStation)return pendingStation
  try{
    const id=localStorage.getItem('anik-radio')
    if(id==='turbo'&&!localStorage.getItem('anik-radio-picked'))return DEFAULT_STATION
    return stationById(id).id
  }catch{return DEFAULT_STATION}
}
export function saveStation(id){
  pendingStation=stationById(id).id
  try{
    localStorage.setItem('anik-radio',pendingStation)
    localStorage.setItem('anik-radio-picked','1')
    pendingStation=undefined
  }catch{}
}

// The decoded music is reused by settings previews and subsequent races.
const stationCache=new WeakMap()
function radioTrack(ctx,baseUrl,station){
  if(!stationCache.has(ctx))stationCache.set(ctx,new Map())
  const cache=stationCache.get(ctx),url=baseUrl+'audio/'+station.file
  if(!cache.has(url)){
    cache.set(url,fetch(url).then(r=>{
      if(!r.ok)throw Error('Missing station')
      return r.arrayBuffer()
    }).then(data=>ctx.decodeAudioData(data)).then(buffer=>prepareStation(buffer,station))
      .catch(()=>{cache.delete(url);return null}))
  }
  return cache.get(url)
}
export function createSoundEngine(baseUrl = '/',preview=false) {
  let ctx = null, mix = null, sfxBus = null, musicBus = null, noiseBuffer = null
  let stationId = DEFAULT_STATION, musicSource = null, scene = 'menu', disposed = false
  let pending = null, score = null
  let engine = null, sfxOn = true, musicOn = true, musicActive = false, musicTimer = null
  let nextStepTime = 0, step = 0

  function noise() {
    if (noiseBuffer) return noiseBuffer
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return noiseBuffer
  }

  function tone({ type = 'square', from, to = from, start = 0, duration = 0.12, volume = 0.2, bus = sfxBus }) {
    const t = ctx.currentTime + start
    const osc = ctx.createOscillator(), env = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(from, t)
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + duration)
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(volume, t + 0.008)
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    osc.connect(env).connect(bus)
    osc.start(t)
    osc.stop(t + duration + 0.02)
  }

  function burst({ start = 0, offset = 0, duration = 0.25, volume = 0.3, filter = 'lowpass', from = 1800, to = 200 }) {
    const t = ctx.currentTime + start
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), env = ctx.createGain()
    src.buffer = noise()
    f.type = filter
    f.frequency.setValueAtTime(from, t)
    f.frequency.exponentialRampToValueAtTime(to, t + duration)
    env.gain.setValueAtTime(volume, t)
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    src.connect(f).connect(env).connect(sfxBus)
    src.start(t, offset)
    src.stop(t + duration + 0.02)
  }

  // A mellow fundamental and a shorter, slightly sharp upper partial.
  function bell(frequency, start, duration, volume) {
    tone({ type:'sine', from:frequency, start, duration, volume })
    tone({ type:'triangle', from:frequency * 2.012, start, duration:duration * .53, volume:volume * .28 })
  }
  const SFX = {
    coin: () => { bell(784, 0, .16, .16); bell(1175, .06, .27, .145) },
    crystal: () => {
      tone({ type:'triangle', from:196, to:392, duration:.19, volume:.09 })
      bell(659, 0, .23, .12); bell(988, .043, .31, .11); bell(1319, .092, .4, .105)
    },
    boost: () => { tone({ type: 'sawtooth', from: 180, to: 900, duration: 0.45, volume: 0.13 }); burst({ duration: 0.5, volume: 0.12, filter: 'bandpass', from: 600, to: 3000 }) },
    bump: () => { tone({ type: 'triangle', from: 140, to: 50, duration: 0.18, volume: 0.35 }); burst({ duration: 0.16, volume: 0.25, from: 900, to: 120 }) },
    hit: () => { tone({ type: 'square', from: 260, to: 90, duration: 0.14, volume: 0.16 }); burst({ duration: 0.12, volume: 0.2, from: 2500, to: 400 }) },
    smash: () => { burst({ duration: 0.55, volume: 0.4, from: 3000, to: 80 }); tone({ type: 'triangle', from: 110, to: 40, duration: 0.5, volume: 0.35 }); [784, 988, 1175].forEach((f, i) => tone({ from: f, start: 0.12 + i * 0.06, duration: 0.1, volume: 0.08 })) },
    chime: () => { bell(523, 0, .31, .17); bell(784, .096, .47, .155) },
    fanfare: () => { [523, 659, 784, 1047].forEach((f, i) => tone({ from: f, start: i * 0.09, duration: i === 3 ? 0.42 : 0.1, volume: 0.13 })) },
    sparkle: () => { [523, 784, 988, 1319].forEach((f, i) => bell(f, i * .055, .32 + i * .045, .135 - i * .012)) },
    splash: () => { burst({ duration: 0.7, volume: 0.35, filter: 'bandpass', from: 2400, to: 300 }); tone({ type: 'sine', from: 320, to: 90, duration: 0.3, volume: 0.15 }) },
    countLow: () => tone({ from: 440, duration: 0.18, volume: 0.14 }),
    countHigh: () => tone({ from: 880, duration: 0.4, volume: 0.16 }),
    rocket: () => { burst({ duration: 0.6, volume: 0.22, filter: 'bandpass', from: 900, to: 3800 }); tone({ type: 'sawtooth', from: 220, to: 660, duration: 0.5, volume: 0.07 }) },
    spin: () => { tone({ type: 'triangle', from: 620, to: 140, duration: 0.55, volume: 0.16 }); burst({ duration: 0.4, volume: 0.15, from: 2000, to: 300 }) },
    tune: () => { burst({ duration: 0.28, volume: 0.16, filter: 'bandpass', from: 4200, to: 900 }); tone({ type: 'sine', from: 1400, to: 700, duration: 0.18, volume: 0.05 }) },
  }

  let lastImpact = -Infinity, lastBump = -Infinity, tread = null
  function onBlock({ detail }) {
    if (!detail || !sfxOn || ctx.state !== 'running' || ctx.currentTime - lastImpact < .04) return
    lastImpact = ctx.currentTime
    playBlockImpact(detail, tone, burst)
  }
  function setTread(zone, speed) {
    if (!zone && !tread) return
    const { volume, cutoff, rate } = treadParams(zone, speed)
    if (!tread && volume) {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
      src.buffer = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate)
      fillTread(src.buffer.getChannelData(0), ctx.sampleRate)
      src.loop = true
      filter.type = 'lowpass'
      gain.gain.value = 0
      src.connect(filter).connect(gain).connect(sfxBus)
      src.start()
      tread = {src, filter, gain}
    }
    if (!tread) return
    const t = ctx.currentTime
    tread.gain.gain.setTargetAtTime(volume, t, volume ? .075 : .024)
    tread.filter.frequency.setTargetAtTime(cutoff, t, .09)
    tread.src.playbackRate.setTargetAtTime(rate, t, .08)
  }

  function startEngine() {
    if (engine) return
    const osc = ctx.createOscillator(), sub = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    osc.type = 'triangle'; sub.type = 'sawtooth'
    osc.frequency.value = 48; sub.frequency.value = 24
    filter.type = 'lowpass'; filter.frequency.value = 380; filter.Q.value = 1.15
    gain.gain.value = 0
    const under=ctx.createGain()
    under.gain.value=.42
    osc.connect(filter); sub.connect(under).connect(filter); filter.connect(gain).connect(mix.engine)
    osc.start(); sub.start()
    engine = { osc, sub, filter, gain }
  }

  function scheduleMusic() {
    // Look-ahead scheduler: queue notes slightly ahead of the audio clock.
    const stepLength = 60 / MUSIC_BPM / 4
    nextStepTime=Math.max(nextStepTime,ctx.currentTime)
    while (nextStepTime < ctx.currentTime + 0.12) {
      const bar = MUSIC_BARS[Math.floor(step / 16) % MUSIC_BARS.length], i = step % 16, start = nextStepTime - ctx.currentTime
      if (bar.bass[i] != null) tone({ type: 'triangle', from: midiToHz(bar.bass[i]), start, duration: stepLength * 0.9, volume: 0.32, bus: musicBus })
      if (bar.lead[i] != null) tone({ type: 'square', from: midiToHz(bar.lead[i]), start, duration: stepLength * 1.6, volume: 0.09, bus: musicBus })
      if (i % 4 === 0) tone({ type: 'sine', from: 150, to: 45, start, duration: 0.12, volume: 0.35, bus: musicBus })
      if (i % 4 === 2) tone({ type: 'triangle', from: 4400, start, duration: 0.035, volume: 0.017, bus: musicBus })
      nextStepTime += stepLength
      step++
    }
  }

  function applyMusicGain(){
    if(!musicBus)return
    const volume={menu:.38,pause:.22,finish:.4,build:.5,explore:.56,race:.62,rush:.65}[scene]??.55
    fade(musicBus,volume,.24)
    score?.setScene(scene)
  }

  function stopMusic(){
    pending=null
    if(musicTimer){clearInterval(musicTimer);musicTimer=null}
    if(!musicBus)return
    const retiring=musicBus, track=musicSource, oldScore=score
    musicSource=null;score=null;musicBus=null
    fade(retiring,0,.09)
    if(track)track.stop(ctx.currentTime+.105)
    setTimeout(()=>{oldScore?.stop();retiring.disconnect()},125)
  }

  function startMusic(station,track){
    musicBus=ctx.createGain()
    musicBus.gain.value=0
    musicBus.connect(mix.music)
    if(track){
      const source=ctx.createBufferSource(),trim=ctx.createGain()
      source.buffer=track.buffer
      source.loop=true
      source.loopStart=track.loopStart
      source.loopEnd=track.loopEnd
      trim.gain.value=track.gain
      source.connect(trim).connect(musicBus)
      source.start()
      musicSource=source
    }else if(station.id==='arcade'){
      nextStepTime=ctx.currentTime+.035
      musicTimer=setInterval(scheduleMusic,25)
      scheduleMusic()
    }else{
      score=createScore(ctx,musicBus,scene)
    }
    applyMusicGain()
  }

  function updateMusic(){
    if(!ctx||!musicOn||!musicActive||disposed){stopMusic();return}
    if(musicBus||pending)return
    const station=stationById(stationId)
    if(station.synth){startMusic(station);return}
    const token=pending={}
    radioTrack(ctx,baseUrl,station).then(track=>{
      if(pending!==token)return
      pending=null
      // Keep playing offline if the selected file could not be decoded.
      startMusic(station,track)
    })
  }

  return {
    unlock() {
      if(disposed)return
      ctx=unlockAudio()
      if(!ctx)return
      if(!mix){
        mix=getMixer(ctx,preview)
        sfxBus=ctx.createGain()
        sfxBus.gain.value=sfxOn ? .77 : 0
        sfxBus.connect(mix.sfx)
        startEngine()
        if(!preview)window.addEventListener('anik:block',onBlock)
      }
      updateMusic()
    },
    play(name) {
      if (disposed || !ctx || !sfxOn || !SFX[name] || ctx.state !== 'running') return false
      if (name === 'bump') {
        if (ctx.currentTime - lastBump < .18) return false
        lastBump = ctx.currentTime
      }
      SFX[name]()
      return true
    },
    setEngine(speed, boosting, running, zone = null) {
      if (!engine) return
      setTread(running ? zone : null, speed)
      const p = engineParams(speed, boosting), t = ctx.currentTime
      engine.osc.frequency.setTargetAtTime(p.frequency, t, 0.08)
      engine.sub.frequency.setTargetAtTime(p.frequency / 2, t, 0.08)
      engine.filter.frequency.setTargetAtTime(p.cutoff, t, 0.08)
      engine.gain.gain.setTargetAtTime(running ? p.gain : 0, t, running ? 0.08 : 0.04)
    },
    setSfxEnabled(value) {
      sfxOn = value
      if (sfxBus) fade(sfxBus,value ? .77 : 0,.025)
    },
    setMusicEnabled(value) { musicOn = value; updateMusic() },
    setStation(id) {
      const station = stationById(id)
      if (station.id === stationId) return
      stationId = station.id
      stopMusic()
      if (!ctx) return
      if (musicOn && musicActive && sfxOn && !preview) SFX.tune()
      applyMusicGain()
      updateMusic()
    },
    // Racing gets the full soundtrack; menus and pause get a quieter bed.
    setMusicState(active, nextScene) {
      musicActive = active
      scene=nextScene
      applyMusicGain()
      updateMusic()
    },
    dispose() {
      if(disposed)return
      disposed=true
      musicActive = false
      stopMusic()
      if(engine){
        fade(engine.gain,0,.03)
        engine.osc.stop(ctx.currentTime+.035)
        engine.sub.stop(ctx.currentTime+.035)
        engine=null
      }
      if (tread) {tread.src.stop(); tread = null}
      if (mix && !preview) window.removeEventListener('anik:block', onBlock)
      if(sfxBus){
        fade(sfxBus,0,.028)
        setTimeout(()=>sfxBus.disconnect(),40)
      }
      mix = null
    },
    suspend() { ctx?.suspend?.().catch(() => {}) },
    resume() { if (ctx) unlockAudio() },
  }
}
