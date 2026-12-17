import watermelon from './items/watermelon/item.json'
import apple from './items/apple/item.json'
import carrot from './items/carrot/item.json'
import avocado from './items/avocado/item.json'
import banana from './items/banana/item.json'
import soccerBall from './items/soccer-ball/item.json'
import drinkBottle from './items/drink-bottle/item.json'
import coffeeMug from './items/coffee-mug/item.json'
import plushBear from './items/plush-bear/item.json'
import sunflower from './items/sunflower/item.json'
import donut from './items/donut/item.json'
import cakeSlice from './items/cake-slice/item.json'
import burger from './items/burger/item.json'
import croissant from './items/croissant/item.json'
import darumaTumbler from './items/daruma-tumbler/item.json'
import mysteryGift from './items/mystery-gift/item.json'
import toothpasteTube from './items/toothpaste-tube/item.json'
import rubberDuck from './items/rubber-duck/item.json'
import bowlingPin from './items/bowling-pin/item.json'
import alarmClock from './items/alarm-clock/item.json'
import type { Chapter } from './model'
import type { MatchPreset } from './match'
import { firstLevelOfKind, levelById, type LevelConfig } from './levels'

export const items = {
  watermelon,
  apple,
  carrot,
  avocado,
  banana,
  'soccer-ball': soccerBall,
  'drink-bottle': drinkBottle,
  'coffee-mug': coffeeMug,
  'plush-bear': plushBear,
  sunflower,
  donut,
  'cake-slice': cakeSlice,
  burger,
  croissant,
  'daruma-tumbler': darumaTumbler,
  'mystery-gift': mysteryGift,
  'toothpaste-tube': toothpasteTube,
  'rubber-duck': rubberDuck,
  'bowling-pin': bowlingPin,
  'alarm-clock': alarmClock,
}
export type Kind = keyof typeof items
export const classicKinds = ['watermelon', 'apple', 'carrot', 'avocado', 'banana'] as const
export const kinds = [
  'watermelon',
  'apple',
  'carrot',
  'avocado',
  'banana',
  'soccer-ball',
  'drink-bottle',
  'coffee-mug',
  'plush-bear',
  'sunflower',
  'donut',
  'cake-slice',
  'burger',
  'croissant',
  'daruma-tumbler',
  'mystery-gift',
  'toothpaste-tube',
  'rubber-duck',
  'bowling-pin',
  'alarm-clock',
] as const

export type ItemCategory = 'all' | 'classic' | 'core' | 'bakery' | 'mystery' | 'lifestyle'
export const itemCategories: readonly {
  id: ItemCategory
  label: { zh: string; en: string }
  kinds?: readonly Kind[]
}[] = [
  { id: 'all', label: { zh: '全部物品', en: 'All Items' } },
  {
    id: 'classic',
    label: { zh: '经典蔬果', en: 'Fruits & Veg' },
    kinds: classicKinds,
  },
  {
    id: 'core',
    label: { zh: '核心日常', en: 'Everyday Core' },
    kinds: ['soccer-ball', 'drink-bottle', 'coffee-mug', 'plush-bear', 'sunflower'],
  },
  {
    id: 'bakery',
    label: { zh: '烘焙美食', en: 'Bakery & Food' },
    kinds: ['donut', 'cake-slice', 'burger', 'croissant'],
  },
  {
    id: 'mystery',
    label: { zh: '重心盲测', en: 'Balance & Mystery' },
    kinds: ['daruma-tumbler', 'mystery-gift', 'toothpaste-tube'],
  },
  {
    id: 'lifestyle',
    label: { zh: '趣味运动', en: 'Toys & Sports' },
    kinds: ['rubber-duck', 'bowling-pin', 'alarm-clock'],
  },
]

export type Scenario = {
  kind: Kind
  seed: number
  difficulty: number
  chapter: Chapter
  levelId: string | null
  timeLimit: number | null
  toolLimit: number
  practice: boolean
  directPreview?: boolean
}

export type Route =
  | { view: 'menu' }
  | { view: 'levels'; chapter?: Chapter }
  | { view: 'practice' }
  | { view: 'play'; scenario: Scenario }
  | { view: 'match-setup'; preset?: MatchPreset; devTimeOverride?: number | null }
  | { view: 'match'; devTimeOverride?: number | null }

export function levelScenario(
  level: LevelConfig,
  options?: { toolOverride?: number | null; timeOverride?: number | null; directPreview?: boolean },
): Scenario {
  return {
    kind: level.kind,
    seed: level.seed,
    difficulty: items[level.kind].difficulty,
    chapter: level.chapter,
    levelId: level.id,
    timeLimit: options?.timeOverride !== undefined ? options.timeOverride : level.timeLimit,
    toolLimit: options?.toolOverride !== undefined && options.toolOverride !== null
      ? options.toolOverride
      : level.toolLimit,
    practice: false,
    directPreview: options?.directPreview,
  }
}

