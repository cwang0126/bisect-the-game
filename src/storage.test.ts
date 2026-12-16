import { describe, expect, test } from 'vitest'
import { defaults } from './feedback'
import { campaign, levelById } from './levels'
import {
  advanceAfterRound,
  beginTurn,
  createMatch,
  createPresetConfig,
  settleRound,
  submitSlice,
} from './match'
import { score } from './model'
import {
  SAVE_KEY,
  chapterStars,
  checkStorageAvailable,
  commitImportedSave,
  emptySave,
  exportSaveEnvelope,
  highestUnlocked,
  isUnlocked,
  loadSave,
  persistSave,
  readPracticeBest,
  recordLevelResult,
  recordPracticeResult,
  resetProgress,
  totalStars,
  updateActiveMatch,
  validateSaveImport,
  writeLegacyBest,
  type StorageLike,
} from './storage'

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data = { ...initial }
  return {
    data,
    getItem: (key) => (Object.hasOwn(data, key) ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value
    },
    removeItem: (key) => {
      delete data[key]
    },
  }
}

describe('solo campaign storage and sequential unlocks', () => {
  test('only level 1-1 starts unlocked and 1 star unlocks the next level sequentially', () => {
    let save = emptySave()
    expect(isUnlocked(save, '1-1')).toBe(true)
    expect(isUnlocked(save, '1-2')).toBe(false)
    expect(isUnlocked(save, '2-1')).toBe(false)
    expect(highestUnlocked(save).id).toBe('1-1')
    expect(totalStars(save)).toBe(0)

    const zero = score(13000, 7000, 20000, 1, 2, 1)
    expect(zero.stars).toBe(0)
    const miss = recordLevelResult(save, levelById('1-1')!, zero)
    save = miss.save
    expect(miss.unlockedNext).toBeNull()
    expect(miss.isNewBest).toBe(true)
    expect(isUnlocked(save, '1-2')).toBe(false)
    expect(save.levels['1-1'].attempts).toBe(1)

    const pass = score(12500, 7500, 20000, 1, 2, 1)
    expect(pass.stars).toBe(1)
    const cleared = recordLevelResult(save, levelById('1-1')!, pass)
    save = cleared.save
    expect(cleared.unlockedNext?.id).toBe('1-2')
    expect(cleared.isNewBest).toBe(true)
    expect(isUnlocked(save, '1-2')).toBe(true)
    expect(isUnlocked(save, '1-3')).toBe(false)
    expect(highestUnlocked(save).id).toBe('1-2')

    const replayLower = recordLevelResult(save, levelById('1-1')!, zero)
    expect(replayLower.isNewBest).toBe(false)
    expect(replayLower.unlockedNext).toBeNull()
    expect(replayLower.save.levels['1-1'].bestPoints).toBe(pass.points)
    expect(replayLower.save.levels['1-1'].bestStars).toBe(1)
    expect(replayLower.save.levels['1-1'].attempts).toBe(3)

    const perfect = score(10000, 10000, 20000, 1, 2, 1)
    const perfOut = recordLevelResult(replayLower.save, levelById('1-1')!, perfect)
    expect(perfOut.isNewBest).toBe(true)
    expect(perfOut.save.levels['1-1']).toMatchObject({
      bestPoints: 100,
      bestStars: 3,
      minDiffCg: 0,
      perfects: 1,
      attempts: 4,
    })
  })

  test('unlocks all 15 levels sequentially to 45 total stars', () => {
    let save = emptySave()
    for (const level of campaign) {
      expect(isUnlocked(save, level.id)).toBe(true)
      const mult =
        level.kind === 'watermelon'
          ? 1
          : level.kind === 'apple'
            ? 1.2
            : level.kind === 'carrot'
              ? 1.5
              : level.kind === 'avocado'
                ? 1.8
                : 2
      const perfect = score(10000, 10000, 20000, mult, 2, level.chapter)
      save = recordLevelResult(save, level, perfect).save
    }
    expect(totalStars(save)).toBe(45)
    expect(chapterStars(save, 1)).toBe(15)
    expect(chapterStars(save, 2)).toBe(15)
    expect(chapterStars(save, 3)).toBe(15)
    expect(highestUnlocked(save).id).toBe('3-5')
  })

  test('migrates legacy chapter 1 records while isolating legacy banana test key', () => {
    const store = memoryStorage({
      best: '94.69',
      'best:apple:42': '110.59',
      'best:banana:42': '99.99',
      'best:banana:v1:42': '185.27',
    })
    const save = loadSave(store)
    expect(save.levels['1-1']).toMatchObject({ bestPoints: 94.69, bestStars: 3 })
    expect(save.levels['1-2']).toMatchObject({ bestPoints: 110.59, bestStars: 3 })
    expect(save.levels['1-5']).toMatchObject({ bestPoints: 185.27, bestStars: 3 })
    expect(isUnlocked(save, '1-2')).toBe(true)
    expect(isUnlocked(save, '1-3')).toBe(true)
    expect(isUnlocked(save, '1-4')).toBe(false)

    const oldOnly = loadSave(memoryStorage({ 'best:banana:42': '99.99' }))
    expect(oldOnly.levels['1-5']).toBeUndefined()
  })

  test('handles persistence, practice records, legacy writes, and corrupted JSON safely', () => {
    const store = memoryStorage()
    expect(checkStorageAvailable(store)).toBe(true)
    expect(checkStorageAvailable(null)).toBe(false)

    let save = emptySave()
    const res = score(10050, 9950, 20000, 1.2, 2, 1)
    save = recordPracticeResult(save, 'apple', 2676017210, res).save
    expect(persistSave(store, save)).toBe(true)
    writeLegacyBest(store, { kind: 'apple', seed: 2676017210, practice: true, levelId: null }, res.points)

    const loaded = loadSave(store)
    expect(readPracticeBest(store, loaded, 'apple', 2676017210)).toBe(res.points)
    expect(store.data['best:apple:2676017210']).toBe(String(res.points))

    const bad = memoryStorage({ [SAVE_KEY]: '{not valid json', best: '80' })
    const recovered = loadSave(bad)
    expect(recovered.levels['1-1']).toMatchObject({ bestPoints: 80, bestStars: 2 })
  })
})

