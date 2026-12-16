import {useCallback, useEffect, useRef, useState} from 'react'
import {BATTLE_TRACKS, registerBuiltTrack} from '../battle/tracks.js'
import {blueprintSpec, decodeBlueprint, encodeBlueprint} from './builder.js'
import {clearInviteHash} from './rooms.js'
import {sanitizeInput} from './p2p.js'
import {recordRaceReplay} from './replay.js'
import {acceptSnapshot, confirmFinish, guestInput, sendSnapshot, FINISH_RETRY_MS} from './raceSync.js'
import {drivingInput} from '../preferences.js'

// The room outlives its dialog. These callbacks must still read the current
// track and run after the dialog closes, the player pauses or a rematch starts.
function useLatestHandler(fn) {
  const latest = useRef(fn)
  latest.current = fn
  return useCallback((...args) => latest.current(...args), [])
}

export function useFriendRace({
  engineRef, inputRef, resetRef, phaseRef, phase, ready, setPhase, setStudio,
  setSettings, setCount, setResult, trackId, laps, weatherMode, blueprint,
  applySetup, resetSolo, refreshHud,
}) {
  const multiplayerRef = useRef(null)
  const [network, setNetwork] = useState('solo')
  const [peerConnected, setConnected] = useState(false)
  const [guestReady, setGuestReady] = useState(false)
  const [requested, setRequested] = useState('')
  const [awaitingFinish, setAwaitingFinish] = useState(false)
  const guest = network === 'guest'
  const host = network === 'host'
  const canStart = !guest && (!host || (peerConnected && guestReady && !awaitingFinish))
  const setup = useLatestHandler((type, restore=false) => ({
    v:1, type, runId:engineRef.current.runId, track:trackId, laps, weather:weatherMode,
    trackcode:trackId === 'custom' && blueprint ? encodeBlueprint(blueprint) : '', restore,
  }))
  const signal = useLatestHandler(type => multiplayerRef.current?.send({
    v:1, type, runId:engineRef.current.runId,
  }))
  const onReady = useLatestHandler(conn => {
    multiplayerRef.current = conn
    setNetwork(conn.role)
    setConnected(conn.connected)
  })
  const onConnected = useLatestHandler(conn => {
    if (!conn || conn.closed) return
    onReady(conn)
    conn.remoteInput = null
    conn.lastHeard = performance.now()
    setStudio('')
    setGuestReady(false)
  })
  const leave = useLatestHandler(() => {
    const conn = multiplayerRef.current
    multiplayerRef.current = null
    conn?.close()
    resetRef.current()
    setNetwork('solo')
    setConnected(false)
    setRequested('')
    setGuestReady(false)
    setAwaitingFinish(false)
    setSettings(false)
    setPhase('lobby')
    setResult(null)
    clearInviteHash(location.href, url => history.replaceState(history.state,'',url))
    resetSolo()
  })
  const freeze = useLatestHandler((notify=true) => {
    if (!['racing','countdown'].includes(phaseRef.current) || engineRef.current.state.done) return
    resetRef.current()
    setRequested('')
    const conn = multiplayerRef.current
    if (conn) {
      conn.remoteInput = null
      if (notify) signal('pause')
    }
    setPhase('paused')
  })
  const onLeave = useLatestHandler(reason => {
    if (reason === 'left') { leave(); return }
    setConnected(false)
    setGuestReady(false)
    freeze(false)
  })
  const begin = useLatestHandler(() => {
    setRequested('')
    setAwaitingFinish(false)
    if (host) {
      multiplayerRef.current.remoteInput = null
      multiplayerRef.current.send(setup('start'))
    }
  })
  const request = useLatestHandler(type => {
    if (signal(type)) setRequested(type)
  })
  const resume = useLatestHandler(() => {
    if (guest) { request('resume-request'); return }
    if (!canStart) return
    if (host) signal('resume')
    setRequested('')
    setSettings(false)
    setCount(3)
    setPhase('countdown')
  })

  const onPacket = useLatestHandler(message => {
    const conn = multiplayerRef.current
    if (!conn) return
    if (message.type === 'disconnect') { onLeave('disconnected'); return }
    if (!conn.connected) return
    conn.lastHeard = performance.now()
    const engine = engineRef.current
    if (conn.role === 'host' && message.type === 'hello') {
      setGuestReady(message.ready)
      if (phaseRef.current === 'lobby') {
        conn.send(setup('setup'))
      } else {
        // A returning phone may have lost its entire in-memory game. Restore
        // the track before sending the authoritative position and standings.
        freeze(false)
        conn.send(setup('start',true))
        sendSnapshot(conn,engine,{force:true})
      }
      return
    }
    if (conn.role === 'guest' && (message.type === 'setup' || message.type === 'start')) {
      if (!message.runId) return
      const spec = message.track === 'custom' ? decodeBlueprint(message.trackcode) : null
      if (message.track === 'custom' ? !spec : !BATTLE_TRACKS.some(t=>t.id===message.track)) return
      if (spec) registerBuiltTrack(blueprintSpec(spec))
      if (message.restore && engine.runId===message.runId && engine.state.done) return
      resetRef.current()
      applySetup(message, spec)
      engineRef.current.runId = message.runId
      setResult(null)
      setSettings(false)
      setStudio('')
      setCount(3)
      setRequested('')
      setPhase(message.type==='setup' ? 'lobby' : message.restore ? 'paused' : 'countdown')
      return
    }
    if (message.runId !== engine.runId) return
    if (message.type==='pause') { freeze(false); return }
    if (conn.role === 'host') {
      if (message.type==='input' && ['countdown','racing'].includes(phaseRef.current)) {
        guestInput(conn,engine,message.input)
      } else if (confirmFinish(engine,message)) setAwaitingFinish(false)
      else if (message.type==='rematch' && engine.state.done) setRequested('rematch')
      else if (message.type==='resume-request' && phaseRef.current==='paused') setRequested('resume-request')
    } else if (message.type==='resume' && !engine.state.done) {
      setSettings(false)
      setCount(3)
      setRequested('')
      setPhase('countdown')
    } else if (acceptSnapshot(conn,engine,message)) {
      recordRaceReplay(engine.replay,engine.state,1)
      refreshHud(engine.state)
    }
  })
  useEffect(() => {
    if (host && peerConnected && phase==='lobby') {
      multiplayerRef.current?.send(setup('setup'))
      setRequested('')
    }
  },[host,peerConnected,phase,trackId,laps,weatherMode,blueprint,setup])
  useEffect(() => {
    if (guest && peerConnected) multiplayerRef.current?.send({v:1,type:'hello',ready})
  },[guest,peerConnected,ready])
  useEffect(() => {
    if (!guest || !peerConnected || !['racing','countdown'].includes(phase)) return
    const send = () => {
      const input = inputRef.current
      multiplayerRef.current?.send({v:1,type:'input',runId:engineRef.current.runId,
        input:sanitizeInput(drivingInput(input))})
      input.bomb=false;input.mine=false;input.item=false
    }
    const timer = setInterval(send,50)
    return () => clearInterval(timer)
  },[guest,peerConnected,phase,engineRef,inputRef])
  useEffect(() => {
    if (!host || phase!=='results') return
    const engine = engineRef.current
    setAwaitingFinish(!engine.confirmed)
    if (engine.confirmed) return
    const timer = setInterval(() => {
      if (engine.confirmed) clearInterval(timer)
      else sendSnapshot(multiplayerRef.current,engine)
    }, FINISH_RETRY_MS)
    return () => clearInterval(timer)
  },[host,phase,engineRef])
  useEffect(() => {
    if (!peerConnected || phase!=='racing') return
    const conn = multiplayerRef.current
    conn.lastHeard = performance.now()
    const timer = setInterval(() => {
      if (performance.now()-conn.lastHeard>6500) freeze()
    },1000)
    return () => clearInterval(timer)
  },[peerConnected,phase,freeze])
  useEffect(() => () => multiplayerRef.current?.close(),[])
  return {
    multiplayerRef,network,guest,host,peerConnected,canStart,guestReady,
    awaitingFinish,requested,request,begin,freeze,resume,leave,
    roomProps:{networkRef:multiplayerRef,onReady,onConnected,onLeave,onPacket},
  }
}
