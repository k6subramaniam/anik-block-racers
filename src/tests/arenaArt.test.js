import test from 'node:test'
import assert from 'node:assert/strict'
import {arenaPixels,arenaSurround,rampSupports,TILE_SIZE} from '../showdown/arenaArt.js'
import {makeArena,rampSample} from '../showdown/rules.js'

test('arena pixels are deterministic, distinct, opaque and mipmap-ready',()=>{
  const tiles=['pavers','deck','boost'].map(kind=>{
    const data=arenaPixels(kind)
    assert.equal(data.length,TILE_SIZE*TILE_SIZE*4)
    assert.deepEqual(data,arenaPixels(kind))
    assert.ok(data.every((b,i)=>i%4!==3||b===255))
    assert.ok(new Set(new Uint32Array(data.buffer)).size>=5)
    return data
  })
  assert.notDeepEqual(tiles[0],tiles[1])
  assert.notDeepEqual(tiles[1],tiles[2])
})

for(const code of ['sd1-c12345678','sd2-c12345678','sw1-c12345678']){
  test(code+' keeps the driveable area and chase camera clear of scenery',()=>{
    const arena=makeArena(code),blocks=Object.values(arenaSurround(arena)).flat()
    assert.ok(blocks.length<1600)
    for(const {x,y,z,w,h,d} of blocks){
      assert.ok(w>0&&h>0&&d>0)
      const margin=Math.max(Math.abs(x)-w/2,Math.abs(z)-d/2)-arena.bounds.maxX
      assert.ok(margin>0)
      if(y+h/2>2)assert.ok(margin>12)
    }
  })

  test(code+' ramp steps follow the launch slope in every orientation',()=>{
    for(const ramp of makeArena(code).ramps){
      const steps=rampSupports(ramp)
      assert.ok(steps.length>=4)
      for(const part of steps)for(const corner of [-1,1]){
        const z=part.z+part.d/2*corner
        const sample=rampSample(ramp,{
          x:ramp.x+z*Math.sin(ramp.yaw),
          z:ramp.z+z*Math.cos(ramp.yaw)
        })
        assert.ok(sample.inside)
        assert.ok(part.y+part.h/2<=sample.height)
        if(corner===1)assert.ok(sample.height-part.h<.01)
      }
    }
  })
}
