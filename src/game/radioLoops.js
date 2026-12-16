// Integrated loudness of the repeating bars, measured with FFmpeg ebur128.
// Calibrate the five known recordings once, without scanning tracks on a phone.
const loopLUFS = {
  'music.mp3': -14.6,
  'radio-synthwave.mp3': -16.3,
  'radio-rock.mp3': -16.9,
  'radio-lofi.mp3': -15.6,
  'radio-dnb.mp3': -16.3,
}
const targetLUFS = -18

// Run once per freshly decoded buffer, before attaching it to a source.
export function prepareStation(buffer, station) {
  const { sampleRate, length } = buffer
  const start = Math.round(station.loop.start * sampleRate)
  const end = Math.round(station.loop.end * sampleRate)
  const gain = 10 ** ((targetLUFS - (loopLUFS[station.file] ?? targetLUFS)) / 20)
  if (!(start >= 0 && end > start && end <= length)) {
    return { buffer, loopStart: 0, loopEnd: length / sampleRate, gain }
  }
  const result = { buffer, loopStart: start / sampleRate, loopEnd: end / sampleRate, gain }

  // Blend the tail into the audio just BEFORE the downbeat. The intro and
  // the beat itself stay untouched and each repetition lasts the same bars.
  const frames = Math.min(Math.round(.048 * sampleRate), start, end - start)
  if (frames < 2) return result
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))
  let energy = 0, overlap = 0
  for (const samples of channels) {
    for (let i = 1; i <= frames; i++) {
      const a = samples[end - i], b = samples[start - i]
      energy += a * a + b * b
      overlap += 2 * a * b
    }
  }
  // Equal power for independent sounds. More linear for matching phrases
  // so a shared bass note doesn't swell. Both ears use the same envelope.
  const similarity = energy ? Math.max(0, overlap / energy) : 0
  for (let i = 0; i < frames; i++) {
    const t = i / (frames - 1)
    const mix = t * t * (3 - 2 * t)
    const power = Math.sqrt(1 - 2 * mix * (1 - mix) * (1 - similarity))
    for (const samples of channels) {
      const tail = end - frames + i
      samples[tail] = ((1 - mix) * samples[tail] + mix * samples[start - frames + i]) / power
    }
  }
  return result
}
