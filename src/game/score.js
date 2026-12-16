// "High Road" — an original 32-bar theme in F# minor. All the arrangements
// share a 132 bpm clock. The meadow and the workshop feel half-time.
const step = 60 / 132 / 4
const notes = { C:61, D:62, E:64, F:66, G:68, A:69, B:71, c:73, d:74, e:76, f:78 }
const chords = {
  // Bass, then a spread three-note voicing. The lead supplies extensions.
  F: [30,57,61,64], D: [38,57,61,66], A: [33,56,61,64],
  E: [40,56,59,66], B: [35,57,62,66], C: [37,56,59,64],
}
// Each group is a beat. Lower case goes up an octave, - sustains, . rests.
// The second chorus answers the opening. Bars 17–24 leave space for a
// broken-chord interlude, then the hook opens up into the higher register.
const bars = [
  ['F','F--A .c-- e--c B---'], ['D','A--- --.F .E-- .F--'],
  ['A','E--A .B-- c--B A---'], ['E','G--- .E-- .... E-G-'],
  ['F','F--A .c-- e--c B---'], ['D','A--- .F-- d--c A---'],
  ['B','B--- .A-- F--E D---'], ['E','E--- ---- .... C-E-'],

  ['F','F--A .c-- e--c B---'], ['D','A--- -.c- d--c A---'],
  ['A','E--A .B-- c--B A---'], ['E','B--- --.G .E-- G-A-'],
  ['F','c--- .A-- F--A c---'], ['D','d--- .c-- A--- .F--'],
  ['A','E--A .c-- e--- .c--'], ['E','B--- ---- .... G-A-'],

  ['B','B--- ---- .A-- F---'], ['D','D--- .F-- .... E---'],
  ['F','C--- ---- .E-- F---'], ['C','G--- ---- .... ....'],
  ['B','D--F .A-- B--- ----'], ['D','A--- ---- .F-- .A--'],
  ['A','c--- --.B .A-- .E--'], ['E','G--- .B-- .... E-G-'],

  ['F','F--A .c-- e--c B---'], ['D','A--- .c-- d--c A---'],
  ['A','c--e .f-- e--c B---'], ['E','G--- .B-- .... A-B-'],
  ['F','c--- .A-- F--A c---'], ['D','d--- .c-- A--F D---'],
  ['B','B--A .F-- D--F A---'], ['E','B--- ---- .G-- E---'],
].map(([key, line]) => [chords[key], line.replaceAll(' ', '')])

export function scoreBar(scene, index) {
  const [chord, melody] = bars[index % bars.length]
  const [root, low, mid, high] = chord
  const sprint = scene === 'rush'
  const racing = sprint || scene === 'race'
  const interlude = index % 32 >= 16 && index % 32 < 24 && !sprint
  const driving = racing && !interlude
  const quiet = scene === 'build' || scene === 'pause'
  const gentle = quiet || scene === 'explore'
  const fill = index % 4 === 3
  const events = []
  const play = (at, voice, pitch, length, level) => {
    events.push({ at, voice, pitch, length, level })
  }

  for (const pitch of [low, mid, high]) {
    play(0, 'pad', pitch, 16, driving ? .045 : .058)
  }
  if (driving) {
    const bass = index % 2 ? [0,2,6,8,10,14] : [0,2,5,6,10,12,14]
    for (const at of bass) {
      play(at, 'bass', root + (at === 5 || at === 12 ? 12 : 0), at === 5 ? .85 : 1.8, at % 4 ? .119 : .074)
    }
    for (const at of [0,4,8,12]) play(at,'kick',60,3,.275)
    for (const at of [4,12]) play(at,'snare',60,3,.117)
    for (const at of [2,6,10,14]) play(at,'hat',60,1.3,.05)
    if (sprint || fill) {
      for (const at of [3,7,11,15]) play(at,'hat',60,.55,.032)
      if (fill) play(15,'snare',60,1,.086)
    }
  } else {
    play(0, 'bass', root, 8, .099)
    play(10, 'bass', root + 7, 5, .064)
    if (!quiet) {
      play(0,'kick',60,3,.154)
      if (index % 2) play(10,'kick',60,3,.105)
      play(8,'snare',60,2,.052)
      for (const at of [2,6,10,14]) play(at,'hat',60,.76,.032)
    }
  }

  // Answer the tune with a second, softer player. Turn up the subdivisions
  // for a boost. Keep the same chords when a boost ends mid-phrase.
  const arpeggio = [low, high, mid, low+12, high, mid, low+12, mid]
  arpeggio.forEach((pitch,i) => {
    if (sprint || interlude || (gentle ? i%4===1 : i%2)) {
      play(i*2, 'keys', pitch, driving ? 2.2 : 5, sprint ? .066 : .049)
    }
  })
  for (let at=0; at<16; at++) {
    const pitch = notes[melody[at]]
    if (!pitch || (quiet && at%4) || (gentle && at%2 && index%2)) continue
    let length = 1
    while (melody[at+length] === '-') length++
    const voice = driving ? 'lead' : 'keys'
    play(at, voice, pitch, driving ? length : length+(gentle ? 4 : 2), (at%4 ? .113 : .139) * (sprint ? 1.08 : 1))
  }
  return events.sort((a,b)=>a.at-b.at)
}

