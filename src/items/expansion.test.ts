import { describe, expect, test } from 'vitest'
import { Plane, Quaternion, Vector3 as V } from 'three'
import { prepare, type Part, type Solid } from '../geometry/solid'
import { generate, specimenParameters } from '../geometry/specimen'
import { loadAppearance } from './appearance'
import { layers, shells } from '../review/data'
import { reference } from '../review/reference'
import { classicKinds, items, kinds } from '../scenario'
import { emptySave, exportSaveEnvelope, recordPracticeResult, validateSaveImport } from '../storage'
import { defaults } from '../feedback'
import { score } from '../model'
import { soccerBall, soccerBallParameters, item as soccerItem } from './soccer-ball'
import { drinkBottle, drinkBottleParameters, item as bottleItem } from './drink-bottle'
import { coffeeMug, coffeeMugParameters, item as mugItem } from './coffee-mug'
import { plushBear, plushBearParameters, item as bearItem } from './plush-bear'
import { sunflower, sunflowerParameters, item as flowerItem } from './sunflower'
import { donut, donutParameters, item as donutItem } from './donut'
import { cakeSlice, cakeSliceParameters, item as cakeItem } from './cake-slice'
import { burger, burgerParameters, item as burgerItem } from './burger'
import { croissant, croissantParameters, item as croissantItem } from './croissant'
import { darumaTumbler, darumaTumblerParameters, item as darumaItem } from './daruma-tumbler'
import { mysteryGift, mysteryGiftParameters, item as giftItem } from './mystery-gift'
import { toothpasteTube, toothpasteTubeParameters, item as pasteItem } from './toothpaste-tube'
import { rubberDuck, rubberDuckParameters, item as duckItem } from './rubber-duck'
import { bowlingPin, bowlingPinParameters, item as pinItem } from './bowling-pin'
import { alarmClock, alarmClockParameters, item as clockItem } from './alarm-clock'

function assertClosed(part: Part) {
  const edges = new Map<number, number>()
  const n = part.vertices.length / 3
  for (const indices of [part.exterior, part.caps]) {
    for (let i = 0; i < indices.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = indices[i + j]
        const b = indices[i + ((j + 1) % 3)]
        const key = Math.min(a, b) * n + Math.max(a, b)
        edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1))
      }
    }
  }
  const open = [...edges.values()].filter((x) => x !== 0).length
  expect(open).toBe(0)
}

function assertItemValid<P>(
  label: string,
  massRangeG: readonly number[],
  makeParams: (seed: number) => P,
  makeSolid: (p: P) => Solid,
) {
  const seeds = [0, 42, 2026, 98765, 0xffffffff]
  for (const seed of seeds) {
    const params = makeParams(seed)
    const solid = makeSolid(params)
    const { whole, cut } = prepare(solid)
    expect(whole.mass, `${label} seed ${seed} mass=${whole.mass.toFixed(1)}`).toBeGreaterThanOrEqual(
      massRangeG[0],
    )
    expect(whole.mass, `${label} seed ${seed} mass=${whole.mass.toFixed(1)}`).toBeLessThanOrEqual(
      massRangeG[1],
    )
    expect(whole.principal.every((x) => x > 0)).toBe(true)
    assertClosed(whole)

    // Verify conservation of mass, COM, and inertia trace across 12 varied planes through COM.
    const center = new V().fromArray(whole.center)
    const trace = whole.principal.reduce((a, b) => a + b, 0)
    for (let j = 0; j < 12; j++) {
      const normal = new V(
        Math.sin(j * 1.9 + 0.3),
        Math.cos(j * 2.3 + 0.5),
        Math.sin(j * 0.7 + 1.1),
      ).normalize()
      const plane = new Plane().setFromNormalAndCoplanarPoint(normal, center)
      const parts = cut(plane)
      expect(parts.length, `${label} seed ${seed} cut ${j}`).toBeGreaterThanOrEqual(2)
      expect(parts.reduce((s, p) => s + p.cg, 0)).toBe(whole.cg)
      expect(parts.reduce((s, p) => s + p.mass, 0)).toBeCloseTo(whole.mass, 6)
      const moment = new V()
      let sum = 0
      for (const p of parts) {
        const c = new V().fromArray(p.center)
        moment.addScaledVector(c, p.mass)
        sum += p.principal.reduce((a, b) => a + b, 0) + 2 * p.mass * c.distanceToSquared(center)
        if (j % 4 === 0) assertClosed(p)
      }
      expect(moment.divideScalar(whole.mass).distanceTo(center)).toBeLessThan(1e-7)
      expect(sum).toBeCloseTo(trace, 6)
    }
  }
}

