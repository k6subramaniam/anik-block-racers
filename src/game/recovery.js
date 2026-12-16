import { FINISH_INDEX, CHECKPOINT_1_INDEX, CHECKPOINT_2_INDEX, START_INDEX, LANE_OFFSETS, nearestRoad } from './track.js'
import { RACE_ARC, TRACK_LENGTH, trackAt } from './npcAI.js'

const LINE = RACE_ARC[FINISH_INDEX]
const afterLine = metres => (metres - LINE + TRACK_LENGTH) % TRACK_LENGTH
const DISTANCES = [0, afterLine(RACE_ARC[CHECKPOINT_1_INDEX]), afterLine(RACE_ARC[CHECKPOINT_2_INDEX]), TRACK_LENGTH]

/** A lost checkpoint or reversal cannot advance a kart into the following lap. */
export function lapDistance(player, road = nearestRoad(player)) {
  const arc = RACE_ARC[road.index] + road.t * (RACE_ARC[road.index+1] - RACE_ARC[road.index])
  let distance = afterLine(arc)
  const sector = player.checkpoint
  if (sector === 0 && distance > DISTANCES[1] + 20) distance -= TRACK_LENGTH
  return Math.min(DISTANCES[sector+1], Math.max(DISTANCES[sector]-20, distance))
}

/** Choose a clear lane within the sector the player actually drove. Sample several
 * distances behind the crash, never before the most recent validated gate. The
 * respawn shield handles a completely blocked road. */
export function recoveryPose(player, hazards = [], rivals = []) {
  const distance = lapDistance(player)
  const start = player.checkpoint === 0 && player.lap === 1
    ? RACE_ARC[START_INDEX] - LINE : DISTANCES[player.checkpoint]
  const obstacles = [...hazards.filter(h => !h.spent && !h.cooldown), ...rivals.filter(n => n.health>0 && !n.respawn)]
  let best = null, maximum = -Infinity
  for (const rollback of [1, 3, 6]) {
    const arc = LINE + Math.min(distance, Math.max(start + .15, distance - rollback))
    for (const lane of LANE_OFFSETS) {
      const pose = trackAt(arc, lane)
      const actual = lapDistance(player,nearestRoad(pose))
      if (actual > distance + 1e-6 || actual < Math.min(start,distance)-1e-6 || actual < distance - 7) continue
      const clearance = obstacles.reduce((d,o) => Math.min(d, Math.hypot(o.x-pose.x,o.z-pose.z)), 9)
      const score = clearance - .13 * rollback - .02 * Math.hypot(player.x-pose.x,player.z-pose.z)
      if (score > maximum) {
        best = {x:pose.x,z:pose.z,yaw:pose.yaw}
        maximum = score
      }
    }
  }
  return best || {x:player.x,z:player.z,yaw:trackAt(LINE+distance).yaw}
}
