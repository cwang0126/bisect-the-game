import { items, type Kind } from './scenario'
import type { Result } from './model'

export const defaults = { music: 24, effects: 75, voice: 0, vibration: false }
export type Settings = typeof defaults
type Channel = 'music' | 'effects'

export function preferences(raw: string | null): Settings {
  const settings = { ...defaults }
  try {
    const saved = JSON.parse(raw ?? '{}')
    for (const key of ['music', 'effects', 'voice'] as const) {
      const value = saved[key]
      if (Number.isInteger(value) && value >= 0 && value <= 100) settings[key] = value
    }
    settings.vibration = saved.vibration === true
  } catch {
    // Keep defaults if an older save is unreadable.
  }
  return settings
}

// Opening the output device can block the first swipe. Prepare it while loading,
// but do not run the mixer or schedule any audio until a user gesture.
let prepared: AudioContext | undefined

export function prepareAudio() {
  if (prepared || audio || muted || !(settings.music || settings.effects) || !window.AudioContext) return
  try {
    prepared = new AudioContext()
    if (prepared.state === 'running') void prepared.suspend().catch(() => {})
  } catch {
    // Browsers requiring a gesture can retry in unlock().
  }
}

let audio: AudioContext | undefined
let buses: Record<Channel, GainNode> | undefined
let settings = defaults
let muted = false
let musicTimer = 0
let musicBed: { osc: OscillatorNode; gain: GainNode } | undefined
let beat = 0
let speaking = false
let ducked = false
let noise: AudioBuffer | undefined
const active = new Set<AudioScheduledSourceNode>()

function levels() {
  if (!audio || !buses) return
  for (const key of ['music', 'effects'] as const) {
    const level = muted || document.hidden ? 0 : settings[key] / 100
    buses[key].gain.setTargetAtTime(
      level * (key === 'music' && ducked ? 0.18 : 1),
      audio.currentTime,
      0.015,
    )
  }
}

function track(source: AudioScheduledSourceNode) {
  active.add(source)
  source.onended = () => active.delete(source)
}

function play(
  source: AudioScheduledSourceNode,
  input: AudioNode,
  volume: number,
  duration: number,
  delay: number,
  channel: Channel,
) {
  if (!audio || !buses) return
  const t = audio.currentTime + delay
  const envelope = audio.createGain()
  envelope.gain.setValueAtTime(0, t)
  envelope.gain.linearRampToValueAtTime(volume, t + 0.008)
  envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  input.connect(envelope).connect(buses[channel])
  if (channel === 'effects') track(source)
  source.start(t)
  source.stop(t + duration)
}

function tone(
  hz: number,
  end = hz,
  duration = 0.2,
  delay = 0,
  volume = 0.1,
  channel: Channel = 'effects',
) {
  if (!audio || muted || !settings[channel] || document.hidden) return
  const osc = audio.createOscillator()
  const t = audio.currentTime + delay
  osc.type = channel === 'music' ? 'triangle' : 'sine'
  osc.frequency.setValueAtTime(hz, t)
  osc.frequency.exponentialRampToValueAtTime(end, t + duration)
  play(osc, osc, volume, duration, delay, channel)
}

function stopMusicBed() {
  if (!musicBed) return
  try {
    musicBed.osc.stop()
  } catch {
    /* Already stopped. */
  }
  try {
    musicBed.osc.disconnect?.()
    musicBed.gain.disconnect?.()
  } catch {
    /* Optional in minimal test mocks. */
  }
  musicBed = undefined
}

function syncMusic() {
  const enabled = audio && !document.hidden && !muted && settings.music
  if (!enabled) {
    clearInterval(musicTimer)
    musicTimer = 0
    stopMusicBed()
  } else if (!musicTimer) {
    const melody = [
      76, 0, 79, 81, 0, 79, 76, 0, 74, 0, 72, 76, 0, 0, 0, 0, 72, 0, 76, 79, 0, 81, 84, 0, 83, 0, 79, 74,
      0, 0, 0, 0,
    ]
    const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)
    musicTimer = window.setInterval(() => {
      const bass = [48, 45, 41, 43][beat >> 3]
      const padHz = hz(bass + 12)
      // Keep a gentle continuous harmonic bed on the music bus so rest beats never
      // drop to silence and cause Chromium's tab audio indicator to flicker on/off.
      if (audio && buses && !musicBed) {
        const osc = audio.createOscillator()
        const gain = audio.createGain()
        const t = audio.currentTime
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(padHz, t)
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(0.06, t + 0.12)
        osc.connect(gain).connect(buses.music)
        osc.start(t)
        musicBed = { osc, gain }
      } else if (audio && musicBed) {
        const freq = musicBed.osc.frequency
        if (typeof freq.setTargetAtTime === 'function') freq.setTargetAtTime(padHz, audio.currentTime, 0.08)
        else freq.setValueAtTime(padHz, audio.currentTime)
      }
      if (beat % 4 === 0) tone(hz(bass), hz(bass), 1.18, 0, 0.22, 'music')
      if (melody[beat]) tone(hz(melody[beat]), hz(melody[beat]), 0.52, 0, 0.12, 'music')
      beat = (beat + 1) % melody.length
    }, 280)
  }
}

