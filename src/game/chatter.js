// Each driver has two close passes and two bump reactions. The shared speech
// lane lets the announcer take precedence over a rival.
import {createSpeech} from './speech.js'

export const RIVAL_CHATTER = Object.freeze({
  bolt: { voice: 'am_michael', near: ['Beep beep! Coming through!', 'You call that driving?'], bump: ['Hey! Watch the paint job!', 'Oof! My bolts are loose!'] },
  nova: { voice: 'af_heart', near: ['Catch me if you can, slowpoke!', 'See you at the finish line. Maybe!'], bump: ['Rude! I was here first!', 'Did you even look?'] },
  pixel: { voice: 'bm_lewis', near: ['Lagging behind, are we?', 'Press the gas pedal. It helps!'], bump: ['Ouch! You glitched me!', 'Hey! No clipping through me!'] },
  blaze: { voice: 'am_fenrir', near: ['Feel the heat!', 'Too hot to handle!'], bump: ['You just bumped a legend!', "That's gonna leave a scorch mark!"] },
  volt: { voice: 'af_bella', near: ['Zap! Out of my way!', "I'm fully charged. Are you?"], bump: ['Shocking driving!', 'Hey! That gave me a jolt!'] },
  rose: { voice: 'af_sky', near: ['Smell you later!', 'Pretty fast for a flower, huh?'], bump: ['Watch the petals!', 'Thorns out, buddy!'] },
  onyx: { voice: 'am_onyx', near: ['Quiet. Like a rock.', 'You will not pass me.'], bump: ['I am a boulder. You bounce.', 'That tickled.'] },
})

// Seconds. A bump always beats a close-pass taunt, but nobody repeats themselves quickly.
export const CHATTER_RULES = Object.freeze({ nearDistance: 9, gap: 4.5, rivalCooldown: 14, bumpCooldown: 3 })

export const chatterFile = (id, kind, n) => `chatter/${id}-${kind}${n + 1}.mp3`

export function initialChatter() {
  return { lastAny: -Infinity, last: {}, lastBump: {}, turn: {} }
}

/** Decide who (if anyone) speaks now. `bumps` are rival ids that just touched the player;
 * `near` is [{id, distance}] for rivals close by. Returns {line, state}. */
export function pickChatter(state, now, { bumps = [], near = [] } = {}) {
  const known = id => !!RIVAL_CHATTER[id]
  const bumpId = bumps.find(id => known(id) && now - (state.lastBump[id] ?? -Infinity) >= CHATTER_RULES.bumpCooldown && now - state.lastAny >= 1)
  let id = bumpId, kind = 'bump'
  if (!id && now - state.lastAny >= CHATTER_RULES.gap) {
    const closest = near.filter(n => known(n.id) && n.distance <= CHATTER_RULES.nearDistance && now - (state.last[n.id] ?? -Infinity) >= CHATTER_RULES.rivalCooldown)
      .sort((a, b) => a.distance - b.distance)[0]
    id = closest?.id; kind = 'near'
  }
  if (!id) return { line: null, state }
  const key = `${id}:${kind}`, n = (state.turn[key] || 0) % RIVAL_CHATTER[id][kind].length
  const next = { lastAny: now, last: { ...state.last, [id]: now }, lastBump: kind === 'bump' ? { ...state.lastBump, [id]: now } : state.lastBump, turn: { ...state.turn, [key]: n + 1 } }
  return { line: { id, kind, n, text: RIVAL_CHATTER[id][kind][n], file: chatterFile(id, kind, n) }, state: next }
}

export function createChatter(baseUrl = '/',preview=false) {
  const speech=createSpeech(baseUrl,preview)
  return {
    unlock(){speech.unlock(Object.keys(RIVAL_CHATTER).map(id=>chatterFile(id,'near',0)))},
    setEnabled:speech.setEnabled,
    stop:speech.stop,
    say(line){
      if(!line||!Object.hasOwn(RIVAL_CHATTER,line.id))return false
      if(!['near','bump'].includes(line.kind)||![0,1].includes(line.n))return false
      return speech.play('rival',chatterFile(line.id,line.kind,line.n))
    },
  }
}