describe('unified match persistence, recovery and JSON export/import (SAVE-01)', () => {
  test('persists active match, masks mid-turn on load, and records match history once', () => {
    const store = memoryStorage()
    const cfg = { ...createPresetConfig('quick', 'en'), rounds: 1, itemPool: ['watermelon' as const] }
    let match = beginTurn(createMatch(cfg, { scheduleSeed: 99 }))
    let save = updateActiveMatch(emptySave(), match)
    persistSave(store, save)

    // Loading mid-turn must force pausedMask = true so reload never leaks or runs unpaused.
    const reloaded = loadSave(store)
    expect(reloaded.activeMatch?.phase).toBe('playing')
    expect(reloaded.activeMatch?.turn.pausedMask).toBe(true)

    // Complete the match and verify matchHistory records once even if updateActiveMatch is called twice.
    const cutA = {
      plane: [1, 0, 0, 0] as [number, number, number, number],
      pose: { position: [0, 0.5, 0] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number] },
      cameraRotation: null,
      view: null,
      result: score(10010, 9990, 20000, 1, 2, 1),
      weights: [10010, 9990],
      inputTimeMs: 900,
      remainingMs: 40000,
    }
    const cutB = {
      ...cutA,
      result: score(10500, 9500, 20000, 1, 2, 1),
      weights: [10500, 9500],
    }
    match = submitSlice(match, cutA)
    match = submitSlice(beginTurn(match), cutB)
    match = advanceAfterRound(settleRound(match))
    expect(match.phase).toBe('summary')

    save = updateActiveMatch(save, match)
    expect(save.matchHistory).toHaveLength(1)
    expect(save.activeMatch?.historyRecorded).toBe(true)
    save = updateActiveMatch(save, save.activeMatch)
    expect(save.matchHistory).toHaveLength(1)
  })

  test('exports and strictly validates JSON imports while preserving original save on invalid input', () => {
    const store = memoryStorage()
    let save = recordLevelResult(emptySave(), levelById('1-1')!, score(10000, 10000, 20000, 1, 2, 1)).save
    save = recordPracticeResult(save, 'carrot', 12345, score(10000, 10000, 20000, 1.5, 2, 1)).save
    const match = beginTurn(createMatch(createPresetConfig('quick', 'zh'), { scheduleSeed: 2026 }))
    save = updateActiveMatch(save, match)

    const prefs = { lang: 'zh' as const, quality: 'high' as const, muted: true, feedback: { ...defaults, music: 10 } }
    const exported = JSON.stringify(exportSaveEnvelope(save, prefs))

    const valid = validateSaveImport(exported)
    expect(valid.ok).toBe(true)
    if (valid.ok) {
      expect(valid.save.levels['1-1'].bestPoints).toBe(100)
      expect(valid.save.practice['carrot:12345']).toBe(150)
      expect(valid.save.activeMatch?.turn.pausedMask).toBe(true)
      expect(valid.preferences).toEqual(prefs)
      expect(commitImportedSave(store, valid.save, valid.preferences)).toBe(true)
      expect(store.data['bisect:lang']).toBe('zh')
      expect(store.data['bisect:quality']).toBe('high')
      expect(store.data.mute).toBe('yes')
      expect(store.data.best).toBe('100')
    }

    // Snapshot store before invalid imports to ensure zero mutation.
    const before = { ...store.data }
    const invalidSamples = [
      '{corrupted',
      JSON.stringify({ app: 'other', version: 2 }),
      JSON.stringify({ app: 'bisect', version: 99 }),
      JSON.stringify({ app: 'bisect', version: 2, contentVersions: { watermelon: 9 } }),
      JSON.stringify({ app: 'bisect', version: 2, levels: { '9-9': { bestPoints: 50, bestStars: 1 } } }),
      JSON.stringify({ app: 'bisect', version: 2, levels: { '1-1': { bestPoints: 999, bestStars: 3 } } }),
      JSON.stringify({ app: 'bisect', version: 2, activeMatch: { version: 1, id: 'bad' } }),
      JSON.stringify({ app: 'bisect', version: 2, preferences: { lang: 'fr', quality: 'auto', muted: false, feedback: defaults } }),
    ]
    for (const sample of invalidSamples) {
      const res = validateSaveImport(sample)
      expect(res.ok).toBe(false)
    }
    expect(store.data).toEqual(before)
  })

  test('resetProgress clears levels, practice, match, history and legacy best keys while keeping preferences', () => {
    const data: Record<string, string> = {
      'bisect:lang': 'en',
      'bisect:quality': 'low',
      mute: 'yes',
      best: '95.12',
      'best:apple:42': '110.5',
      'best:carrot:12345': '140.2',
      'best:banana:v1:42': '185.27',
    }
    const store = {
      getItem: (k: string) => (Object.hasOwn(data, k) ? data[k] : null),
      setItem: (k: string, v: string) => {
        data[k] = v
      },
      removeItem: (k: string) => {
        delete data[k]
      },
      get length() {
        return Object.keys(data).length
      },
      key: (i: number) => Object.keys(data)[i] ?? null,
    }
    let save = recordLevelResult(emptySave(), levelById('1-1')!, score(10000, 10000, 20000, 1, 2, 1)).save
    save = recordPracticeResult(save, 'carrot', 12345, score(10000, 10000, 20000, 1.5, 2, 1)).save
    save = updateActiveMatch(save, beginTurn(createMatch(createPresetConfig('quick', 'en'), { scheduleSeed: 7 })))
    persistSave(store, save)

    const { save: cleared, persisted } = resetProgress(store)
    expect(persisted).toBe(true)
    expect(cleared.levels).toEqual({})
    expect(cleared.practice).toEqual({})
    expect(cleared.activeMatch).toBeNull()
    expect(cleared.matchHistory).toEqual([])
    expect(data.best).toBeUndefined()
    expect(data['best:apple:42']).toBeUndefined()
    expect(data['best:carrot:12345']).toBeUndefined()
    expect(data['best:banana:v1:42']).toBeUndefined()
    // Preferences must remain untouched.
    expect(data['bisect:lang']).toBe('en')
    expect(data['bisect:quality']).toBe('low')
    expect(data.mute).toBe('yes')
    // Reloading must stay clean with only 1-1 unlocked.
    const reloaded = loadSave(store)
    expect(reloaded.levels).toEqual({})
    expect(isUnlocked(reloaded, '1-1')).toBe(true)
    expect(isUnlocked(reloaded, '1-2')).toBe(false)
  })
})