export function unlock() {
  if (!window.AudioContext) return
  if (!audio) {
    try {
      audio = prepared ?? new AudioContext()
      prepared = undefined
    } catch {
      return
    }
    buses = { music: audio.createGain(), effects: audio.createGain() }
    for (const bus of Object.values(buses)) bus.connect(audio.destination)
    noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.35), audio.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    levels()
    syncMusic()
  }
  if (audio.state === 'suspended') void audio.resume().catch(() => {})
}

export function stopCues() {
  for (const source of active) source.stop()
  active.clear()
  if (speaking) window.speechSynthesis.cancel()
  speaking = false
  if (settings.vibration) navigator.vibrate?.(0)
  ducked = false
  levels()
}

export function configure(next: Settings, silent: boolean) {
  if (
    silent ||
    (settings.voice && !next.voice) ||
    (settings.effects && !next.effects) ||
    (settings.vibration && !next.vibration)
  )
    stopCues()
  if (next.voice && !settings.voice) window.speechSynthesis?.getVoices()
  settings = next
  muted = silent
  levels()
  syncMusic()
}

export function disposeFeedback() {
  stopCues()
  clearInterval(musicTimer)
  musicTimer = 0
  stopMusicBed()
  void prepared?.close().catch(() => {})
  prepared = undefined
  void audio?.close().catch(() => {})
  audio = undefined
  buses = undefined
  noise = undefined
}

export function visibilityChanged() {
  if (document.hidden) stopCues()
  levels()
  syncMusic()
}

function speak(text: string) {
  if (!settings.voice || muted || document.hidden || !window.speechSynthesis) return
  const voice = speechSynthesis.getVoices().find((v) => v.localService && /^en[-_]/i.test(v.lang))
  if (!voice) return
  const line = new SpeechSynthesisUtterance(text)
  line.voice = voice
  line.lang = voice.lang
  line.volume = settings.voice / 100
  line.onend = line.onerror = () => {
    speaking = false
  }
  speaking = true
  speechSynthesis.speak(line)
}

export function click() {
  tone(520, 700, 0.1)
}

