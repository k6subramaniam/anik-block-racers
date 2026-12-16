/** Home keeps the existing all-time summary. Race screens compare like for like.
 * Legacy records lack a ruleset, so stay in the summary only. */
import { ordinal, safeDifficulty } from './standings.js'

const KEY = 'anik-gp-best'
const raceKey = result => result.rules
  ? KEY + '-' + safeDifficulty(result.difficulty) + '-' + result.rules + (result.frontRow ? '-front' : '')
  : KEY
function read(key, storage) {
  try {
    const value = JSON.parse((storage ?? globalThis.localStorage)?.getItem(key) || 'null')
    if (!value || !Number.isFinite(value.time) || !Number.isInteger(value.position)) return null
    return value
  } catch { return null }
}
export function loadBest(storage) { return read(KEY,storage) }
export function loadRaceBest(preset, storage) { return read(raceKey(preset),storage) }

export function isBetter(result, best) {
  if (!best) return true
  if (result.position !== best.position) return result.position < best.position
  return result.time < best.time
}

function save(key,result,storage) {
  const best = read(key,storage)
  const improved = isBetter(result,best)
  const lapBest = best?.bestLap == null ? result.bestLap : result.bestLap == null ? best.bestLap : Math.min(best.bestLap,result.bestLap)
  const next = {
    ...(improved ? { position: result.position, time: result.time, difficulty: result.difficulty } : best),
    bestLap:lapBest,races:(best?.races || 0)+1,wins:(best?.wins || 0)+(result.position===1?1:0),
  }
  const faster = !best || result.time < (best.fastest ?? best.time)
  if (key !== KEY) {
    next.fastest = faster ? result.time : best.fastest ?? best.time
    next.splits = faster ? result.splits : best.splits
    next.ghost = faster ? result.ghost || '' : best.ghost || ''
  }
  try { (storage ?? globalThis.localStorage).setItem(key,JSON.stringify(next)) }
  catch { return {best:next,improved,message:'RESULT NOT SAVED · STORAGE UNAVAILABLE'} }
  const message = !best ? 'FIRST GRAND PRIX ON THE BOARD'
    : improved && result.position!==best.position ? `NEW PERSONAL BEST · WAS ${ordinal(best.position)}`
    : faster ? `NEW FASTEST TIME · ${((best.fastest??best.time)-result.time).toFixed(2)}s FASTER`
    : `BEST ${ordinal(best.position)} · +${(result.time-(best.fastest??best.time)).toFixed(2)}s TO FASTEST`
  return {best:next,improved,message}
}

export function recordResult(result, storage) {
  const summary = save(KEY,result,storage)
  return result.rules ? save(raceKey(result), result, storage) : summary
}
