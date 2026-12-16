import { expect, test, vi } from 'vitest'
import {
  configure,
  defaults,
  disposeFeedback,
  preferences,
  prepareAudio,
  scaleCue,
  stopCues,
  unlock,
} from './feedback'
import { score } from './model'

test('invalid settings fall back independently, preserving explicit zero and mute preferences', () => {
  expect(preferences(null)).toEqual(defaults)
  expect(preferences('invalid')).toEqual(defaults)
  expect(preferences('{"music":-1,"voice":101,"effects":0,"vibration":"false"}')).toEqual({
    ...defaults,
    effects: 0,
  })
  expect(preferences('{"music":65,"voice":80,"vibration":true}')).toEqual({
    ...defaults,
    music: 65,
    voice: 80,
    vibration: true,
  })
})

test('only locks and the verdict chirp while the background music keeps playing', () => {
  const start = vi.fn()
  const stop = vi.fn()
  const frequency = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }
  const schedule = vi.fn(() => 7)
  const cancel = vi.spyOn(globalThis, 'clearInterval').mockImplementation(() => {})
  const param = {
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  }
  const opened = vi.fn()
  const resume = vi.fn(async () => {})
  class Context {
    constructor() {
      opened()
    }
    state = 'suspended'
    resume = resume
    currentTime = 1
    sampleRate = 44100
    createGain() {
      return { gain: param, connect: vi.fn() }
    }
    createBuffer(_channels: number, length: number) {
      const data = new Float32Array(length)
      return { getChannelData: () => data }
    }
    createOscillator() {
      return { frequency, connect: (node: unknown) => node, start, stop }
    }
    async close() {}
  }
  vi.stubGlobal('window', { AudioContext: Context, setInterval: schedule })
  vi.stubGlobal('AudioContext', Context)
  vi.stubGlobal('document', { hidden: false })
  try {
    const result = score(10000, 10000)
    configure(defaults, false)
    prepareAudio()
    expect(opened).toHaveBeenCalledTimes(1)
    expect(resume).not.toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()
    unlock()
    expect(opened).toHaveBeenCalledTimes(1)
    expect(resume).toHaveBeenCalledTimes(1)
    expect(schedule).toHaveBeenCalledTimes(1)
    scaleCue(0, result)
    scaleCue(1, result)
    expect(start).not.toHaveBeenCalled()
    scaleCue(2, result)
    scaleCue(3, result)
    scaleCue(4, result)
    expect(start).toHaveBeenCalledTimes(3)
    expect(frequency.setValueAtTime.mock.calls).toEqual([[560, 1], [740, 1], [920, 1]])
    expect(frequency.exponentialRampToValueAtTime.mock.calls).toEqual([
      [800, 1.22],
      [1040, 1.22],
      [1280, 1.22],
    ])
    expect(schedule).toHaveBeenCalledTimes(1)
    expect(cancel).not.toHaveBeenCalledWith(7)
    stopCues()
    expect(stop).toHaveBeenCalledTimes(6)
    expect(stop).toHaveBeenLastCalledWith()
    configure(defaults, true)
    scaleCue(2, result)
    scaleCue(4, result)
    expect(start).toHaveBeenCalledTimes(3)
  } finally {
    disposeFeedback()
    cancel.mockRestore()
    vi.unstubAllGlobals()
  }
})

test('background music maintains a continuous harmonic bed across rest beats and stops cleanly when muted', () => {
  const oscs: Array<{ type: string; started: boolean; stopped: boolean; freq: number }> = []
  let tick: (() => void) | null = null
  const schedule = vi.fn((fn: () => void) => {
    tick = fn
    return 11
  })
  const cancel = vi.spyOn(globalThis, 'clearInterval').mockImplementation(() => {})
  const makeParam = () => ({
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  })
  class Context {
    state = 'running'
    resume = vi.fn(async () => {})
    currentTime = 2
    sampleRate = 44100
    createGain() {
      const node = { gain: makeParam(), connect: vi.fn(() => node), disconnect: vi.fn() }
      return node
    }
    createBuffer(_channels: number, length: number) {
      const data = new Float32Array(length)
      return { getChannelData: () => data }
    }
    createOscillator() {
      const rec = { type: 'sine', started: false, stopped: false, freq: 0 }
      oscs.push(rec)
      const osc = {
        get type() {
          return rec.type
        },
        set type(v: string) {
          rec.type = v
        },
        frequency: {
          setValueAtTime: vi.fn((hz: number) => {
            rec.freq = hz
          }),
          exponentialRampToValueAtTime: vi.fn(),
          setTargetAtTime: vi.fn((hz: number) => {
            rec.freq = hz
          }),
        },
        connect: (node: unknown) => node,
        disconnect: vi.fn(),
        start: vi.fn(() => {
          rec.started = true
        }),
        stop: vi.fn(() => {
          rec.stopped = true
        }),
      }
      return osc
    }
    async close() {}
  }
  vi.stubGlobal('window', { AudioContext: Context, setInterval: schedule })
  vi.stubGlobal('AudioContext', Context)
  vi.stubGlobal('document', { hidden: false })
  try {
    configure(defaults, false)
    unlock()
    expect(tick).toBeTypeOf('function')
    // Run 16 beats (including rest beats 12..15): one continuous triangle bed stays alive without stopping.
    for (let i = 0; i < 16; i++) tick!()
    const bed = oscs[0]
    expect(bed.type).toBe('triangle')
    expect(bed.started).toBe(true)
    expect(bed.stopped).toBe(false)
    expect(oscs.every((o) => o.type === 'triangle')).toBe(true)

    // Stopping cues must never kill the continuous music bed.
    stopCues()
    expect(bed.stopped).toBe(false)

    // Muting must stop the continuous bed immediately so the tab speaker icon clears.
    configure(defaults, true)
    expect(bed.stopped).toBe(true)
  } finally {
    disposeFeedback()
    cancel.mockRestore()
    vi.unstubAllGlobals()
  }
})
