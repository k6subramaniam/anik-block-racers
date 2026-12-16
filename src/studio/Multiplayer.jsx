import React,{useEffect,useRef,useState} from 'react'
import {createAutoRoom} from './roomTransport.js'
import {createInviteUrl,inviteFromUrl,newRoomId,validRoomId} from './rooms.js'
import ManualMultiplayer from './ManualMultiplayer.jsx'

const statusLabel={
 waiting:'Keep this screen open while the other racer connects.',
 'peer-found':'Friend found — securing the game connection…',
 connected:'Friend connected! Return to the lobby and start racing.',
 disconnected:'Friend disconnected. Keep this room open for them to reconnect.',
 'connection-error':'Connection failed. Try another network or use advanced pairing below.',
 'room-full':'This room already has two racers. Ask for another invitation.',
 closed:'The room has been closed.',
}
export default function Multiplayer({networkRef,onConnected,onPacket,onClose,onReady,onLeave,autoInvite}){
 const active=networkRef.current&&!networkRef.current.closed?networkRef.current:null
 const [role,setRole]=useState(active?.role||''),[secret,setSecret]=useState(active?.roomId||''),[stage,setStage]=useState(active?'room':autoInvite?'connecting':'choose')
 const [status,setStatus]=useState(active?.connected?'connected':active?'waiting':''),[manual,setManual]=useState(false),[paste,setPaste]=useState(''),[busy,setBusy]=useState(false)
 const [slow,setSlow]=useState(false)
 const controller=useRef(active),started=useRef(false),cancelled=useRef(false),callbacks=useRef({onConnected,onPacket,onReady,onLeave})
 callbacks.current={onConnected,onPacket,onReady,onLeave}
 useEffect(()=>()=>{cancelled.current=true},[])
 useEffect(()=>{
  setSlow(false)
  if(stage!=='room'||active?.connected||status==='room-full')return
  const timer=setTimeout(()=>setSlow(true),15000)
  return()=>clearTimeout(timer)
 },[stage,status,active?.connected])
 const update=s=>{
  if(!cancelled.current)setStatus(s)
  if(s==='connected'&&controller.current)callbacks.current.onConnected(controller.current)
  if(s==='disconnected')callbacks.current.onLeave?.('disconnected')
 }
 const open=async(nextRole,code)=>{
  if(busy||controller.current&&!controller.current.closed)return
  setBusy(true);setRole(nextRole);setSecret(code);setStage('connecting');setStatus('Opening your private race room…')
  try{
   const conn=await createAutoRoom(nextRole,code,packet=>callbacks.current.onPacket(packet),update)
   if(cancelled.current){conn.close();return}
   controller.current=conn;networkRef.current=conn
   callbacks.current.onReady?.(conn)
   setStage('room');setStatus(conn.connected?'connected':'waiting')
  }catch(error){if(!cancelled.current){setStatus(error.message||'Unable to create the room');setStage('choose')}}
  finally{if(!cancelled.current)setBusy(false)}
 }
 useEffect(()=>{
  if(started.current||!autoInvite||!validRoomId(autoInvite)||controller.current)return
  started.current=true;void open('guest',autoInvite)
 // Start auto-joining only once for a freshly opened invitation.
 },[])
 const create=()=>{try{void open('host',newRoomId())}catch(error){setStatus(error.message)}}
 const link=secret&&validRoomId(secret)?createInviteUrl(location.href,secret):''
 const copy=async()=>{
  try{await navigator.clipboard.writeText(link);setStatus('Invitation copied. Send it through WhatsApp, Messages, or email.')}
  catch{setStatus('Select the invitation link and copy it manually.')}
 }
 const share=async()=>{
  if(!link)return
  if(navigator.share){
   try{await navigator.share({title:'Race me in ANIK Block Racers',text:'Join my private 2-player race — just tap the link!',url:link});setStatus('Invitation shared. Waiting for your friend.');return}
   catch(error){if(error?.name==='AbortError')return}
  }
  await copy()
 }
 const joinPaste=()=>{
  const code=inviteFromUrl(paste.trim())
  if(!code){setStatus('Paste the complete ANIK Battle Race invitation link.');return}
  try{history.replaceState(history.state,'',createInviteUrl(location.href,code))}catch{}
  void open('guest',code)
 }
 const leave=()=>{
  controller.current?.close();if(networkRef.current===controller.current)networkRef.current=null
  controller.current=null;setRole('');setSecret('');setStage('choose');setStatus('Room closed.');callbacks.current.onLeave?.('left')
  if(location.hash.startsWith('#race='))try{const u=new URL(location.href);u.hash='';history.replaceState(history.state,'',u)}catch{}
 }
 if(manual)return <ManualMultiplayer networkRef={networkRef} onConnected={onConnected} onPacket={onPacket} onClose={()=>setManual(false)}/>
 return <div className="studio-overlay"><section className="studio-panel studio-multiplayer" role="dialog" aria-modal="true" aria-label="Play with friends">
  <div className="studio-top"><div><small>PRIVATE RACE · 2 PLAYERS</small><h2>RACE A FRIEND</h2></div><button onClick={onClose} aria-label="Close multiplayer">✕</button></div>
  <p>Race a friend and two AI rivals with equal kart upgrades. The host picks the track, weather and laps.</p>
  {stage==='choose'&&<>
    <div className="studio-room-actions"><button className="studio-primary" data-testid="studio-create-room" onClick={create} disabled={busy}>＋ CREATE RACE ROOM</button><button data-testid="studio-join-room" onClick={()=>{setStage('paste');setStatus('')}}>JOIN WITH AN INVITE</button></div>
    <small>Share the link privately. Both players need an internet connection.</small>
  </>}
  {stage==='paste'&&<div className="studio-room-paste"><label htmlFor="studio-join-link">FRIEND'S GAME LINK</label><input type="text" id="studio-join-link" data-testid="studio-join-link" value={paste} onChange={e=>setPaste(e.target.value.slice(0,2048))} placeholder="https://k6subramaniam.github.io/anik-block-racers/?view=battle#race=…"/><div className="studio-buttons"><button className="studio-primary" onClick={joinPaste} disabled={!paste.trim()}>JOIN RACE</button><button onClick={()=>setStage('choose')}>BACK</button></div></div>}
  {stage==='connecting'&&<div className="studio-room-wait"><div className="studio-pulse" aria-hidden="true">◎</div><strong>CONNECTING TO PRIVATE RACE…</strong><small>No invitation codes or accounts needed.</small></div>}
  {stage==='room'&&<div className="studio-room-card" data-testid="studio-room-lobby">
   <div className="studio-room-ready"><span className={active?.connected?'studio-online':'studio-searching'} aria-hidden="true">●</span><strong>{active?.connected?'2 / 2 RACERS CONNECTED':status==='room-full'?'ROOM IS FULL':role==='host'?'ROOM READY · 1 / 2 RACERS':'FINDING YOUR FRIEND…'}</strong></div>
   {!secret?<p>Paired manually. Stay in this room to keep racing together.</p>:role==='host'?<>
    <p>Send the link to your friend. When both karts are ready, tap <b>Start Battle Race</b> in the lobby.</p>
    <label htmlFor="studio-room-url">INVITATION LINK</label>
    <input id="studio-room-url" type="text" data-testid="studio-room-link" value={link} readOnly onFocus={e=>e.target.select()}/>
    <div className="studio-room-actions"><button className="studio-primary" data-testid="studio-share-room" onClick={share}>↗ SHARE INVITE</button><button data-testid="studio-copy-room" onClick={copy}>COPY LINK</button></div>
   </>:<p>Keep this page open. Your host will start the race once both karts are ready.</p>}
   {active?.connected&&<button className="studio-primary studio-room-start" onClick={onClose}>{role==='host'?'BACK TO LOBBY · START THE RACE':'BACK TO LOBBY · WAIT FOR HOST'}</button>}
   <button className="studio-room-leave" data-testid="studio-leave-room" onClick={leave}>LEAVE PRIVATE ROOM</button>
  </div>}
  <div className="studio-status" role="status" data-testid="studio-room-status">{statusLabel[status]||status||'Choose how to race together.'}</div>
  {slow&&<p role="status">Still waiting? Check that both players opened the same invite. Try a different Wi-Fi network or the manual pairing option below.</p>}
  <details className="studio-room-help"><summary>Having trouble connecting?</summary><p>Both devices need an internet connection and compatible WebRTC networking. Public discovery relays may be temporarily unavailable, and some mobile networks require a TURN relay. You can try another Wi-Fi network or the manual backup method.</p><button data-testid="studio-manual-fallback" disabled={busy} onClick={()=>{if(controller.current)leave();setManual(true)}}>ADVANCED · MANUAL PAIRING</button></details>
  <small>Anyone with this link can join an empty spot. Only share it with your friend.</small>
 </section></div>
}