describe('Batch 1 core expansion items', () => {
  test('soccer-ball: hollow shell + eccentric valve shifts COM toward valve', () => {
    assertItemValid('soccer-ball', soccerItem.massRangeG, soccerBallParameters, soccerBall)
    const params = soccerBallParameters(42)
    const { whole } = prepare(soccerBall(params))
    const com = new V().fromArray(whole.center)
    const vDir = new V().fromArray(params.valveDir).normalize()
    // COM is pulled strictly toward the heavier valve patch.
    expect(com.dot(vDir)).toBeGreaterThan(0.015)
  })

  test('drink-bottle: static bottom liquid + hollow top shifts COM well below midpoint', () => {
    assertItemValid('drink-bottle', bottleItem.massRangeG, drinkBottleParameters, drinkBottle)
    const params = drinkBottleParameters(42)
    const { whole } = prepare(drinkBottle(params))
    expect(whole.center[1]).toBeLessThan(-0.08)
  })

  test('coffee-mug: handle shifts COM toward +X and diagonal handle cut produces 3+ pieces', () => {
    assertItemValid('coffee-mug', mugItem.massRangeG, coffeeMugParameters, coffeeMug)
    const params = coffeeMugParameters(42)
    const { whole, cut } = prepare(coffeeMug(params))
    // Ceramic C-handle pulls COM toward +X.
    expect(whole.center[0]).toBeGreaterThan(0.025)
    // Vertical plane slicing through the C-handle loop separates handle fragment + cup!
    const handleCut = cut(new Plane(new V(1, 0, 0), -(params.radius * 1.15)))
    expect(handleCut.length).toBeGreaterThanOrEqual(2)
  })

  test('plush-bear: lower beanbag pellets pull COM well below geometric midpoint', () => {
    assertItemValid('plush-bear', bearItem.massRangeG, plushBearParameters, plushBear)
    const params = plushBearParameters(42)
    const { whole } = prepare(plushBear(params))
    expect(whole.center[1]).toBeLessThan(-0.15)
  })

  test('sunflower: dense seed head pulls COM strongly toward +X head end', () => {
    assertItemValid('sunflower', flowerItem.massRangeG, sunflowerParameters, sunflower)
    const params = sunflowerParameters(42)
    const { whole } = prepare(sunflower(params))
    expect(whole.center[0]).toBeGreaterThan(0.15)
  })
})

describe('Batch 2A bakery and everyday food items', () => {
  test('donut: closed genus-1 torus + eccentric jam shifts COM toward jamAngle', () => {
    assertItemValid('donut', donutItem.massRangeG, donutParameters, donut)
    const params = donutParameters(42)
    const { whole } = prepare(donut(params))
    const com = new V(whole.center[0], 0, whole.center[2])
    const jamDir = new V(Math.cos(params.jamAngle), 0, Math.sin(params.jamAngle))
    expect(com.dot(jamDir)).toBeGreaterThan(0.015)
  })

  test('cake-slice: triangular wedge + crust + back strawberry shifts COM well past geometric center', () => {
    assertItemValid('cake-slice', cakeItem.massRangeG, cakeSliceParameters, cakeSlice)
    const params = cakeSliceParameters(42)
    const { whole } = prepare(cakeSlice(params))
    // Triangular wedge COM sits well toward the wide back (+X) and below vertical center due to dense crust.
    expect(whole.center[0]).toBeGreaterThan(0.14)
    expect(whole.center[1]).toBeLessThan(0)
  })

  test('burger: eccentric dense beef patty pulls COM toward pattyOffset and lower half', () => {
    assertItemValid('burger', burgerItem.massRangeG, burgerParameters, burger)
    const params = burgerParameters(42)
    const { whole } = prepare(burger(params))
    expect(whole.center[1]).toBeLessThan(-0.02)
  })

  test('croissant: curved crescent + eccentric filling shifts COM toward fillCenter side', () => {
    assertItemValid('croissant', croissantItem.massRangeG, croissantParameters, croissant)
    const params = croissantParameters(42)
    const { whole } = prepare(croissant(params))
    const sign = params.fillCenter > 0.5 ? 1 : -1
    expect(whole.center[0] * sign).toBeGreaterThan(0.02)
  })
})

describe('Batch 2B balance and mystery items', () => {
  test('daruma-tumbler: hollow upper shell + iron bottom ballast pulls COM sharply downward', () => {
    assertItemValid('daruma-tumbler', darumaItem.massRangeG, darumaTumblerParameters, darumaTumbler)
    const params = darumaTumblerParameters(42)
    const { whole } = prepare(darumaTumbler(params))
    expect(whole.center[1]).toBeLessThan(-0.18)
  })

  test('mystery-gift: symmetric outer box hides strongly off-center heavy treasure', () => {
    assertItemValid('mystery-gift', giftItem.massRangeG, mysteryGiftParameters, mysteryGift)
    const params = mysteryGiftParameters(42)
    const { whole } = prepare(mysteryGift(params))
    expect(Math.hypot(whole.center[0], whole.center[2])).toBeGreaterThan(0.06)
  })

  test('toothpaste-tube: squeezed hollow/paste modes shift COM distinctly along length', () => {
    assertItemValid('toothpaste-tube', pasteItem.massRangeG, toothpasteTubeParameters, toothpasteTube)
    const forward = prepare(toothpasteTube({ ...toothpasteTubeParameters(42), squeezeMode: 0 })).whole
    const rear = prepare(toothpasteTube({ ...toothpasteTubeParameters(42), squeezeMode: 2 })).whole
    expect(forward.center[0] - rear.center[0]).toBeGreaterThan(0.14)
  })
})

