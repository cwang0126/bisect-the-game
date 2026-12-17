import { describe, expect, test } from 'vitest'
import { Plane, Vector3 as V } from 'three'
import {
  campaign,
  chapters,
  firstLevelOfKind,
  levelById,
  levelsInChapter,
  maxCampaignStars,
  nextLevel,
} from './levels'
import { items, kinds, levelScenario, parseRoute, practiceScenario, routeUrl } from './scenario'
import { score, thresholds } from './model'
import { watermelon } from './items/watermelon'
import { generate, specimenParameters } from './geometry/specimen'
import { prepare } from './geometry/solid'

describe('25-level 5-chapter solo campaign configuration', () => {
  test('chapters and 25 levels cover all 20 items in ascending difficulty plus timed Chapter 5', () => {
    expect(chapters.map((c) => c.id)).toEqual([1, 2, 3, 4, 5])
    expect(campaign).toHaveLength(25)
    expect(maxCampaignStars).toBe(75)
    expect(campaign.map((l) => l.id)).toEqual([
      '1-1', '1-2', '1-3', '1-4', '1-5',
      '2-1', '2-2', '2-3', '2-4', '2-5',
      '3-1', '3-2', '3-3', '3-4', '3-5',
      '4-1', '4-2', '4-3', '4-4', '4-5',
      '5-1', '5-2', '5-3', '5-4', '5-5',
    ])

    // Chapters 1-4 introduce every single item exactly once in non-decreasing difficulty order.
    const introLevels = campaign.filter((l) => l.chapter <= 4)
    expect(introLevels).toHaveLength(20)
    expect(new Set(introLevels.map((l) => l.kind))).toEqual(new Set(kinds))
    for (let i = 1; i < introLevels.length; i++) {
      expect(items[introLevels[i].kind].difficulty).toBeGreaterThanOrEqual(
        items[introLevels[i - 1].kind].difficulty,
      )
    }

    expect(levelsInChapter(1).map((l) => l.kind)).toEqual([
      'watermelon', 'apple', 'soccer-ball', 'cake-slice', 'carrot',
    ])
    expect(levelsInChapter(2).map((l) => l.kind)).toEqual([
      'donut', 'toothpaste-tube', 'burger', 'drink-bottle', 'bowling-pin',
    ])
    expect(levelsInChapter(3).map((l) => l.kind)).toEqual([
      'croissant', 'sunflower', 'avocado', 'coffee-mug', 'rubber-duck',
    ])
    expect(levelsInChapter(4).map((l) => l.kind)).toEqual([
      'banana', 'plush-bear', 'alarm-clock', 'mystery-gift', 'daruma-tumbler',
    ])
    expect(levelsInChapter(5).map((l) => l.kind)).toEqual([
      'drink-bottle', 'coffee-mug', 'alarm-clock', 'mystery-gift', 'daruma-tumbler',
    ])

    expect(campaign.map((l) => l.timeLimit)).toEqual([
      null, null, null, null, null,
      null, null, null, null, null,
      null, null, null, null, null,
      null, null, null, null, null,
      30, 30, 25, 25, 20,
    ])
    expect(campaign.map((l) => l.toolLimit)).toEqual([
      Infinity, Infinity, Infinity, Infinity, Infinity,
      3, 3, 3, 2, 2,
      2, 2, 2, 1, 1,
      2, 2, 1, 2, 1,
      1, 1, 1, 1, 0,
    ])
    expect(campaign.map((l) => thresholds(l.chapter)[0])).toEqual([
      35, 35, 35, 35, 35,
      45, 45, 45, 45, 45,
      55, 55, 55, 55, 55,
      65, 65, 65, 65, 65,
      70, 70, 70, 70, 70,
    ])
    expect(nextLevel('1-1')?.id).toBe('1-2')
    expect(nextLevel('1-5')?.id).toBe('2-1')
    expect(nextLevel('4-5')?.id).toBe('5-1')
    expect(nextLevel('5-5')).toBeNull()
    expect(levelById('3-3')?.kind).toBe('avocado')
    expect(firstLevelOfKind('banana')?.id).toBe('4-1')
    expect(firstLevelOfKind('soccer-ball')?.id).toBe('1-3')
    expect(firstLevelOfKind('daruma-tumbler')?.id).toBe('4-5')
  })

  test('chapter 5 seeds are distinct and do not collide with canonical or regression practice seeds', () => {
    const reserved = new Set([42, 2026, 2676017210, 1874783856, 3846089650, 30346])
    const seen = new Set<number>()
    for (const level of campaign) {
      expect(level.seed >>> 0).toBe(level.seed)
      if (level.chapter <= 4) {
        expect(level.seed).toBe(42)
      } else {
        expect(reserved.has(level.seed)).toBe(false)
        expect(seen.has(level.seed)).toBe(false)
        seen.add(level.seed)
      }
    }
  })

  test('every campaign level generates a valid item within mass range and has a 3-star 2-piece bisection', () => {
    for (const level of campaign) {
      const [minMass, maxMass] = items[level.kind].massRangeG
      const multiplier = items[level.kind].difficulty
      if (level.kind === 'watermelon') {
        const fruit = watermelon(level.seed)
        expect(fruit.whole.mass).toBeGreaterThanOrEqual(minMass)
        expect(fruit.whole.mass).toBeLessThanOrEqual(maxMass)
        const plane = new Plane(new V(1, 0, 0), -fruit.whole.center.x)
        const cut = fruit.split(plane, level.chapter)
        expect(cut).not.toBeNull()
        expect(cut!.result.stars).toBe(3)
      } else {
        const spec = specimenParameters(level.kind, level.seed)
        expect(spec).not.toBeNull()
        const solid = generate(spec!)
        const mesh = prepare(solid)
        expect(mesh.whole.mass, `${level.id} ${level.kind}`).toBeGreaterThanOrEqual(minMass)
        expect(mesh.whole.mass, `${level.id} ${level.kind}`).toBeLessThanOrEqual(maxMass)
        let best = 0
        for (const [axisIndex, normal] of [
          [0, new V(1, 0, 0)],
          [2, new V(0, 0, 1)],
          [1, new V(0, 1, 0)],
        ] as const) {
          let lo = -2,
            hi = 2
          for (let step = 0; step < 18; step++) {
            const mid = (lo + hi) / 2
            const parts = mesh.cut(new Plane(normal, -mid))
            if (parts.length < 2) {
              if (mid < mesh.whole.center[axisIndex]) lo = mid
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
          if (best === 3) break
        }
        expect(best, `level ${level.id} (${level.kind} seed ${level.seed})`).toBe(3)
      }
    }
  })
})

describe('route parsing and serialization', () => {
  test('parses menu, levels, direct levels, legacy items, practice seeds and dev overrides', () => {
    expect(parseRoute('', false)).toEqual({ view: 'menu' })
    expect(parseRoute('?view=levels&chapter=4', false)).toEqual({ view: 'levels', chapter: 4 })
    expect(parseRoute('?view=levels&chapter=5', false)).toEqual({ view: 'levels', chapter: 5 })
    expect(parseRoute('?view=practice', false)).toEqual({ view: 'practice' })

    const ch5 = parseRoute('?level=5-5', false)
    expect(ch5.view).toBe('play')
    if (ch5.view === 'play') {
      expect(ch5.scenario).toMatchObject({
        kind: 'daruma-tumbler',
        levelId: '5-5',
        chapter: 5,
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
        levelId: '1-5',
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
        levelId: '1-3',
        directPreview: true,
        practice: false,
      })
    }
  })

  test('serializes routes while preserving logo query parameter', () => {
    const base = 'http://127.0.0.1:5173/?logo=origin&seed=99'
    expect(routeUrl({ view: 'menu' }, base).search).toBe('?logo=origin')
    expect(routeUrl({ view: 'levels', chapter: 4 }, base).search).toBe('?logo=origin&view=levels&chapter=4')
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
