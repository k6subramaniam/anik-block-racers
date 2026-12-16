/** Host simulates both karts. Every live packet belongs to one run, including
 * retries. A delayed acknowledgement from the previous run cannot end a rematch. */
import {sanitizeInput} from './p2p.js'

export const FINISH_RETRY_MS = 700
const SNAPSHOT_PERIOD = 6 // 10 Hz at 60 simulation ticks per second

export function canAct(actor, action) {
  if (!actor || actor.finished || actor.hp <= 0 || actor.respawn > 0) return false
  if (action === 'item') return !!actor.item
  return ['bomb', 'mine'].includes(action) && actor[action + 'Cooldown'] <= 0
}

export function raceName(actor, actors, viewer, multiplayer) {
  if (actor.id === actors[viewer].id) return 'YOU'
  if (multiplayer && actor.id === actors[1-viewer].id) return 'FRIEND'
  return actor.name
}

export function guestInput(connection, engine, input, now = performance.now()) {
  const sample = sanitizeInput(input)
  // Preserve taps arriving between frames. The simulation consumes each once.
  for (const action of ['item', 'bomb', 'mine']) {
    sample[action] = (sample[action] || !!connection.remoteInput?.[action]) &&
      canAct(engine.state.actors[1], action)
  }
  connection.remoteInput = sample
  connection.inputTime = now
}

export function takeGuestInput(connection, now = performance.now()) {
  // Missing input means coasting, never AI control of someone's kart.
  if (!connection?.connected || !connection.remoteInput || now - connection.inputTime > 500) return {}
  const input = connection.remoteInput
  if (input.item || input.bomb || input.mine) {
    connection.remoteInput = {...input, item:false, bomb:false, mine:false}
  }
  return input
}

export function sendSnapshot(connection, engine, {force=false, now=performance.now()}={}) {
  if (!connection?.connected || connection.role !== 'host') return false
  const {state,runId} = engine
  if (!force) {
    if (state.done) {
      if (engine.confirmed || now < engine.retryAt) return false
    } else if (state.tick - (engine.sentTick ?? 0) < SNAPSHOT_PERIOD) return false
  }
  // Sending on elapsed ticks also works when a slow frame crosses several ticks.
  const sent = connection.send({
    v:1, type:'state', runId, tick:state.tick,
    state:{...state, notice:engine.guestNotice || null},
  })
  if (sent) {
    engine.sentTick = state.tick
    if (state.done) engine.retryAt = now + FINISH_RETRY_MS
  }
  return sent
}

export function acceptSnapshot(connection, engine, message) {
  if (connection.role !== 'guest' || message.type !== 'state' ||
      message.runId !== engine.runId || message.state.trackId !== engine.state.trackId ||
      message.state.laps !== engine.state.laps || message.tick !== message.state.tick ||
      message.tick < engine.state.tick) return false
  if (message.state.done) {
    // Ack every copy even if we already displayed the results.
    connection.send({v:1,type:'finish-ack',runId:engine.runId,tick:message.tick})
  }
  if (engine.state.done || message.tick === engine.state.tick) return false
  engine.state = message.state
  return true
}

export function confirmFinish(engine, message) {
  if (message.type !== 'finish-ack' || !engine.state.done ||
      engine.runId !== message.runId || engine.state.tick !== message.tick) return false
  engine.confirmed = true
  return true
}
