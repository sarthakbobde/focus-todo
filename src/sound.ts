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

/** Everything the end-of-session alert needs from a user gesture: unlock audio and ask for notification permission (once).
 *  Called from every way of starting the timer, so no start path (button, task play, shortcut, palette, nudge) ends up silent. */
export function prepareAlerts() {
  unlockAudio()
  try { if (typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission() } catch { /* unsupported */ }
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

// Each alarm is just a list of notes. Keeping that as data makes the sounds easy to test and to add to.
export interface Note { at: number; freq: number; length: number; gain: number; wave: OscillatorType }

export function alarmNotes(kind: string): Note[] {
  switch (kind) {
    case 'chime': // two soft sine notes, a rising fifth
      return [{ at: 0, freq: 659.25, length: 0.9, gain: 0.22, wave: 'sine' }, { at: 0.28, freq: 987.77, length: 1.3, gain: 0.2, wave: 'sine' }]
    case 'bell': // a fundamental plus inharmonic partials, long decay: sounds struck rather than beeped
      return [[1, 0.26], [2.76, 0.12], [5.4, 0.06], [8.93, 0.03]].map(([m, gain]) => ({ at: 0, freq: 523.25 * m, length: 2.2 / Math.sqrt(m), gain, wave: 'sine' as const }))
    case 'marimba': // bright rising arpeggio of short triangle notes
      return [523.25, 659.25, 783.99, 1046.5].map((freq, i) => ({ at: i * 0.16, freq, length: 0.45, gain: 0.26, wave: 'triangle' as const }))
    default: // 'beep': three short beeps
      return [0, 1, 2].map((i) => ({ at: i * 0.35, freq: 880, length: 0.25, gain: 0.25, wave: 'sine' as const }))
  }
}

export function playAlarm(kind = 'beep') {
  if (!ctx) return
  const t0 = ctx.currentTime
  for (const n of alarmNotes(kind)) {
    const osc = ctx.createOscillator(), g = ctx.createGain()
    osc.type = n.wave; osc.frequency.value = n.freq
    g.gain.setValueAtTime(0.0001, t0 + n.at)
    g.gain.exponentialRampToValueAtTime(n.gain, t0 + n.at + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.length)
    osc.connect(g).connect(ctx.destination)
    osc.start(t0 + n.at); osc.stop(t0 + n.at + n.length + 0.05)
  }
}
