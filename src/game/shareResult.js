/** Sharing a finished Grand Prix result. Bot Smash already has challenge codes,
 * score cards and clips (src/showdown/share.js); the Grand Prix had no way out of
 * the results screen, so a win ended on the device that earned it. The text and
 * URL builders are pure and unit-tested; the browser wrapper follows the same
 * gesture-only pattern as shareChallenge: native share sheet, then clipboard,
 * then manual. */
import { unpackGhost } from './ghost.js'
import { formatTime } from './simulation.js'
import { ordinal, DIFFICULTY, safeDifficulty } from './standings.js'

export function grandPrixShareText(result) {
  const label = DIFFICULTY[safeDifficulty(result?.difficulty)].label
  const time = formatTime(result?.time)
  if (result?.position === 1) return `I won the ANIK Block Racers Grand Prix — ${time} on ${label}. Think you can beat my time?`
  const place = ordinal(result?.position ?? 0)
  const field = result?.fieldSize ?? 8
  return `I finished ${place} of ${field} in the ANIK Block Racers Grand Prix — ${time} on ${label}. Think you can beat my time?`
}

/** Challenge links open the Grand Prix even if the sender raced from Explore. */
export function grandPrixShareUrl(base, result) {
  const url = new URL(base)
  url.searchParams.delete('challenge')
  url.hash = ''
  if (result) {
    url.search = new URLSearchParams({
      view:'world', gpTime:String(Math.round(result.time*1000)),
      level:safeDifficulty(result.difficulty), rules:result.rules==='classic'?'classic':'battle',
      grid:result.frontRow?'front':'standard'
    }).toString()
    if (result.splits?.length) url.searchParams.set('splits',result.splits.slice(0,8).map(t=>Math.round(1000*t)).join('.'))
    if (unpackGhost(result.ghost,result.time).length) url.hash='ghost='+result.ghost
  }
  return url.toString()
}

export function readGrandPrixChallenge(base) {
  const url = new URL(base)
  const ms = Number(url.searchParams.get('gpTime'))
  const level = url.searchParams.get('level'), rules = url.searchParams.get('rules')
  if (!Number.isSafeInteger(ms) || ms<20000 || ms>3600000 || !Object.hasOwn(DIFFICULTY,level)
    || !['classic','battle'].includes(rules)) return null
  const time = ms/1000
  const raw=(url.searchParams.get('splits')||'').slice(0,80).split('.').map(x=>Number(x)/1000)
  const splits=raw.length===8&&raw.every((n,i)=>n>0&&n<time&&(!i||n>raw[i-1]))?raw:[]
  return {time,splits,difficulty:level,rules,frontRow:url.searchParams.get('grid')==='front',
    ghost:unpackGhost(new URLSearchParams(url.hash.slice(1)).get('ghost'),time)}
}

export async function shareGrandPrixResult(result, base = location.href) {
  const url = grandPrixShareUrl(base, result)
  const text = grandPrixShareText(result)
  if (navigator.share) {
    try { await navigator.share({ title: 'Beat my Grand Prix time', text, url }); return { status: 'shared', url } }
    catch (error) { if (error.name === 'AbortError') return { status: 'cancelled', url } }
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); return { status: 'copied', url } }
  catch { return { status: 'manual', url } }
}
