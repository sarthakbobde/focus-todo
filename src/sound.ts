// Sounds are synthesised with Web Audio, so there are no audio files to ship or cache.
// Browsers only allow audio after a user gesture: call unlockAudio() from a click handler (the Start button).

let ctx: AudioContext | null = null
let noiseNode: AudioBufferSourceNode | null = null
let noiseGain: GainNode | null = null

export function unlockAudio() {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch { /* audio unsupported: the app just stays silent */ }
}

// Pure so it can be unit tested. Output stays within [-1, 1].
export function makeNoise(kind: 'white' | 'brown', length: number, rand: () => number = Math.random): Float32Array {
  const out = new Float32Array(length)
  let last = 0
  for (let i = 0; i < length; i++) {
    const w = rand() * 2 - 1
    if (kind === 'white') out[i] = w * 0.5
    else { last = (last + 0.02 * w) / 1.02; out[i] = last * 3.5 } // brown = integrated white noise, leaky so it can't drift
  }
  return out
}

export function startNoise(kind: 'white' | 'brown', volume = 0.15) {
  if (!ctx || noiseNode) return
  const data = makeNoise(kind, ctx.sampleRate * 4)
  const buf = ctx.createBuffer(1, data.length, ctx.sampleRate)
  buf.copyToChannel(data as Float32Array<ArrayBuffer>, 0)
  noiseNode = ctx.createBufferSource()
  noiseNode.buffer = buf
  noiseNode.loop = true
  noiseGain = ctx.createGain()
  noiseGain.gain.value = volume
  noiseNode.connect(noiseGain).connect(ctx.destination)
  noiseNode.start()
}

export function stopNoise() {
  try { noiseNode?.stop() } catch { /* already stopped */ }
  noiseNode?.disconnect(); noiseGain?.disconnect()
  noiseNode = null; noiseGain = null
}

export function playAlarm() {
  if (!ctx) return
  const t0 = ctx.currentTime
  for (let i = 0; i < 3; i++) { // three short beeps
    const osc = ctx.createOscillator(), g = ctx.createGain()
    osc.frequency.value = 880
    g.gain.setValueAtTime(0.0001, t0 + i * 0.35)
    g.gain.exponentialRampToValueAtTime(0.25, t0 + i * 0.35 + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.35 + 0.25)
    osc.connect(g).connect(ctx.destination)
    osc.start(t0 + i * 0.35); osc.stop(t0 + i * 0.35 + 0.3)
  }
}