// Render short, reusable instruments once per audio context. The note player
// only changes sample pitch and gain; there is no per-frame DSP in JS.
const kits = new WeakMap()
function makeKit(ctx) {
  if (kits.has(ctx)) return kits.get(ctx)
  const kit = {}
  const tau = 2*Math.PI
  const { sin, exp } = Math
  function sample(name, base, duration, wave, loop=false, rate=16000) {
    const stereo = name==='pad' || name==='lead'
    const buf = ctx.createBuffer(stereo ? 2 : 1, Math.ceil(rate*duration), rate)
    for (let channel=0; channel<buf.numberOfChannels; channel++) {
      const data = buf.getChannelData(channel)
      const omega = tau * 440 * 2 ** ((base-69)/12)
      for (let i=0; i<data.length; i++) {
        const t = i/rate
        data[i] = wave(t,omega*t,channel ? 1 : -1) * (loop ? 1 : Math.min(1,(duration-t)*40))
      }
    }
    kit[name] = {buf,base,loop}
  }
  // The looped waves contain whole cycles. Centred fundamentals stay
  // audible in mono, with gently detuned overtones out to the sides.
  sample('pad',57,.5,(t,x,s) =>
    .73*sin(x)+.29*sin(2*x+s*tau*2*t)+.13*sin(3*x-s*tau*2*t)+.065*sin(5*x),true,8000)
  sample('keys',69,1.25,(t,x) =>
    .93*sin(x+.49*exp(-14*t))*exp(-2.1*t) + .39*sin(x*2.002)*exp(-4*t)
      + .22*sin(x*3.99)*exp(-13*t) + .11*sin(x*6.81)*exp(-47*t))
  sample('lead',69,.5,(t,x,s) => {
    const p=x+.06*sin(tau*6*t)
    return .79*sin(p)+.26*sin(2*p+s*tau*2*t)+.155*sin(3*p)+.056*sin(5*p+s*tau*2*t)
  },true)
  sample('bass',45,.1,(t,x) =>
    .84*sin(x)+.54*sin(2*x)+.24*sin(3*x)+.12*sin(4*x),true,8000)
  let seed=51, previous=0
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223|0)/2147483648)
  sample('kick',60,.4,t=>{
    const p=tau*56*t+15*(1-exp(-69*t))
    return (sin(p)+.34*sin(2*p))*exp(-12*t)+.28*noise()*exp(-400*t)
  })
  sample('snare',60,.33,t=>
    .61*sin(tau*192*t+1.5*(1-exp(-140*t)))*exp(-20*t)+noise()*(.48+.38*sin(315*t)**2)*exp(-14*t))
  sample('hat',60,.22,t=>{
    const n=noise(), air=n-previous
    previous=n
    return (.73*air+.19*sin(tau*6900*t))*exp(-26*t)
  })
  kits.set(ctx,kit)
  return kit
}

export function createScore(ctx, output, initialScene='menu') {
  const kit=makeKit(ctx)
  const mix=ctx.createGain(), echo=ctx.createDelay(), wet=ctx.createGain(), shade=ctx.createBiquadFilter()
  mix.gain.value=.84
  mix.connect(output)
  echo.delayTime.value=step*3
  shade.type='lowpass'
  shade.frequency.value=2550
  wet.gain.value=.23
  echo.connect(shade).connect(wet).connect(mix)
  const active=new Set()
  let scene=initialScene, cursor=0, bar=-1, events=[], stopped=false
  const epoch=ctx.currentTime+.026
  function note({voice, pitch, level, length}, at) {
    const {buf,base,loop}=kit[voice]
    const source=ctx.createBufferSource(), env=ctx.createGain()
    const drum=voice==='kick' || voice==='snare' || voice==='hat'
    const attack=voice==='pad' ? .14 : drum ? .001 : .005
    const release=voice==='pad' ? .31 : voice==='keys' ? .26 : .031
    env.gain.value=0
    source.loop=loop
    source.buffer=buf
    source.playbackRate.value=2**((pitch-base)/12)
    const end=at+length*step
    env.gain.setValueAtTime(0,at)
    env.gain.linearRampToValueAtTime(level,at+attack)
    env.gain.linearRampToValueAtTime(level*(voice==='lead' ? .74 : 1),end)
    env.gain.linearRampToValueAtTime(0,end+release)
    source.connect(env).connect(mix)
    if (voice==='keys' || voice==='lead') env.connect(echo)
    source.onended=()=>{active.delete(source);source.disconnect();env.disconnect()}
    active.add(source)
    source.start(at)
    source.stop(end+release+.002)
  }
  function schedule() {
    if (stopped) return
    const now=ctx.currentTime
    // Jump to the next beat subdivision after a stalled frame or tab resume.
    // Never try to play missed notes all at once.
    cursor=Math.max(cursor, Math.ceil((now-epoch)/step))
    while (epoch+cursor*step < now+.29) {
      const index=Math.floor(cursor/16)
      if (index!==bar) {
        events=scoreBar(scene,index)
        bar=index
      }
      const at=cursor%16
      const start=epoch+cursor*step+(at%2 ? .009 : 0)
      for (const event of events) if (event.at===at) note(event,start)
      cursor++
    }
  }
  schedule()
  const timer=setInterval(schedule,55)
  return {
    setScene(next) {
      if (stopped || next===scene) return
      scene=next
      bar=-1
    },
    stop() {
      if (stopped) return
      stopped=true
      clearInterval(timer)
      for (const source of active) source.stop()
      active.clear()
      echo.disconnect()
      shade.disconnect()
      wet.disconnect()
      mix.disconnect()
    }
  }
}
