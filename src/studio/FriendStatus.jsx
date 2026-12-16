import React from 'react'
import './friendRace.css'

export function FriendLobby({room}) {
  const {guest,peerConnected,guestReady,leave} = room
  const status = !peerConnected ? 'WAITING FOR FRIEND' : !guest && !guestReady ? 'LOADING FRIEND’S KART' : '2 / 2 CONNECTED'
  const hint = guest ? 'Your host picks the course and starts the race.' :
    !peerConnected ? 'Open your room to share the link.' : 'Pick a course and start when you’re both ready.'
  return <div className={'br-room'+(peerConnected?' ready':'')} data-testid="battle-multiplayer-status">
    <div role="status">
      <strong>{guest?'GUEST':'HOST'} · {status}</strong>
      <small>{hint} Both karts have equal upgrades.</small>
    </div>
    <button onClick={leave} data-testid="battle-leave-room">LEAVE ROOM</button>
  </div>
}

export function FriendStatus({room}) {
  const {peerConnected,awaitingFinish,requested,guest} = room
  const message = !peerConnected ? 'Connection lost. Keep this room open to reconnect or leave to race solo.' :
    awaitingFinish ? 'Sending results to your friend…' :
    requested==='rematch' ? (guest?'Rematch requested. Waiting for host.':'Your friend wants a rematch!') :
    requested==='resume-request' ? (guest?'Ready to resume. Waiting for host.':'Your friend is ready to resume.') :
    guest ? 'Your host controls the race.' : ''
  return message ? <p role="status" className="br-peer-update" data-testid="friend-status">{message}</p> : null
}
