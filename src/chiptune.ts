// A tiny chiptune player in the style of an old handheld: two square-wave voices, a triangle bass and a noise drum.
// All the tunes here are original, written for this app. Notes are synthesised with Web Audio, so there are no files.
// Browsers only allow sound after a click, so music starts from a click (opening the tall grass, the music button...).

type Note = [string, number] // ['E5', 1] = E5 for one step; 'r' is a rest. A step is an eighth note.
interface Track { bpm: number; loop: boolean; lead: Note[]; harmony?: Note[]; bass: Note[]; drums?: string } // drums: 'k' kick, 's' snare, 'h' hat, '.' rest per step

const SEMI: Record<string, number> = { C: -9, 'C#': -8, D: -7, 'D#': -6, E: -5, F: -4, 'F#': -3, G: -2, 'G#': -1, A: 0, 'A#': 1, B: 2 }
export function freq(n: string): number {
  const m = /^([A-G]#?)(\d)$/.exec(n); if (!m) return 0
  return 440 * 2 ** ((SEMI[m[1]] + (Number(m[2]) - 4) * 12) / 12)
}
/** Shorthand: "E5 E5 G5:2 r" → notes (":2" = two steps). */
const seq = (s: string): Note[] => s.trim().split(/\s+/).map((t) => { const [n, d] = t.split(':'); return [n, d ? Number(d) : 1] })
export const stepsOf = (notes: Note[]) => notes.reduce((a, [, d]) => a + d, 0)

// ---- The tunes (original) ----
export const TUNES: Record<string, Track> = {
  // A bright walking theme for the road: C major, a skipping melody over a bouncing bass.
  route: {
    bpm: 132, loop: true,
    lead: seq(`E5 G5 C6:2 B5 G5 A5:2  G5 E5 F5 G5 E5:2 C5:2  D5 E5 F5:2 A5 G5 F5 E5  D5:2 G4:2 r:4
               E5 G5 C6:2 B5 G5 A5:2  G5 E5 F5 G5 A5:2 B5 C6  D6 C6 B5 A5 G5 F5 E5 D5  C5:4 r:4`),
    harmony: seq(`C5:2 E5:2 F5:2 F5:2  E5:2 D5:2 C5:2 G4:2  A4:2 C5:2 D5:2 C5:2  B4:2 B4:2 r:4
                  C5:2 E5:2 F5:2 F5:2  E5:2 D5:2 F5:2 G5:2  F5:2 E5:2 D5:2 B4:2  C5:4 r:4`),
    bass: seq(`C3 G3 C3 G3 F3 C4 F3 C4  C3 G3 C3 G3 A2 E3 A2 E3  D3 A3 D3 A3 F3 C4 F3 C4  G2 D3 G2 D3 G2 B2 D3 G3
               C3 G3 C3 G3 F3 C4 F3 C4  C3 G3 C3 G3 F3 C4 G3 B3  D3 A3 F3 A3 G2 D3 G2 B2  C3 G3 C3 E3 C3:4`),
    drums: 'k.h.s.h.k.h.s.h.k.h.s.h.k.h.shhsk.h.s.h.k.h.s.h.k.h.s.h.k.h.s.h.',
  },
  // A driving battle theme: A minor, fast, with a climbing riff.
  battle: {
    bpm: 168, loop: true,
    lead: seq(`A5 A5 r A5 G5 A5 C6 A5  E5 E5 r E5 D5 E5 G5 E5  F5 F5 r F5 E5 F5 A5 F5  G5:2 B5:2 D6:2 E6:2
               A5 C6 E6 C6 A5 C6 E6 C6  G5 B5 D6 B5 G5 B5 D6 B5  F5 A5 C6 A5 E5 G#5 B5 G#5  A5:4 E6:2 r:2`),
    harmony: seq(`E5:4 C5:4 B4:4 B4:4 C5:4 A4:4 D5:4 E5:4  E5:4 E5:4 D5:4 D5:4 C5:4 B4:4 C5:4 B4:4`),
    bass: seq(`A2 A3 A2 A3 A2 A3 A2 A3  E2 E3 E2 E3 E2 E3 E2 E3  F2 F3 F2 F3 F2 F3 F2 F3  G2 G3 G2 G3 E2 E3 E2 E3
               A2 A3 A2 A3 A2 A3 A2 A3  G2 G3 G2 G3 G2 G3 G2 G3  F2 F3 F2 F3 E2 E3 E2 E3  A2 A3 A2 A3 E2 E3 A2 A2`),
    drums: 'k.hsk.hskkhsk.hsk.hsk.hskkhsk.hs',
  },
  // Jingles (no loop)
  caught: { bpm: 150, loop: false, lead: seq('C5 E5 G5 C6:2 r G5 C6:6'), harmony: seq('E4 G4 C5 E5:2 r E5 E5:6'), bass: seq('C3:2 G3:2 C3:2 r C3:6') },
  escaped: { bpm: 140, loop: false, lead: seq('E5 D#5 D5 C#5 C5:4'), bass: seq('A2:2 G#2:2 G2:4') },
  evolve: { bpm: 120, loop: false, lead: seq('C5 D5 E5 G5 C6 D6 E6 G6:2 r E6 G6 C7:6'), harmony: seq('G4:2 C5:2 E5:2 G5:2 r:2 C6:6'), bass: seq('C3:2 E3:2 G3:2 C4:2 r:2 C3:6'), drums: 'h.h.h.h.k...k...' },
  badge: { bpm: 126, loop: false, lead: seq('G5 G5 G5 E5:2 F5:2 G5:2 C6:6 r:2'), harmony: seq('E5 E5 E5 C5:2 D5:2 E5:2 E5:6 r:2'), bass: seq('C3 C3 C3 C3:2 D3:2 E3:2 C3:6 r:2'), drums: 's.s.s.k.k.k.k.......' },
  appear: { bpm: 200, loop: false, lead: seq('A5 r A5 r A5 r A5 r C6 B5 A5 G#5 A5:4'), bass: seq('A2:4 A2:4 A2:4 E2:4') },
}

// ---- The player ----
const MUSIC_KEY = 'focus-todo-music'
export const musicEnabled = () => { try { return localStorage.getItem(MUSIC_KEY) !== '0' } catch { return true } }
export const setMusicEnabled = (on: boolean) => { try { localStorage.setItem(MUSIC_KEY, on ? '1' : '0') } catch { /* fine */ } if (!on) stopMusic() }

let ctx: AudioContext | null = null, master: GainNode | null = null, timer: number | null = null, playing: string | null = null
let noise: AudioBuffer | null = null
const listeners = new Set<(t: string | null) => void>()
export const onMusicChange = (f: (t: string | null) => void) => { listeners.add(f); return () => { listeners.delete(f) } }
const emit = () => listeners.forEach((f) => f(playing))
export const nowPlaying = () => playing

function audio() {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    if (!master) { master = ctx.createGain(); master.gain.value = 0.07; master.connect(ctx.destination) }
    if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
    return ctx
  } catch { return null }
}

