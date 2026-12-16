/** A ghost is a replay of sampled positions. It has no collider, items or effect
 * on standings. Only local race motion and timing are encoded in shared links. */
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle))
const point = p => ({x:p.x, z:p.z, yaw:p.yaw, t:p.elapsed})

export function recordPose(samples, p) {
  if (samples.length >= 5000 || samples.length && p.event !== 'finished' && p.elapsed-samples.at(-1).t < .1) return
  samples.push(point(p))
}

export function ghostAt(trace, t) {
  if (!trace?.length || t < 0 || t > trace.at(-1).t) return null
  let lo = 0, hi = trace.length-1
  while (hi-lo > 1) {
    const mid = (lo+hi)>>1
    if (trace[mid].t < t) lo = mid
    else hi = mid
  }
  const a = trace[lo], b = trace[hi]
  const f = (t-a.t)/(b.t-a.t || 1)
  if (Math.hypot(b.x-a.x,b.z-a.z) > 20) return f < .5 ? a : b
  return {x:a.x+(b.x-a.x)*f, z:a.z+(b.z-a.z)*f, yaw:a.yaw+wrap(b.yaw-a.yaw)*f}
}

// 9 bits per axis at quarter-metre precision, 6 for heading. Bounded to keep
// links short enough even for longer races and avoid unwieldy chat messages.
export function packGhost(samples, duration, limit=340) {
  if (samples.length<2 || samples.at(-1).t<duration-.1 || duration<=0) return ''
  const count = Math.min(limit,Math.ceil(duration*6)+1)
  let output = ''
  for (let i=0; i<count; i++) {
    const {x,z,yaw} = ghostAt(samples, Math.min(samples.at(-1).t,duration*(i/(count-1))))
    const ix = Math.round((x+36)*4), iz = Math.round((z+58)*4)
    if (ix<0 || ix>511 || iz<0 || iz>511) return ''
    const bits = (ix<<15) | (iz<<6) | (Math.round(yaw*32/Math.PI)&63)
    for (let shift=18; shift>=0; shift-=6) output+=alphabet[(bits>>shift)&63]
  }
  return output
}

export function unpackGhost(data, time) {
  if (typeof data!=='string' || data.length<8 || data.length>1360 || data.length%4 || !Number.isFinite(time) || time<=0 || /[^A-Za-z0-9_-]/.test(data)) return []
  const samples = []
  for (let i=0; i<data.length; i+=4) {
    let bits = 0
    for(let k=0; k<4; k++) bits = (bits<<6) | alphabet.indexOf(data[i+k])
    samples.push({x:(bits>>15)/4-36,z:((bits>>6)&511)/4-58,yaw:(bits&63)*Math.PI/32,t:time*i/(data.length-4)})
  }
  return samples
}
