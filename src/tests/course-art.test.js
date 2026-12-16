import test from 'node:test'
import assert from 'node:assert/strict'
import {coursePixels,gateBlocks} from '../game/courseArt.js'
import {ROAD_WIDTH} from '../game/track.js'
import {BATTLE_TRACKS,battleTrack} from '../battle/tracks.js'

test('pavers and pickup faces are deterministic, opaque, distinct and mip-safe',()=>{
  const images=new Set()
  for(const kind of ['pavers','bonus','coin','turbo']){
    const pixels=coursePixels(kind)
    const size=kind==='pavers'?64:16
    assert.equal(pixels.length,size*size*4)
    assert.deepEqual(pixels,coursePixels(kind))
    for(let i=3;i<pixels.length;i+=4) assert.equal(pixels[i],255)
    assert.ok(new Set(pixels).size>=4)
    images.add(Buffer.from(pixels).toString('base64'))
  }
  assert.equal(images.size,4)
})

test('lantern gates leave every racing lane clear for drivers and the chase camera',()=>{
  const widths=[ROAD_WIDTH,...BATTLE_TRACKS.map(t=>battleTrack(t.id).width)]
  for(const width of widths)for(const finish of [false,true]){
    const parts=gateBlocks(width,'#ff9955',finish)
    assert.equal(parts.filter(p=>p.color==='#ffdf74').length,2)
    assert.equal(parts.some(p=>p.color==='#fbffe5'),finish)
    for(const p of parts){
      assert.ok([p.x,p.y,p.w,p.h,p.d].every(Number.isFinite))
      assert.ok(p.w>0&&p.h>0&&p.d>0)
      if(Math.abs(p.x)-p.w/2<width/2)assert.ok(p.y-p.h/2>4)
      if(Math.abs(p.x)-p.w/2<width/2-1)assert.ok(p.y-p.h/2>6.1)
    }
  }
})
