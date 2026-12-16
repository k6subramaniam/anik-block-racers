// Arcade announcer voice lines generated with Higgsfield (Seed Audio 1.0 TTS).
// Clips live in public/audio and are decoded once into Web Audio buffers so that
// playback is instant and never blocks the render loop.
import { LAPS_TO_WIN } from './track.js'
import {createSpeech} from './speech.js'

export const ANNOUNCER_CLIPS = {
  three: 'three.mp3',
  two: 'two.mp3',
  one: 'one.mp3',
  go: 'go.mp3',
  checkpoint: 'checkpoint.mp3',
  lap: 'lap.mp3',
  'final-lap': 'final-lap.mp3',
  finish: 'finish.mp3',
  turbo: 'turbo.mp3',
  smash: 'smash.mp3',
  discovery: 'discovery.mp3',
  relic: 'relic.mp3',
}

// Countdown values map to clips; 0 is the GO call.
export const COUNTDOWN_CLIPS = ['go', 'one', 'two', 'three']

// Frequent events would turn the announcer into noise, so they are rate limited.
const MIN_GAP_MS = { turbo: 6000, checkpoint: 1500, smash: 2500 }

export function announcerClipFor(event, race = {}) {
  switch (event) {
    case 'checkpoint-1':
    case 'checkpoint-2': return 'checkpoint'
    case 'lap': return race.lap >= LAPS_TO_WIN ? 'final-lap' : 'lap'
    case 'finished': return 'finish'
    case 'item-turbo':
    case 'boost': return 'turbo'
    case 'npc-smash': return 'smash'
    case 'discovery': return 'discovery'
    case 'relic': return 'relic'
    default: return null
  }
}

export function shouldPlay(clip, now, lastPlayed = {}) {
  if (!clip || !ANNOUNCER_CLIPS[clip]) return false
  const gap = MIN_GAP_MS[clip] || 0
  return lastPlayed[clip] == null || now - lastPlayed[clip] >= gap
}

export function createAnnouncer(baseUrl = '/',preview=false) {
  const speech=createSpeech(baseUrl,preview)
  const lastPlayed={}
  return {
    unlock(){speech.unlock(Object.values(ANNOUNCER_CLIPS))},
    setEnabled:speech.setEnabled,
    stop:speech.stop,
    play(clip){
      const now=performance.now()
      if(!shouldPlay(clip,now,lastPlayed)||!speech.play(clip,ANNOUNCER_CLIPS[clip]))return false
      lastPlayed[clip]=now
      return true
    }
  }
}
