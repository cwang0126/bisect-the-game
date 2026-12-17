import { describe, expect, test } from 'vitest'
import { Plane, Vector3 as V } from 'three'
import {
  campaign,
  chapters,
  firstLevelOfKind,
  levelById,
  levelsInChapter,
  nextLevel,
} from './levels'
import { classicKinds, items, levelScenario, parseRoute, practiceScenario, routeUrl } from './scenario'
import { thresholds } from './model'
import { watermelon } from './items/watermelon'
import { appleParameters } from './items/apple'
import { carrotParameters } from './items/carrot'
import { avocadoParameters } from './items/avocado'
import { bananaParameters } from './items/banana'
import { generate } from './geometry/specimen'
import { prepare } from './geometry/solid'
import { score } from './model'

describe('15-level solo campaign configuration', () => {
  test('chapters and 15 levels match game design rules', () => {
    expect(chapters.map((c) => c.id)).toEqual([1, 2, 3])
    expect(campaign).toHaveLength(15)
    expect(campaign.map((l) => l.id)).toEqual([
      '1-1', '1-2', '1-3', '1-4', '1-5',
      '2-1', '2-2', '2-3', '2-4', '2-5',
      '3-1', '3-2', '3-3', '3-4', '3-5',
    ])
    for (const ch of [1, 2, 3] as const) {
      expect(levelsInChapter(ch).map((l) => l.kind)).toEqual([...classicKinds])
    }
    expect(campaign.map((l) => l.timeLimit)).toEqual([
      null, null, null, null, null,
      null, null, null, null, null,
      30, 30, 25, 30, 20,
    ])
    expect(campaign.map((l) => l.toolLimit)).toEqual([
      Infinity, Infinity, Infinity, Infinity, Infinity,
      3, 3, 2, 2, 1,
      1, 1, 0, 1, 0,
    ])
    expect(campaign.map((l) => thresholds(items[l.kind].difficulty, l.chapter)[0])).toEqual([
      35, 42, 52.5, 63, 70,
      55, 66, 82.5, 99, 110,
      70, 84, 105, 126, 140,
    ])
    expect(nextLevel('1-1')?.id).toBe('1-2')
    expect(nextLevel('1-5')?.id).toBe('2-1')
    expect(nextLevel('3-5')).toBeNull()
    expect(levelById('2-4')?.kind).toBe('avocado')
    expect(firstLevelOfKind('banana')?.id).toBe('1-5')
    expect(firstLevelOfKind('soccer-ball')).toBeNull()
  })

  test('chapter 2 and 3 seeds do not collide with chapter 1 or regression practice seeds', () => {
    const reserved = new Set([42, 2026, 2676017210, 1874783856, 3846089650, 30346])
    const seen = new Set<number>()
    for (const level of campaign) {
      expect(level.seed >>> 0).toBe(level.seed)
      if (level.chapter === 1) {
        expect(level.seed).toBe(42)
      } else {
        expect(reserved.has(level.seed)).toBe(false)
        expect(seen.has(level.seed)).toBe(false)
        seen.add(level.seed)
      }
    }
  })

  test('every campaign level generates a valid fruit within mass range and has a 3-star bisection', () => {
    for (const level of campaign) {
      const [minMass, maxMass] = items[level.kind].massRangeG
      const multiplier = items[level.kind].difficulty
      if (level.kind === 'watermelon') {
        const fruit = watermelon(level.seed)
        expect(fruit.whole.mass).toBeGreaterThanOrEqual(minMass)
        expect(fruit.whole.mass).toBeLessThanOrEqual(maxMass)
        // Plane perpendicular to X through the center of mass yields near-perfect 3-star cut.
        const plane = new Plane(new V(1, 0, 0), -fruit.whole.center.x)
        const cut = fruit.split(plane, level.chapter)
        expect(cut).not.toBeNull()
        expect(cut!.result.stars).toBe(3)
      } else {
        const spec =
          level.kind === 'apple'
            ? appleParameters(level.seed)
            : level.kind === 'carrot'
              ? carrotParameters(level.seed)
              : level.kind === 'avocado'
                ? avocadoParameters(level.seed)
                : bananaParameters(level.seed)
        const solid = generate(spec)
        const mesh = prepare(solid)
        expect(mesh.whole.mass).toBeGreaterThanOrEqual(minMass)
        expect(mesh.whole.mass).toBeLessThanOrEqual(maxMass)
        // Binary-search along X for the median mass plane (for skewed tapers/pits, mean != median).
        let lo = -2,
          hi = 2
        let best = 0
        for (let step = 0; step < 16; step++) {
          const mid = (lo + hi) / 2
          const parts = mesh.cut(new Plane(new V(1, 0, 0), -mid))
          if (parts.length < 2) {
            if (mid < mesh.whole.center[0]) lo = mid
            else hi = mid
            continue
          }
          const plus = parts.filter((p) => p.side > 0).reduce((s, p) => s + p.mass, 0)
          const minus = parts.filter((p) => p.side < 0).reduce((s, p) => s + p.mass, 0)
          const res = score(parts[0].cg, parts[1].cg, mesh.whole.cg, multiplier, parts.length, level.chapter)
          if (parts.length === 2 && res.stars > best) best = res.stars
          if (best === 3) break
          if (plus > minus) lo = mid
          else hi = mid
        }
        expect(best, `level ${level.id} (${level.kind} seed ${level.seed})`).toBe(3)
      }
    }
  })
})

