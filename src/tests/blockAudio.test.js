import test from 'node:test'
import assert from 'node:assert/strict'
import {blockTimbre, fillTread, playBlockImpact, treadParams} from '../game/blockAudio.js'
import {sfxFor} from '../game/sound.js'
import {MATERIALS} from '../build/plot.js'

test('workshop materials have six different voices and removals scatter chips', () => {
  const voices = MATERIALS.map(m => blockTimbre(m.id))
  assert.equal(new Set(voices.map(v => v.pitch)).size, MATERIALS.length)
  for (const {id} of MATERIALS) {
    for (const kind of ['place', 'break', 'invalid']) {
      const tones = [], impacts = []
      playBlockImpact({kind, material:id}, note => tones.push(note), b => impacts.push(b))
      assert.equal(impacts.length, kind === 'break' ? 4 : kind === 'place' ? 1 : 0)
      assert.equal(tones.length > 0, kind !== 'invalid')
      for (const {from, volume, duration, offset = 0} of [...tones, ...impacts]) {
        assert.ok(from > 0 && from < 8000 && volume > 0 && volume < .3)
        assert.ok(offset + duration < 1)
      }
    }
  }
  assert.equal(sfxFor('turbo-pickup'), 'crystal')
})

test('tire texture follows motion and terrain, and fades to silence when parked', () => {
  const slow = treadParams('VOXEL WILDS', 3), fast = treadParams('VOXEL WILDS', 21)
  assert.ok(slow.volume > 0 && slow.volume < fast.volume && fast.volume < .1)
  assert.ok(slow.rate < fast.rate)
  assert.deepEqual(treadParams('VOXEL WILDS', -3), slow)
  assert.ok(treadParams('NEON CITY', 21).cutoff < treadParams('SUNSET OUTPOST', 21).cutoff)
  assert.ok(treadParams('SUNSET OUTPOST', 21).cutoff < fast.cutoff)
  assert.equal(treadParams(null, 21).volume, 0)
  assert.equal(treadParams('VOXEL WILDS', 0).volume, 0)
  const data = new Float32Array(44100)
  fillTread(data, 44100)
  assert.ok(data.every(n => Math.abs(n) <= 1))
  assert.ok(data.some(n => Math.abs(n) > .01))
  assert.ok(data[0] === 0 && data.at(-1) === 0)
})
