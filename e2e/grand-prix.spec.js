import {test,expect} from '@playwright/test'
import {grandPrixShareUrl} from '../src/game/shareResult.js'
import {packGhost} from '../src/game/ghost.js'

test('a GP link restores the grid, times and rules. Practice accepts a held accelerator and can be skipped',async({page,baseURL})=>{
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const ghost=packGhost([{x:10,z:55,yaw:1,t:0},{x:20,z:55,yaw:1,t:64}],64)
  const url=grandPrixShareUrl(baseURL+'?source=shortcut-explore',{time:64,difficulty:'easy',rules:'classic',frontRow:true,ghost})
  await page.goto(url)
  await expect(page.getByTestId('start-practice')).toBeEnabled({timeout:60000})
  await expect(page.getByTestId('gp-challenge')).toContainText('BEAT 01:04.00 · EASY · CLASSIC · FRONT ROW')
  await expect(page.getByTestId('difficulty-easy')).toHaveAttribute('aria-checked','true')
  await expect(page.getByTestId('battle-toggle')).toHaveAttribute('aria-pressed','false')
  await expect(page.getByTestId('ghost-toggle')).toHaveAttribute('aria-pressed','true')
  await page.getByTestId('start-practice').click()
  const gas=page.getByTestId('touch-forward')
  await gas.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:22})
  await expect(page.getByTestId('race-time')).toHaveText('00:00.00')
  await expect(page.getByTestId('practice-coach')).toBeVisible({timeout:20000})
  await expect(page.getByTestId('race-board')).toContainText('1/12',{timeout:20000})
  await gas.dispatchEvent('pointercancel',{pointerId:22})
  await expect(page.getByTestId('battle-hud')).toHaveCount(0)
  await page.getByTestId('practice-skip').click()
  await expect(page.getByTestId('race-board')).toContainText('1/3')
  await expect(page.getByTestId('race-board')).toContainText('BEAT 01:04.00')
  await expect(page.getByTestId('race-board')).toContainText('0/12')
  await expect(page.locator('[data-testid=race-minimap] circle')).toHaveCount(7,{timeout:15000})
  await expect(page.getByTestId('practice-coach')).toHaveCount(0)
  expect(await page.evaluate(()=>localStorage.getItem('anik-gp-best'))).toBeNull()
  expect(errors).toEqual([])
})