describe('route parsing and serialization', () => {
  test('parses menu, levels, direct levels, legacy items, practice seeds and dev overrides', () => {
    expect(parseRoute('', false)).toEqual({ view: 'menu' })
    expect(parseRoute('?view=levels&chapter=2', false)).toEqual({ view: 'levels', chapter: 2 })
    expect(parseRoute('?view=practice', false)).toEqual({ view: 'practice' })

    const ch3 = parseRoute('?level=3-5', false)
    expect(ch3.view).toBe('play')
    if (ch3.view === 'play') {
      expect(ch3.scenario).toMatchObject({
        kind: 'banana',
        levelId: '3-5',
        chapter: 3,
        timeLimit: 20,
        toolLimit: 0,
        practice: false,
      })
    }

    const legacyItem = parseRoute('?item=carrot&tools=2', true)
    expect(legacyItem.view).toBe('play')
    if (legacyItem.view === 'play') {
      expect(legacyItem.scenario).toMatchObject({
        kind: 'carrot',
        levelId: '1-3',
        toolLimit: 2,
        directPreview: true,
        practice: false,
      })
    }

    // Production ignores dev tools/time overrides.
    const prodItem = parseRoute('?item=carrot&tools=2', false)
    expect(prodItem.view).toBe('play')
    if (prodItem.view === 'play') {
      expect(prodItem.scenario.toolLimit).toBe(Infinity)
    }

    const practice = parseRoute('?seed=2026', false)
    expect(practice.view).toBe('play')
    if (practice.view === 'play') {
      expect(practice.scenario).toMatchObject({
        kind: 'watermelon',
        seed: 2026,
        practice: true,
        levelId: null,
      })
    }

    const expansionDirect = parseRoute('?item=soccer-ball', false)
    expect(expansionDirect.view).toBe('play')
    if (expansionDirect.view === 'play') {
      expect(expansionDirect.scenario).toMatchObject({
        kind: 'soccer-ball',
        seed: 42,
        practice: true,
        levelId: null,
      })
    }
  })

  test('serializes routes while preserving logo query parameter', () => {
    const base = 'http://127.0.0.1:5173/?logo=origin&seed=99'
    expect(routeUrl({ view: 'menu' }, base).search).toBe('?logo=origin')
    expect(routeUrl({ view: 'levels', chapter: 2 }, base).search).toBe('?logo=origin&view=levels&chapter=2')
    expect(routeUrl({ view: 'practice' }, base).search).toBe('?logo=origin&view=practice')
    expect(routeUrl({ view: 'play', scenario: levelScenario(levelById('2-3')!) }, base).search).toBe(
      '?logo=origin&level=2-3',
    )
    expect(routeUrl({ view: 'play', scenario: practiceScenario('apple', 12345) }, base).search).toBe(
      '?logo=origin&item=apple&seed=12345',
    )
    expect(routeUrl({ view: 'play', scenario: practiceScenario('watermelon', 2026) }, base).search).toBe(
      '?logo=origin&seed=2026',
    )
  })
})