function tone(c: AudioContext, wave: OscillatorType, f: number, t: number, len: number, vol: number) {
  if (!f || !master) return
  const o = c.createOscillator(), g = c.createGain()
  o.type = wave; o.frequency.setValueAtTime(f, t)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.setValueAtTime(vol, t + len * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + len * 0.95)
  o.connect(g).connect(master); o.start(t); o.stop(t + len)
}
function drum(c: AudioContext, kind: string, t: number) {
  if (!master || !noise) return
  if (kind === 'k') { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.1); g.gain.setValueAtTime(0.8, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); o.connect(g).connect(master); o.start(t); o.stop(t + 0.13); return }
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter()
  s.buffer = noise; f.type = kind === 'h' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'h' ? 7000 : 1800
  const len = kind === 'h' ? 0.04 : 0.1
  g.gain.setValueAtTime(kind === 'h' ? 0.25 : 0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + len)
}

/** Schedules one pass of the track from time t; returns its length in seconds. */
function schedule(c: AudioContext, tr: Track, t0: number) {
  const step = 60 / tr.bpm / 2
  const voice = (notes: Note[], wave: OscillatorType, vol: number) => { let t = t0; for (const [n, d] of notes) { if (n !== 'r') tone(c, wave, freq(n), t, d * step, vol); t += d * step } }
  voice(tr.lead, 'square', 0.35); if (tr.harmony) voice(tr.harmony, 'square', 0.16); voice(tr.bass, 'triangle', 0.5)
  const total = Math.max(stepsOf(tr.lead), stepsOf(tr.bass))
  if (tr.drums) for (let i = 0; i < total; i++) { const k = tr.drums[i % tr.drums.length]; if (k !== '.') drum(c, k, t0 + i * step) }
  return total * step
}

/** Plays a tune (a loop keeps going until stopMusic or another tune). Silent when music is switched off. */
export function playMusic(name: keyof typeof TUNES, then?: keyof typeof TUNES) {
  if (!musicEnabled()) return
  stopMusic(false) // drops the old master: notes already scheduled for the previous tune go silent with it
  const c = audio(), tr = TUNES[name]; if (!c || !tr || !master) return
  playing = name; emit()
  let next = c.currentTime + 0.05
  const pump = () => {
    if (!ctx) return
    while (next < ctx.currentTime + 1.2) {
      next += schedule(ctx, tr, next)
      if (!tr.loop) {
        if (timer != null) clearInterval(timer); timer = null
        const wait = (next - ctx.currentTime) * 1000
        window.setTimeout(() => { if (playing === name) { playing = null; emit(); if (then) playMusic(then) } }, wait)
        return
      }
    }
  }
  pump(); if (tr.loop) timer = window.setInterval(pump, 400)
}
/** Stops the music (with a short fade so it never clicks). */
export function stopMusic(fade = true) {
  if (timer != null) { clearInterval(timer); timer = null }
  if (ctx && master && fade) {
    const old = master, t = ctx.currentTime
    old.gain.setValueAtTime(old.gain.value, t); old.gain.linearRampToValueAtTime(0, t + 0.25)
    window.setTimeout(() => old.disconnect(), 300); master = null
  } else if (master) { master.disconnect(); master = null }
  if (playing) { playing = null; emit() }
}
