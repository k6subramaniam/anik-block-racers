// The original recordings include fragments of neighbouring lines and stray
// pops. Restrict the scan to their actual takes, in seconds. A new recording
// with a different length gets the ordinary silence detector instead.
// Each row is [original duration, earliest start, latest end, level trim in dB].
// Trims were measured from the Web Audio output so calls with very different
// pauses or timbres sit together at about -17 LUFS.
const TAKES = {
  go:          [.810, .070, .810, 0],
  three:       [.750, 0, .750, -2],
  two:         [.880, 0, .880, -.8],
  one:         [.920, 0, .920, -.7],
  lap:         [3.50, 1, 3.36, 3.6],
  'final-lap': [2.32, 0, 2.32, 0],
  relic:       [2.82, .23, 1.80, -.7],
  finish:      [4.44, .070, 3.08, 1.9],
  smash:       [2.82, 1.82, 2.82, -3],
  checkpoint:  [1.91, 0, 1.91, 4.5],
  discovery:   [2.82, 0, 2.82, -.6],
  turbo:       [2.01, 0, 2.01, .45],
}
const silent = Object.freeze({ offset:0, duration:0, gain:0 })

/** Measure a decoded line once, outside the render loop. Web Audio mixes
 * stereo speech to mono at the input of the tone chain below. */
export function analyzeVoice(buffer, clip='') {
  if (!buffer?.numberOfChannels || !buffer.length || !(buffer.sampleRate>0)) return silent
  const rate = buffer.sampleRate
  const left = buffer.getChannelData(0)
  const right = buffer.numberOfChannels>1 ? buffer.getChannelData(1) : left
  const id = String(clip).split('/').pop().replace(/\.mp3$/i, '')
  const take = TAKES[id]
  const useTake = take && Math.abs(buffer.length/rate-take[0])<.035
  const start = useTake ? Math.round(take[1]*rate) : 0
  const stop = useTake ? Math.min(buffer.length, Math.round(take[2]*rate)) : buffer.length
  const size = Math.max(1, Math.round(rate*.01))
  const energy = new Float32Array(Math.ceil((stop-start)/size))
  let loudest=0, peak=0
  for (let i=0; i<energy.length; i++) {
    const offset=start+i*size, end=Math.min(stop,offset+size)
    let sum=0
    for (let j=offset; j<end; j++) {
      const v=(left[j]+right[j])*.5
      sum+=v*v
      if (v>peak) peak=v
      else if (-v>peak) peak=-v
    }
    energy[i]=sum/(end-offset)
    loudest=Math.max(loudest,energy[i])
  }
  // Never amplify an empty take or a file containing just codec noise.
  if (!(loudest>.00001) || !Number.isFinite(peak)) return silent
  const gate = loudest*.0004 // 34 dB below the strongest 10 ms
  let first=energy.length, last=-1, active=0, power=0
  for (let i=0; i<energy.length; i++) {
    if (energy[i]<gate) continue
    first=Math.min(first,i)
    last=i
    active++
    power+=energy[i]
  }
  if (active<3) return silent
  const offset = Math.max(start/rate,(start+first*size)/rate-.022)
  const end = Math.min(stop/rate,(start+(last+1)*size)/rate+.062)
  const trim = useTake ? 10**(take[3]/20) : 1
  const gain = Math.min(3,trim*Math.min(.96/peak,.108/Math.sqrt(power/active)))
  return {offset, duration:end-offset, gain}
}

// Keep the voice centered, remove rumble and bring consonants forward without
// brightening sibilance. Gentle compression also catches short shouted calls.
export function createVoiceTone(ctx, outputNode) {
  const lowCut = ctx.createBiquadFilter()
  lowCut.type='highpass'
  lowCut.frequency.value=78
  lowCut.Q.value=-3
  lowCut.channelCount=1
  lowCut.channelCountMode='explicit'
  const presence=ctx.createBiquadFilter()
  presence.type='peaking'
  presence.frequency.value=2450
  presence.Q.value=.85
  presence.gain.value=1.8
  const control=ctx.createDynamicsCompressor()
  control.threshold.value=-14
  control.knee.value=8
  control.ratio.value=3
  control.attack.value=.003
  control.release.value=.105
  const trim=ctx.createGain()
  trim.gain.value=.64
  lowCut.connect(presence).connect(control).connect(trim).connect(outputNode)
  return lowCut
}
