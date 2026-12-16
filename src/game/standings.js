/** Live race order for the Voxel Valley Grand Prix. Everyone is measured in metres
 * of race distance from the start/finish line, so the player and the rivals compare
 * directly. Pure functions: no Three.js, so the rules run under node --test.
 */
import { FINISH_INDEX, LAPS_TO_WIN } from './track.js'
import { RACE_ARC, TRACK_LENGTH } from './npcAI.js'
import { lapDistance } from './recovery.js'

export const RACE_DISTANCE = TRACK_LENGTH * LAPS_TO_WIN
const FINISH_ARC = RACE_ARC[FINISH_INDEX]
export function playerProgress(race, road) {
  return (race.lap - 1) * TRACK_LENGTH + lapDistance(race, road)
}

/** Rivals store `travel`, metres from the start of the sampled loop; the grid sits a
 * few metres behind the line, so their race distance starts slightly negative too. */
export function rivalProgress(npc) {
  return npc.travel - FINISH_ARC
}

/** Sorted standings: finishers by time, then everyone else by distance covered. */
export function standings(entries) {
  return [...entries].sort((a, b) => {
    if (a.finishTime != null || b.finishTime != null) {
      if (a.finishTime == null) return 1
      if (b.finishTime == null) return -1
      return a.finishTime - b.finishTime
    }
    return b.progress - a.progress
  })
}

/** Position of the player (1-based) in a list of entries. */
export function positionOf(entries, id = 'player') {
  return standings(entries).findIndex(e => e.id === id) + 1
}

/** A rival that has not finished when the player does gets a projected time from its
 * remaining distance and pace, so the results table is complete and fair. */
export function projectedTime(entry, elapsed) {
  if (entry.finishTime != null) return entry.finishTime
  const left = Math.max(0, RACE_DISTANCE - entry.progress)
  return elapsed + left / Math.max(1, entry.pace || 17)
}

export function ordinal(n) {
  const s = ['TH', 'ST', 'ND', 'RD'], v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

/** Rival pace multipliers for each difficulty. */
export const DIFFICULTY = Object.freeze({
  easy: { id: 'easy', label: 'EASY', pace: .86, note: 'Relaxed rivals' },
  normal: { id: 'normal', label: 'NORMAL', pace: 1, note: 'A fair fight' },
  hard: { id: 'hard', label: 'HARD', pace: 1.1, note: 'Rivals push hard' },
})
export function safeDifficulty(value) { return Object.hasOwn(DIFFICULTY, value) ? value : 'normal' }

/** Every rival's race entry: distance covered, finish time if any, and pace. */
export function raceEntries(npcs, finished = {}) {
  return npcs.filter(n => n.kind === 'racer').map(n => ({ id: n.id, name: n.name, color: n.color, progress: rivalProgress(n), finishTime: finished[n.id] ?? null, pace: n.speed }))
}

/** The results table when the player crosses the line, fastest first. Rivals still
 * racing get a projected time (shown with a +). */
export function finalStandings(playerTime, npcs, finished = {}) {
  return [{ id: 'player', progress: RACE_DISTANCE, finishTime: playerTime }, ...raceEntries(npcs, finished)]
    .map(e => ({ id: e.id, name: e.name || 'YOU', color: e.color || '#c8fa58', time: projectedTime(e, playerTime), projected: e.finishTime == null, player: e.id === 'player' }))
    .sort((a, b) => a.time - b.time)
}

export function qualifyingTime(difficulty) {
  return 1.8 + TRACK_LENGTH/(18*DIFFICULTY[safeDifficulty(difficulty)].pace)
}
