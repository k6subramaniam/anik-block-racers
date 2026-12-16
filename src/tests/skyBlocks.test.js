import test from 'node:test'
import assert from 'node:assert/strict'
import {skyBlocks,SKY_TINTS} from '../game/skyBlocks.js'

test('clouds are a repeatable, bounded set of stepped blocks above the horizon',()=>{
  const boxes=skyBlocks()
  assert.deepEqual(boxes,skyBlocks())
  assert.ok(boxes.length>0 && boxes.length<=160)
  const quadrants=new Set()
  for(const [x,y,z,w,h,d] of boxes){
    assert.ok(y>h/2 && Math.hypot(x,z)>90)
    assert.ok([w,h,d].every(v=>v>0 && v%4===0))
    quadrants.add([Math.sign(x),Math.sign(z)].join())
  }
  for(const q of ['-1,-1','-1,1','1,-1','1,1'])assert.ok(quadrants.has(q))
})
test('each circuit and the arena have a distinct sky and horizon pair',()=>{
  const palettes=Object.values(SKY_TINTS)
  assert.equal(palettes.length,7)
  assert.equal(new Set(palettes.map(p=>p.join())).size,palettes.length)
  for(const pair of palettes){
    assert.equal(pair.length,2)
    pair.forEach(s=>assert.match(s,/^#[0-9a-f]{6}$/i))
  }
})
