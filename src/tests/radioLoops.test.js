import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareStation } from '../game/radioLoops.js'

function bufferFor(sampleRate, ...channels) {
  return {
    sampleRate, length: channels[0].length, numberOfChannels: channels.length,
    getChannelData: i => channels[i],
  }
}

test('the existing radio loops have a common -18 LUFS playback target and headroom', () => {
  const pcm = bufferFor(48000, new Float32Array(48000))
  const recordings = [
    ['music.mp3', -14.6], ['radio-rock.mp3', -16.9], ['radio-synthwave.mp3', -16.3],
    ['radio-lofi.mp3', -15.6], ['radio-dnb.mp3', -16.3],
  ]
  for (const [file, loudness] of recordings) {
    const { gain } = prepareStation(pcm, { file, loop: { start: .5, end: 1 } })
    assert.ok(gain > 0 && gain <= 1)
    assert.ok(Math.abs(loudness + 20 * Math.log10(gain) + 18) < .1)
  }
})

test('the stereo seam joins the original downbeat at 44.1 and 48 kHz with no lost bars', () => {
  for (const sampleRate of [44100, 48000]) {
    const loop = { start: .257, end: 1.257 }
    const start = Math.round(loop.start * sampleRate), end = start + sampleRate
    const original = Float32Array.from({ length: end + 100 }, (_, i) => i < start + 100 ? .3 : -.4)
    const left = original.slice(), right = original.map(x => x * -.5)
    const pcm = bufferFor(sampleRate, left, right)
    const result = prepareStation(pcm, { file: 'music.mp3', loop })
    assert.equal(result.buffer, pcm)
    assert.equal(Math.round(result.loopStart * sampleRate), start)
    assert.equal(Math.round(result.loopEnd * sampleRate), end)
    const fadeStart = end - Math.round(.048 * sampleRate)
    assert.deepEqual(left.slice(0, fadeStart + 1), original.slice(0, fadeStart + 1))
    assert.deepEqual(left.slice(end), original.slice(end))
    assert.equal(left[end - 1], left[start - 1])
    for (let i = fadeStart + 1; i < end; i++) {
      assert.ok(Math.abs(left[i] - left[i - 1]) < .002)
      assert.equal(right[i], -.5 * left[i])
    }
  }
})

test('matching audio does not swell and silent or truncated clips stay safe', () => {
  for (const value of [0, .875]) {
    const samples = new Float32Array(48000).fill(value)
    const pcm = bufferFor(48000, samples)
    const normal = prepareStation(pcm, { loop: { start: .25, end: .75 } })
    assert.equal(normal.gain, 1)
    assert.ok(samples.every(x => x === value))
    const short = prepareStation(pcm, { loop: { start: 4, end: 10 } })
    assert.equal(short.loopStart, 0)
    assert.equal(short.loopEnd, 1)
  }
})
