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

// ---- fight sound effects (the arena). Synthesised too: a few swept tones per effect, no audio files. ----
export type Sfx = 'slash' | 'hit' | 'bigHit' | 'arrow' | 'magic' | 'victory' | 'boss'
export interface Tone { at: number; from: number; to: number; length: number; gain: number; wave: OscillatorType }

/** The tones of one effect. Pure, so it can be unit tested. */
export function sfxTones(kind: Sfx): Tone[] {
  switch (kind) {
    case 'slash': return [{ at: 0, from: 1800, to: 500, length: 0.12, gain: 0.07, wave: 'sawtooth' }]
    case 'hit': return [{ at: 0.04, from: 220, to: 60, length: 0.16, gain: 0.3, wave: 'square' }, { at: 0.04, from: 900, to: 200, length: 0.07, gain: 0.12, wave: 'sawtooth' }]
    case 'bigHit': return [{ at: 0.04, from: 160, to: 40, length: 0.3, gain: 0.38, wave: 'square' }, { at: 0.04, from: 700, to: 120, length: 0.14, gain: 0.16, wave: 'sawtooth' }, { at: 0.1, from: 90, to: 35, length: 0.35, gain: 0.3, wave: 'sine' }]
    case 'arrow': return [{ at: 0, from: 1200, to: 500, length: 0.2, gain: 0.08, wave: 'triangle' }, { at: 0.2, from: 260, to: 90, length: 0.1, gain: 0.25, wave: 'square' }]
    case 'magic': return [{ at: 0, from: 500, to: 1900, length: 0.22, gain: 0.1, wave: 'sine' }, { at: 0.04, from: 750, to: 2400, length: 0.2, gain: 0.07, wave: 'triangle' }, { at: 0.24, from: 300, to: 80, length: 0.14, gain: 0.25, wave: 'square' }]
    case 'victory': return [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].map((f, i) => ({ at: i * 0.12, from: f, to: f, length: i === 5 ? 0.6 : 0.2, gain: 0.2, wave: 'triangle' as const }))
    case 'boss': return [{ at: 0, from: 90, to: 45, length: 0.6, gain: 0.3, wave: 'sawtooth' }, { at: 0.15, from: 70, to: 35, length: 0.6, gain: 0.25, wave: 'square' }]
  }
}

const SFX_KEY = 'focus-todo-fight-sound' // per-device: some people want the alarm but not the fight noises
export const sfxEnabled = () => { try { return localStorage.getItem(SFX_KEY) !== '0' } catch { return true } }
export const setSfxEnabled = (on: boolean) => { try { localStorage.setItem(SFX_KEY, on ? '1' : '0') } catch { /* ignore */ } }

/** Plays an effect. Silent until audio was unlocked by a user gesture (starting the timer does that), and when switched off. */
export function playSfx(kind: Sfx) {
  if (!ctx || !sfxEnabled() || ctx.state !== 'running') return
  const t0 = ctx.currentTime
  for (const n of sfxTones(kind)) {
    const osc = ctx.createOscillator(), g = ctx.createGain()
    osc.type = n.wave
    osc.frequency.setValueAtTime(n.from, t0 + n.at); osc.frequency.exponentialRampToValueAtTime(Math.max(1, n.to), t0 + n.at + n.length)
    g.gain.setValueAtTime(0.0001, t0 + n.at); g.gain.exponentialRampToValueAtTime(n.gain, t0 + n.at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.length)
    osc.connect(g).connect(ctx.destination); osc.start(t0 + n.at); osc.stop(t0 + n.at + n.length + 0.05)
  }
}