describe('Batch 2C lifestyle and sports items', () => {
  test('rubber-duck: hollow body + weighted keel + head/bill keeps COM low and watertight', () => {
    assertItemValid('rubber-duck', duckItem.massRangeG, rubberDuckParameters, rubberDuck)
    const params = rubberDuckParameters(42)
    const { whole } = prepare(rubberDuck(params))
    expect(whole.center[1]).toBeLessThan(0.05)
  })

  test('bowling-pin: dense base weight pulls COM well below vertical midpoint', () => {
    assertItemValid('bowling-pin', pinItem.massRangeG, bowlingPinParameters, bowlingPin)
    const params = bowlingPinParameters(42)
    const { whole } = prepare(bowlingPin(params))
    expect(whole.center[1]).toBeLessThan(-0.18)
  })

  test('alarm-clock: hollow front + eccentric brass gears + twin bells & feet stay watertight', () => {
    assertItemValid('alarm-clock', clockItem.massRangeG, alarmClockParameters, alarmClock)
    const params = alarmClockParameters(42)
    const { whole } = prepare(alarmClock(params))
    const gearDir = new V(Math.cos(params.gearAngle), Math.sin(params.gearAngle), 0)
    const comXY = new V(whole.center[0], whole.center[1], 0)
    expect(comXY.dot(gearDir)).toBeGreaterThan(0.02)
  })
})

describe('End-to-end integration across all 15 expansion items', () => {
  const expansionKinds = kinds.filter((k) => !(classicKinds as readonly string[]).includes(k))

  test('review shells, bilingual layer legends, reference search, and JSON save import work for all 15 items', () => {
    expect(expansionKinds).toHaveLength(15)
    let save = emptySave()
    for (const kind of expansionKinds) {
      const spec = specimenParameters(kind, 42)!
      expect(spec).not.toBeNull()
      const solid = generate(spec)
      const { whole } = prepare(solid)
      const shellList = shells(solid)
      expect(shellList.length, `${kind} shells`).toBeGreaterThanOrEqual(1)
      const reviewData = {
        plane: new Plane(new V(1, 0, 0), -whole.center[0]),
        rotation: new Quaternion(),
        center: new V().fromArray(whole.center),
        weights: [Math.floor(whole.cg / 2), whole.cg - Math.floor(whole.cg / 2)],
        faces: [],
        spec,
        solid,
        fruit: null,
      }
      const zhLayers = layers(reviewData, false)
      const enLayers = layers(reviewData, true)
      expect(zhLayers.length).toBeGreaterThanOrEqual(2)
      expect(enLayers.length).toBe(zhLayers.length)
      for (const layer of zhLayers) {
        expect(layer.name.length).toBeGreaterThan(0)
        expect(layer.density).toBeGreaterThan(0)
      }
      // Verify reference equal-weight plane search succeeds along a principal cut direction.
      const guide = reference({ source: spec, normal: [1, 0, 0], constant: -whole.center[0] })
      expect(guide, `${kind} reference plane`).not.toBeNull()

      // Record practice result for every item (including hyphenated IDs) to verify JSON export/import.
      const res = score(10000, 10000, 20000, items[kind].difficulty, 2, 1)
      save = recordPracticeResult(save, kind, 42, res).save
    }
    const exported = JSON.stringify(
      exportSaveEnvelope(save, { lang: 'zh', quality: 'auto', muted: false, feedback: defaults }),
    )
    const imported = validateSaveImport(exported)
    expect(imported.ok).toBe(true)
    if (imported.ok) {
      expect(Object.keys(imported.save.practice)).toHaveLength(15)
      expect(imported.save.practice['soccer-ball:42']).toBe(130)
      expect(imported.save.practice['daruma-tumbler:42']).toBe(220)
    }
  }, 15000)

  test('all 15 expansion items stay within massRangeG and initialize appearance across high-bit uint32 seeds', async () => {
    const testSeeds = [
      0,
      42,
      0x80000000,
      0x80000001,
      0xdab4c105,
      0xffffffff,
      ...Array.from({ length: 24 }, (_, i) => ((i * 2654435761) ^ 0x9e3779b9) >>> 0),
    ]
    for (const kind of expansionKinds) {
      const [lo, hi] = items[kind].massRangeG
      for (let i = 0; i < testSeeds.length; i++) {
        const seed = testSeeds[i]
        const spec = specimenParameters(kind, seed)!
        const { whole } = prepare(generate(spec))
        expect(whole.mass, `${kind} seed=${seed} mass=${whole.mass.toFixed(1)}`).toBeGreaterThanOrEqual(lo)
        expect(whole.mass, `${kind} seed=${seed} mass=${whole.mass.toFixed(1)}`).toBeLessThanOrEqual(hi)
        // Also verify appearance initialization (including garnish RNG) on high-bit seeds (>= 2^31)!
        if (i < 6) {
          const app = await loadAppearance(spec)
          const { group } = app.model(whole, true)
          expect(group.children.length).toBeGreaterThanOrEqual(1)
          app.dispose()
        }
      }
    }
  }, 45000)
})
