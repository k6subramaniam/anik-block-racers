import test from 'node:test'
import assert from 'node:assert/strict'
import {KITS} from '../progress/profile.js'
import {kartBlocks,chipPalette,chipCount} from '../progress/kartBlocks.js'

test('vehicle trim stays inside the kart outline and keeps all garage colours',()=>{
  for(const body of KITS.body)for(const finish of KITS.finish)for(const wheels of KITS.wheels)for(const suit of KITS.suit){
    const kit={paint:'#b055ff',body:body.id,finish:finish.id,wheels:wheels.id,suit:suit.id}
    const parts=kartBlocks(kit)
    const cubes=[...parts.body,...parts.driver]
    assert.ok(cubes.length<120)
    assert.ok(parts.body.some(b=>b[6]===kit.paint))
    assert.ok(parts.driver.some(b=>b[6]===(suit.color||kit.paint)))
    if(wheels.color)assert.ok(parts.body.some(b=>b[6]===wheels.color))
    for(const [x,y,z,w,h,d,color] of cubes){
      assert.ok(Math.abs(x)+w/2<=1.32&&Math.abs(z)+d/2<=1.63)
      assert.ok(y-h/2>=0&&y+h/2<2.3)
      assert.ok(w>0&&h>0&&d>0)
      assert.match(color,/^#[0-9a-f]{6}$/i)
    }
  }
})

test('gravel pieces respect motion preferences, terrain, air time and turbo',()=>{
  const kart={speed:13}
  const count=(patch={},turn=0,reduced=false)=>chipCount({...kart,...patch},turn,reduced)
  assert.equal(count({},1,true),0)
  for(const patch of [{speed:0},{air:{lift:1}},{grounded:false},{respawn:1},{finished:true},{inWater:true}])assert.equal(count(patch),0)
  assert.ok(count()>0)
  assert.ok(count({},.7)>count())
  assert.equal(count({boostTimer:1}),8)
  assert.equal(count({turbo:1}),8)
  const palettes=['CRYSTAL RIDGE','SUNSET CANYON','NEON CITY','PORTAL GROVE'].map(zoneName=>chipPalette({zoneName}))
  assert.equal(new Set(palettes).size,4)
  assert.equal(chipPalette({boostTimer:1}),chipPalette({turbo:1}))
})
