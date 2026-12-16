import {expect, test} from '@playwright/test'

// Two tabs, real game and UI. Only the transport is simulated so CI does not
// rely on public relays, STUN, or a particular machine's network interfaces.
function localPeer() {
  window.RTCPeerConnection = class {
    constructor(){
      this.iceGatheringState='complete'
      this.link=new BroadcastChannel('anik-test-pair')
      this.channel={
        readyState:'connecting',
        send:data=>this.link.postMessage({data}),
        close:()=>this.link.postMessage({bye:true}),
      }
      this.link.onmessage=({data})=>{
        if(data.open)this.open()
        else if(data.bye)this.channel.onclose?.()
        else this.channel.onmessage?.({data:data.data})
      }
    }
    createDataChannel(){return this.channel}
    createOffer(){return {type:'offer',sdp:'v=0\r\n'}}
    createAnswer(){return {type:'answer',sdp:'v=0\r\n'}}
    setLocalDescription(description){this.localDescription=description}
    setRemoteDescription({type}){
      if(type==='offer')this.ondatachannel({channel:this.channel})
      else {this.link.postMessage({open:true});this.open()}
    }
    open(){this.channel.readyState='open';this.channel.onopen?.()}
    close(){this.link.close()}
  }
}

test('both private racers share setup, controls, pause, resume and disconnect',async({context,page:host})=>{
  const guest=await context.newPage()
  const errors=[]
  await Promise.all([host,guest].map(async page=>{
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(localPeer)
    await page.goto('./?view=battle&invite=1')
    await page.locator('.studio-room-help summary').click()
    await page.getByTestId('studio-manual-fallback').click()
  }))
  await host.getByText('CREATE PRIVATE RACE').click()
  await guest.getByText('JOIN A FRIEND').click()
  await guest.getByTestId('studio-pair-input').fill(await host.getByTestId('studio-offer-code').inputValue())
  await guest.getByText('CREATE REPLY',{exact:true}).click()
  await host.getByTestId('studio-pair-input').fill(await guest.getByTestId('studio-offer-code').inputValue())
  await host.getByText('ACCEPT REPLY',{exact:true}).click()
  await expect(guest.getByTestId('battle-game')).toHaveAttribute('data-role','guest',{timeout:30000})
  await expect(host.getByTestId('battle-game')).toHaveAttribute('data-role','host')
  await expect(host.getByTestId('battle-start')).toBeEnabled({timeout:60000})
  await host.getByTestId('battle-laps').selectOption('1')
  await host.getByTestId('battle-weather-select').selectOption('snow')
  await expect(guest.getByTestId('battle-weather-select')).toHaveValue('snow')
  await expect(guest.getByTestId('battle-laps')).toHaveValue('1')
  await expect(guest.getByTestId('battle-laps')).toBeDisabled()
  await host.getByTestId('battle-start').click()
  await expect(guest.getByTestId('battle-game')).toHaveAttribute('data-phase','countdown')
  await guest.getByTestId('battle-forward').dispatchEvent('pointerdown',{pointerType:'touch',pointerId:57})
  await expect(guest.getByTestId('battle-game')).toHaveAttribute('data-phase','racing',{timeout:15000})
  await expect.poll(async()=>Number(await guest.getByTestId('battle-game').getAttribute('data-speed')),{timeout:15000}).toBeGreaterThan(0)
  await guest.keyboard.press('q')
  await expect(guest.getByTestId('battle-mine')).toBeDisabled({timeout:9000})
  await expect(host.getByTestId('battle-mine')).toBeEnabled()
  await guest.getByTestId('battle-pause').click()
  await expect(host.getByTestId('battle-game')).toHaveAttribute('data-phase','paused')
  await guest.getByTestId('battle-resume').click()
  await expect(host.getByTestId('friend-status')).toContainText('ready to resume')
  await host.getByTestId('battle-resume').click()
  await expect(guest.getByTestId('battle-game')).toHaveAttribute('data-phase','racing',{timeout:12000})
  await guest.getByTestId('battle-pause').click()
  await guest.getByRole('button',{name:'LEAVE ROOM'}).click()
  await expect(host.getByTestId('battle-game')).toHaveAttribute('data-phase','paused')
  await expect(host.getByTestId('friend-status')).toContainText('Connection lost')
  await host.getByRole('button',{name:'LEAVE ROOM'}).click()
  await expect(host.getByTestId('battle-game')).toHaveAttribute('data-role','solo')
  await guest.close()
  expect(errors).toEqual([])
})
