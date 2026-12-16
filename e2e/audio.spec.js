import {test,expect} from '@playwright/test'
import {ANNOUNCER_CLIPS} from '../src/game/announcer.js'
import {RIVAL_CHATTER,chatterFile} from '../src/game/chatter.js'

test('all 40 speech recordings decode to audible dialogue',async({page})=>{
  await page.goto('./')
  const files=Object.values(ANNOUNCER_CLIPS)
  for(const id of Object.keys(RIVAL_CHATTER)){
    for(const kind of ['near','bump'])for(const n of [0,1])files.push(chatterFile(id,kind,n))
  }
  const bad=await page.evaluate(async urls=>{
    const ctx=new OfflineAudioContext(1,1,24000)
    const failures=[]
    // Test decoded level, not file size. A full MP3 can contain only silence.
    for(const file of urls){
      const response=await fetch('audio/'+file)
      const audio=await ctx.decodeAudioData(await response.arrayBuffer())
      const samples=audio.getChannelData(0)
      let power=0
      for(const value of samples)power+=value*value
      if(Math.sqrt(power/samples.length)<.012)failures.push(file)
    }
    return failures
  },files)
  expect(bad).toEqual([])
})

test('sound check plays music and both voices, stops cleanly and saves the mix',async({page})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  // Observe the final hardware feed with a silent meter, just for this test.
  await page.addInitScript(()=>{
    const connect=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(dest,...args){
      if(dest===this.context.destination){
        const meter=this.context.createAnalyser()
        meter.fftSize=4096
        connect.call(this,meter)
        window.peak=()=>{
          const data=new Float32Array(meter.fftSize)
          meter.getFloatTimeDomainData(data)
          return Math.max(...data.map(Math.abs))
        }
      }
      return connect.call(this,dest,...args)
    }
  })
  const click=id=>page.getByTestId(id).click()
  const peak=()=>page.evaluate(()=>window.peak?.()||0)
  await page.goto('./')
  await click('home-settings')
  const station=page.getByLabel('Radio station')
  await expect(station).toHaveValue('score')
  for(const name of ['engine','sfx'])await click('pref-'+name)
  await click('sound-check')
  await expect.poll(peak).toBeGreaterThan(.008)
  await click('sound-check')
  await expect.poll(peak).toBeLessThan(.0001)
  await click('pref-music')
  await click('sound-check')
  await expect.poll(peak,{timeout:2100,intervals:[100]}).toBeGreaterThan(.03)
  await expect.poll(peak,{timeout:1800,intervals:[100]}).toBeLessThan(.0001)
  await expect.poll(peak,{timeout:3400,intervals:[100]}).toBeGreaterThan(.03)
  await page.getByLabel('Close settings').click()
  await expect.poll(peak).toBeLessThan(.0001)
  await click('home-settings')
  await click('pref-music')
  await station.selectOption('turbo')
  await page.getByTestId('pref-voiceLevel').fill('59')
  await page.reload()
  await click('home-settings')
  await expect(station).toHaveValue('turbo')
  await expect(page.getByTestId('pref-voiceLevel')).toHaveValue('59')
  expect(errors).toEqual([])
})