export function slashSound(kind: Kind) {
  const banana = kind === 'banana'
  const apple = kind === 'apple'
  const carrot = kind === 'carrot'
  const avocado = kind === 'avocado'
  const effectsKey = 'effects' in items[kind] ? String((items[kind] as { effects?: string }).effects ?? '') : ''
  ducked = true
  levels()
  if (settings.vibration && !document.hidden)
    navigator.vibrate?.(banana || effectsKey === 'fabric' ? 12 : carrot ? 18 : avocado ? 22 : 24)
  if (!audio || !noise || muted || !settings.effects || document.hidden) return
  const t = audio.currentTime
  const source = audio.createBufferSource()
  source.buffer = noise
  const filter = audio.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(
    effectsKey === 'air'
      ? 6200
      : effectsKey === 'ceramic' || effectsKey === 'metal'
        ? 4800
        : effectsKey === 'fabric'
          ? 2200
          : carrot
            ? 5600
            : apple
              ? 5200
              : avocado
                ? 3400
                : banana
                  ? 2700
                  : 4200,
    t,
  )
  filter.frequency.exponentialRampToValueAtTime(
    effectsKey === 'air'
      ? 1800
      : effectsKey === 'fabric'
        ? 620
        : banana
          ? 720
          : carrot
            ? 520
            : avocado
              ? 360
              : 390,
    t + 0.25,
  )
  source.connect(filter)
  play(source, filter, banana || effectsKey === 'fabric' ? 0.36 : avocado ? 0.56 : 0.6, 0.32, 0, 'effects')
  tone(
    effectsKey === 'ceramic'
      ? 1680
      : effectsKey === 'metal'
        ? 1920
        : effectsKey === 'fabric'
          ? 480
          : banana
            ? 700
            : carrot
              ? 1120
              : avocado
                ? 620
                : 960,
    effectsKey === 'ceramic' ? 420 : effectsKey === 'metal' ? 680 : avocado ? 115 : 135,
    avocado ? 0.22 : 0.21,
  )
  tone(
    banana ? 310 : carrot ? 240 : avocado ? 190 : 155,
    carrot ? 88 : avocado ? 62 : 58,
    carrot ? 0.18 : avocado ? 0.22 : 0.26,
    banana ? 0.32 : carrot ? 0.36 : avocado ? 0.42 : 0.49,
    carrot ? 0.13 : avocado ? 0.16 : 0.17,
  )
  if (effectsKey === 'air') {
    // Hollow rubber pop + escaping air hiss.
    tone(290, 95, 0.11, 0.02, 0.2)
    const hiss = audio.createBufferSource()
    hiss.buffer = noise
    const high = audio.createBiquadFilter()
    high.type = 'highpass'
    high.frequency.setValueAtTime(3600, t + 0.04)
    hiss.connect(high)
    play(hiss, high, 0.38, 0.24, 0.04, 'effects')
  } else if (effectsKey === 'fizz') {
    // Bottle clink + fizzy splash bubbles.
    tone(1420, 720, 0.09, 0.03, 0.15)
    for (let i = 0; i < 4; i++) tone(620 + i * 170, 1540 + i * 120, 0.06, 0.07 + i * 0.035, 0.06)
  } else if (effectsKey === 'ceramic') {
    // Crisp porcelain ping harmonics.
    tone(2420, 2180, 0.14, 0.025, 0.14)
    tone(3840, 3420, 0.11, 0.04, 0.09)
  } else if (effectsKey === 'fabric') {
    // Soft muffled cloth snip.
    const snip = audio.createBufferSource()
    snip.buffer = noise
    const soft = audio.createBiquadFilter()
    soft.type = 'bandpass'
    soft.frequency.setValueAtTime(1600, t + 0.04)
    snip.connect(soft)
    play(snip, soft, 0.32, 0.08, 0.04, 'effects')
  } else if (effectsKey === 'petal') {
    // Crisp stem snap + soft fluttering chimes.
    tone(2100, 580, 0.06, 0.045, 0.15)
    tone(1480, 920, 0.08, 0.09, 0.07)
  } else if (effectsKey === 'bakery') {
    // Soft crust crackle.
    tone(920, 260, 0.09, 0.04, 0.12)
    tone(1320, 440, 0.06, 0.08, 0.08)
  } else if (effectsKey === 'metal') {
    // Bell-like metallic ring.
    tone(2640, 2580, 0.22, 0.02, 0.13)
    tone(4120, 3980, 0.16, 0.03, 0.08)
  } else if (effectsKey === 'wood') {
    // Hardwood knock.
    tone(560, 190, 0.1, 0.035, 0.19)
    tone(1120, 340, 0.07, 0.055, 0.11)
  } else if (effectsKey === 'rubber') {
    // Elastic squeak + hollow bounce.
    tone(680, 1280, 0.08, 0.03, 0.13)
    tone(320, 120, 0.11, 0.09, 0.14)
  } else if (carrot) {
    // Short high-band noise burst and bright snap transients for a crisp carrot break.
    const snap = audio.createBufferSource()
    snap.buffer = noise
    const crisp = audio.createBiquadFilter()
    crisp.type = 'bandpass'
    crisp.frequency.setValueAtTime(3400, t + 0.055)
    crisp.Q.value = 1.6
    snap.connect(crisp)
    play(snap, crisp, 0.52, 0.055, 0.055, 'effects')
    tone(2600, 680, 0.055, 0.055, 0.16)
    tone(1950, 420, 0.065, 0.085, 0.14)
    tone(310, 120, 0.12, 0.48, 0.09)
  } else if (avocado) {
    // Dense buttery slice with a firm low-mid woody knock through the stone.
    const thump = audio.createBufferSource()
    thump.buffer = noise
    const body = audio.createBiquadFilter()
    body.type = 'bandpass'
    body.frequency.setValueAtTime(1450, t + 0.06)
    body.Q.value = 1.2
    thump.connect(body)
    play(thump, body, 0.44, 0.09, 0.06, 'effects')
    tone(480, 140, 0.095, 0.06, 0.19)
    tone(820, 260, 0.08, 0.09, 0.13)
  } else if (apple) {
    tone(1740, 290, 0.08, 0.07, 0.16)
    tone(2210, 540, 0.07, 0.115, 0.12)
  } else if (!banana) for (let i = 0; i < 5; i++) tone(490 + i * 80, 1250, 0.07, 0.1 + i * 0.032, 0.05)
}

export function scaleCue(stage: number, result: Result) {
  if (stage === 0) {
    ducked = false
    levels()
  }
  // The prototype marked only the two locks and the verdict. Let the
  // existing music carry the readouts without starting a separate rhythm.
  if (stage < 2) return
  const step = stage - 2
  tone(560 + step * 180, 800 + step * 240, 0.22, 0, 0.085)
  if (stage !== 4) return

  const perfect = result.grade === 'PERFECT'
  if (settings.vibration && !document.hidden) navigator.vibrate?.(perfect ? [25, 60, 40] : 15)
  if (perfect) speak('Perfect bisect!')
  else if (result.stars >= 2) speak('So close!')
}
