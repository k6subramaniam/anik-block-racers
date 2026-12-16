import {test,expect} from '@playwright/test'

test('Home prepares offline play and retains career, controls and an active cup',async({page,context},info)=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('./')
  await expect(page.locator('.ar-cache')).toHaveText('Ready offline',{timeout:45000})
  await page.getByTestId('open-career').click()
  await expect(page.getByRole('dialog')).toContainText('Weekly goals')
  await page.getByLabel('Close career').click()
  await page.getByTestId('home-settings').click()
  for(const k of ['mirror','autoGas','chatter'])await page.getByTestId('pref-'+k).click()
  await expect(page.getByTestId('pref-voice')).toHaveAttribute('aria-pressed','true')
  await page.getByLabel('Close settings').click()
  await page.getByTestId('home-cup').click()
  await page.getByTestId('cup-sprint').click()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByTestId('championship')).toContainText('Rookie Cup')
  await page.screenshot({path:info.outputPath('cup-offline.png')})
  await page.getByTestId('cup-next').click()
  await expect(page.getByTestId('battle-start')).toBeEnabled({timeout:60000})
  await expect(page.getByTestId('battle-game')).toHaveAttribute('data-laps','1')
  await page.getByTestId('battle-start').click()
  await expect(page.getByTestId('battle-game')).toHaveAttribute('data-phase','countdown')
  const pedals=page.locator('.br-controls')
  await expect(pedals).toHaveCSS('flex-direction','row-reverse')
  await expect.poll(async()=>Number(await page.getByTestId('battle-game').getAttribute('data-speed')),{timeout:18000}).toBeGreaterThan(1)
  await page.getByTestId('back-home').click()
  await page.getByRole('button',{name:'HOME',exact:true}).click()
  await expect(page.getByTestId('home-cup')).toContainText('RESUME CUP')
  await page.getByTestId('home-settings').click()
  await expect(page.getByTestId('pref-chatter')).toHaveAttribute('aria-pressed','false')
  await context.setOffline(false)
  expect(errors).toEqual([])
})

test.describe('Loading failures',()=>{
  test.use({serviceWorkers:'block'})
  for(const kind of ['graphics','model'])test('show one recovery panel on a '+kind+' failure',async({page})=>{
    if(kind==='graphics')await page.addInitScript(()=>{
      const original=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type.startsWith('webgl')?null:original.call(this,type,...args)
      }
    })
    else await page.route('**/*.glb',route=>route.abort())
    await page.goto('./?view=world')
    await expect(page.getByRole('alert')).toContainText(kind==='graphics'?'3D graphics unavailable':'Game files unavailable',{timeout:35000})
    await expect(page.getByTestId('start-race')).toHaveCount(0)
    await page.getByRole('button',{name:'Home',exact:true}).click()
    await expect(page.getByTestId('home')).toBeVisible()
  })
})
