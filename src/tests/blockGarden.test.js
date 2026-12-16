import test from 'node:test'
import assert from 'node:assert/strict'
import { gardenParts } from '../game/blockGarden.js'
import { VOXEL_TREE_COLLIDERS, PIXEL_SIZE, pixelTileData, groundPixels } from '../game/voxelStyle.js'
import { nearestRoad, ROAD_WIDTH } from '../game/track.js'

test('both detail levels match the tree colliders and keep the racing line clear', () => {
  const full = gardenParts(), eco = gardenParts(true)
  assert.deepEqual(eco.wood, full.wood)
  assert.equal(full.wood.length, VOXEL_TREE_COLLIDERS.length)
  full.wood.forEach(({x,z,w,d}, i) => {
    const tree = VOXEL_TREE_COLLIDERS[i]
    assert.equal(x, tree.x)
    assert.equal(z, tree.z)
    assert.ok(Math.hypot(w,d)/2 <= tree.radius)
  })
  assert.ok(eco.blooms.length < full.blooms.length)
  for (const p of full.blooms) assert.ok(nearestRoad(p).distance > ROAD_WIDTH/2)
})

test('turf sits flush on each soil terrace', () => {
  const {caps, sides} = gardenParts()
  assert.equal(new Set(caps.map(c => c.y)).size, 2)
  caps.forEach(({y,h},i) => {
    assert.ok(Math.abs(y-h/2 - (sides[i].y+sides[i].h/2)) < 1e-6)
  })
})

test('ground variation is repeatable with an opaque surface and green upper fringe', () => {
  const pixels = groundPixels('grass')
  assert.equal(pixels.length, (4*PIXEL_SIZE)**2*4)
  assert.deepEqual(pixels, groundPixels('grass'))
  assert.ok(pixels.every((v,i) => i%4!==3 || v===255))
  const edge = pixelTileData('grassSide')
  assert.ok(edge[0] > edge[1])
  assert.ok(edge.at(-4) < edge.at(-3))
})