export function practiceScenario(
  kind: Kind,
  seed: number,
  options?: { toolOverride?: number | null },
): Scenario {
  return {
    kind,
    seed,
    difficulty: items[kind].difficulty,
    chapter: 1,
    levelId: null,
    timeLimit: null,
    toolLimit: options?.toolOverride !== undefined && options.toolOverride !== null
      ? options.toolOverride
      : Infinity,
    practice: true,
  }
}

function parseSeed(raw: string | null) {
  const trimmed = raw?.trim()
  if (!trimmed || !/^\d+$/.test(trimmed)) return null
  const num = Number(trimmed)
  return num <= 0xffffffff ? num : null
}

function parseDevLimit(raw: string | null, max: number, isDev: boolean) {
  if (!isDev || !raw || !/^\d+$/.test(raw)) return null
  const num = Number(raw)
  return num >= 0 && num <= max ? num : null
}

export function parseRoute(search: string, isDev: boolean): Route {
  const params = new URLSearchParams(search)
  const toolOverride = parseDevLimit(params.get('tools'), 10, isDev)
  const timeOverride = parseDevLimit(params.get('time'), 120, isDev)

  const requestedLevel = levelById(params.get('level'))
  if (requestedLevel) {
    return {
      view: 'play',
      scenario: levelScenario(requestedLevel, {
        toolOverride,
        timeOverride: timeOverride !== null ? (timeOverride === 0 ? null : timeOverride) : undefined,
      }),
    }
  }

  const requestedItem = params.get('item')
  const validItem = requestedItem && Object.hasOwn(items, requestedItem) ? (requestedItem as Kind) : null
  const requestedSeed = parseSeed(params.get('seed'))

  if (validItem || requestedSeed !== null || toolOverride !== null) {
    const kind: Kind = validItem ?? 'watermelon'
    const base = firstLevelOfKind(kind)
    if (!base) {
      return {
        view: 'play',
        scenario: practiceScenario(kind, requestedSeed ?? items[kind].levelSeed, { toolOverride }),
      }
    }
    if (requestedSeed !== null && requestedSeed !== base.seed) {
      return { view: 'play', scenario: practiceScenario(kind, requestedSeed, { toolOverride }) }
    }
    return {
      view: 'play',
      scenario: levelScenario(base, { toolOverride, directPreview: true }),
    }
  }

  const view = params.get('view')
  if (view === 'levels') {
    const ch = Number(params.get('chapter'))
    return { view: 'levels', chapter: ch === 1 || ch === 2 || ch === 3 ? ch : undefined }
  }
  if (view === 'practice') {
    return { view: 'practice' }
  }
  if (view === 'match') {
    const matchTimeOverride = parseDevLimit(params.get('matchTime'), 120, isDev)
    if (params.get('active') === '1') {
      return { view: 'match', devTimeOverride: matchTimeOverride }
    }
    const rawPreset = params.get('preset')
    const preset: MatchPreset | undefined =
      rawPreset === 'quick' || rawPreset === 'team' || rawPreset === 'custom' ? rawPreset : undefined
    return { view: 'match-setup', preset, devTimeOverride: matchTimeOverride }
  }

  return { view: 'menu' }
}

export function routeUrl(route: Route, currentHref: string) {
  const url = new URL(currentHref)
  const logo = url.searchParams.get('logo')
  const matchTime = url.searchParams.get('matchTime')
  url.search = ''
  if (logo) url.searchParams.set('logo', logo)
  if (route.view === 'levels') {
    url.searchParams.set('view', 'levels')
    if (route.chapter) url.searchParams.set('chapter', String(route.chapter))
  } else if (route.view === 'practice') {
    url.searchParams.set('view', 'practice')
  } else if (route.view === 'match-setup') {
    url.searchParams.set('view', 'match')
    if (route.preset && route.preset !== 'quick') url.searchParams.set('preset', route.preset)
    if (matchTime) url.searchParams.set('matchTime', matchTime)
  } else if (route.view === 'match') {
    url.searchParams.set('view', 'match')
    url.searchParams.set('active', '1')
    if (matchTime) url.searchParams.set('matchTime', matchTime)
  } else if (route.view === 'play') {
    const { scenario } = route
    if (scenario.practice) {
      if (scenario.kind !== 'watermelon') url.searchParams.set('item', scenario.kind)
      url.searchParams.set('seed', String(scenario.seed))
    } else if (scenario.levelId) {
      url.searchParams.set('level', scenario.levelId)
    }
  }
  return url
}

export function randomSeed(exclude: readonly number[]) {
  const forbidden = new Set(exclude)
  let next = crypto.getRandomValues(new Uint32Array(1))[0]
  while (forbidden.has(next)) next = (next + 1) >>> 0
  return next
}
