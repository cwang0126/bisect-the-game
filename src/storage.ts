import type { Settings } from './feedback'
import type { Quality } from './game'
import type { Language } from './language'
import { campaign, levelById, levelsInChapter, nextLevel, type LevelConfig } from './levels'
import {
  buildMatchHistoryEntry,
  validateMatchState,
  type MatchHistoryEntry,
  type MatchState,
} from './match'
import { thresholds, type Chapter, type Result } from './model'
import { items, kinds, type Kind, type Scenario } from './scenario'

export const SAVE_KEY = 'bisect:save:v1'
export const SAVE_VERSION = 2
const MAX_HISTORY = 50

export type LevelRecord = {
  bestPoints: number
  bestStars: number
  minDiffCg: number | null
  perfects: number
  attempts: number
}

export type SavePreferences = {
  lang: Language
  quality: Quality
  muted: boolean
  feedback: Settings
}

export type SaveData = {
  version: typeof SAVE_VERSION
  contentVersions: Record<Kind, number>
  levels: Record<string, LevelRecord>
  practice: Record<string, number>
  activeMatch: MatchState | null
  matchHistory: MatchHistoryEntry[]
  updatedAt: string
}

export type SaveEnvelope = {
  app: 'bisect'
  version: typeof SAVE_VERSION
  contentVersions: Record<Kind, number>
  updatedAt: string
  preferences: SavePreferences
  levels: Record<string, LevelRecord>
  practice: Record<string, number>
  activeMatch: MatchState | null
  matchHistory: MatchHistoryEntry[]
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'> &
  Partial<Pick<Storage, 'removeItem' | 'length' | 'key'>>

const legacyChapterOneKeys: readonly [string, string, Kind][] = [
  ['1-1', 'best', 'watermelon'],
  ['1-2', 'best:apple:42', 'apple'],
  ['1-3', 'best:carrot:42', 'carrot'],
  ['1-4', 'best:avocado:42', 'avocado'],
  ['1-5', 'best:banana:v1:42', 'banana'],
]

export function currentContentVersions(): Record<Kind, number> {
  return {
    watermelon: items.watermelon.version,
    apple: items.apple.version,
    carrot: items.carrot.version,
    avocado: items.avocado.version,
    banana: items.banana.version,
  }
}

export function emptySave(): SaveData {
  return {
    version: SAVE_VERSION,
    contentVersions: currentContentVersions(),
    levels: {},
    practice: {},
    activeMatch: null,
    matchHistory: [],
    updatedAt: new Date().toISOString(),
  }
}

export function checkStorageAvailable(store: StorageLike | null): boolean {
  if (!store) return false
  const probe = '__bisect_storage_probe__'
  try {
    store.setItem(probe, '1')
    const ok = store.getItem(probe) === '1'
    store.removeItem?.(probe)
    return ok
  } catch {
    return false
  }
}

function finiteNonNeg(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function sanitizeRecord(raw: unknown, maxPoints = 200): LevelRecord | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!finiteNonNeg(r.bestPoints) || r.bestPoints > maxPoints + 0.001) return null
  const bestStars =
    typeof r.bestStars === 'number' && Number.isInteger(r.bestStars) && r.bestStars >= 0 && r.bestStars <= 3
      ? r.bestStars
      : -1
  if (bestStars < 0) return null
  const minDiffCg =
    r.minDiffCg === null || r.minDiffCg === undefined
      ? null
      : typeof r.minDiffCg === 'number' && Number.isSafeInteger(r.minDiffCg) && r.minDiffCg >= 0
        ? r.minDiffCg
        : -1
  if (minDiffCg === -1) return null
  const perfects =
    r.perfects === undefined
      ? 0
      : typeof r.perfects === 'number' && Number.isSafeInteger(r.perfects) && r.perfects >= 0
        ? r.perfects
        : -1
  if (perfects < 0) return null
  const attempts =
    r.attempts === undefined
      ? 0
      : typeof r.attempts === 'number' && Number.isSafeInteger(r.attempts) && r.attempts >= 0
        ? r.attempts
        : -1
  if (attempts < 0) return null
  return {
    bestPoints: Math.round(r.bestPoints * 100) / 100,
    bestStars,
    minDiffCg,
    perfects,
    attempts,
  }
}

function sanitizeHistoryEntry(raw: unknown): MatchHistoryEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const h = raw as Record<string, unknown>
  if (typeof h.id !== 'string' || !h.id) return null
  if (typeof h.finishedAt !== 'number' || !Number.isFinite(h.finishedAt)) return null
  if (h.preset !== 'quick' && h.preset !== 'team' && h.preset !== 'custom') return null
  if (h.scoring !== 'points' && h.scoring !== 'pk') return null
  if (
    typeof h.regularRounds !== 'number' ||
    !Number.isInteger(h.regularRounds) ||
    h.regularRounds < 1 ||
    h.regularRounds > 30
  )
    return null
  if (
    typeof h.tiebreakerRounds !== 'number' ||
    !Number.isInteger(h.tiebreakerRounds) ||
    h.tiebreakerRounds < 0 ||
    h.tiebreakerRounds > 30
  )
    return null
  if (
    typeof h.teamSize !== 'number' ||
    !Number.isInteger(h.teamSize) ||
    h.teamSize < 1 ||
    h.teamSize > 8
  )
    return null
  if (
    typeof h.winnerTeamId !== 'string' ||
    !h.winnerTeamId ||
    typeof h.winnerName !== 'string' ||
    !h.winnerName ||
    typeof h.winnerBadge !== 'string' ||
    typeof h.winnerColor !== 'string' ||
    typeof h.wonByTiebreaker !== 'boolean'
  )
    return null
  if (!Array.isArray(h.standings) || h.standings.length < 2 || h.standings.length > 8) return null
  const standings: MatchHistoryEntry['standings'] = []
  for (const row of h.standings as Record<string, unknown>[]) {
    if (
      !row ||
      typeof row.teamId !== 'string' ||
      !row.teamId ||
      typeof row.name !== 'string' ||
      !row.name ||
      typeof row.badge !== 'string' ||
      typeof row.color !== 'string' ||
      typeof row.totalPointsCp !== 'number' ||
      !Number.isSafeInteger(row.totalPointsCp) ||
      row.totalPointsCp < 0 ||
      typeof row.pkWins !== 'number' ||
      !Number.isSafeInteger(row.pkWins) ||
      row.pkWins < 0
    )
      return null
    standings.push({
      teamId: row.teamId,
      name: row.name,
      badge: row.badge,
      color: row.color,
      totalPointsCp: row.totalPointsCp,
      pkWins: row.pkWins,
    })
  }
  return {
    id: h.id,
    finishedAt: h.finishedAt,
    preset: h.preset,
    scoring: h.scoring,
    regularRounds: h.regularRounds,
    tiebreakerRounds: h.tiebreakerRounds,
    teamSize: h.teamSize,
    winnerTeamId: h.winnerTeamId,
    winnerName: h.winnerName,
    winnerBadge: h.winnerBadge,
    winnerColor: h.winnerColor,
    wonByTiebreaker: h.wonByTiebreaker,
    standings,
  }
}

export function legacyBestKey(scenario: Pick<Scenario, 'kind' | 'seed' | 'practice' | 'levelId'>) {
  if (scenario.kind === 'banana') return 'best:banana:v' + items.banana.version + ':' + scenario.seed
  if (!scenario.practice && scenario.levelId === '1-1') return 'best'
  return 'best:' + scenario.kind + ':' + scenario.seed
}

export function loadSave(store: StorageLike | null, options?: { allowShortTime?: boolean }): SaveData {
  const save = emptySave()
  if (!store) return save
  try {
    const raw = store.getItem(SAVE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      if (parsed && (parsed.version === 1 || parsed.version === SAVE_VERSION)) {
        if (parsed.levels && typeof parsed.levels === 'object') {
          for (const level of campaign) {
            const maxPts = 100 * items[level.kind].difficulty
            const rec = sanitizeRecord((parsed.levels as Record<string, unknown>)[level.id], maxPts)
            if (rec) save.levels[level.id] = rec
          }
        }
        if (parsed.practice && typeof parsed.practice === 'object') {
          for (const [k, v] of Object.entries(parsed.practice as Record<string, unknown>)) {
            if (finiteNonNeg(v)) save.practice[k] = Math.round(v * 100) / 100
          }
        }
        if (parsed.activeMatch) {
          const validMatch = validateMatchState(parsed.activeMatch, { allowShortTime: options?.allowShortTime })
          if (validMatch) save.activeMatch = validMatch
        }
        if (Array.isArray(parsed.matchHistory)) {
          for (const rawEntry of parsed.matchHistory.slice(0, MAX_HISTORY)) {
            const entry = sanitizeHistoryEntry(rawEntry)
            if (entry) save.matchHistory.push(entry)
          }
        }
        if (typeof parsed.updatedAt === 'string' && parsed.updatedAt) {
          save.updatedAt = parsed.updatedAt
        }
      }
    }
  } catch {
    // Keep sanitized defaults if storage is unreadable or corrupted.
  }

  // Migrate legacy Chapter 1 best scores if absent or higher than stored record.
  for (const [levelId, key, kind] of legacyChapterOneKeys) {
    try {
      const raw = store.getItem(key)
      if (!raw) continue
      const pts = Number(raw)
      if (!Number.isFinite(pts) || pts <= 0) continue
      const rounded = Math.round(pts * 100) / 100
      const cp = Math.round(rounded * 100)
      const stars = thresholds(items[kind].difficulty, 1).filter((min) => cp >= Math.round(min * 100)).length
      const existing = save.levels[levelId]
      if (!existing || Math.round(rounded * 100) > Math.round(existing.bestPoints * 100)) {
        save.levels[levelId] = {
          bestPoints: rounded,
          bestStars: Math.max(existing?.bestStars ?? 0, stars),
          minDiffCg: existing?.minDiffCg ?? null,
          perfects: existing?.perfects ?? 0,
          attempts: Math.max(existing?.attempts ?? 0, 1),
        }
      }
    } catch {
      /* Ignore storage errors. */
    }
  }

  return save
}

export function persistSave(store: StorageLike | null, save: SaveData): boolean {
  if (!store) return false
  try {
    store.setItem(
      SAVE_KEY,
      JSON.stringify({
        ...save,
        version: SAVE_VERSION,
        contentVersions: currentContentVersions(),
        updatedAt: save.updatedAt || new Date().toISOString(),
      }),
    )
    return true
  } catch {
    return false
  }
}

export function readPracticeBest(store: StorageLike | null, save: SaveData, kind: Kind, seed: number) {
  const fromSave = save.practice[kind + ':' + seed] ?? 0
  if (!store) return fromSave
  try {
    const legacy = Number(store.getItem(legacyBestKey({ kind, seed, practice: true, levelId: null }))) || 0
    return Math.max(fromSave, legacy)
  } catch {
    return fromSave
  }
}

export function isUnlocked(save: SaveData, levelId: string) {
  const level = campaign.find((entry) => entry.id === levelId)
  if (!level) return false
  if (level.index === 0) return true
  const prev = campaign[level.index - 1]
  return (save.levels[prev.id]?.bestStars ?? 0) >= 1
}

export function highestUnlocked(save: SaveData): LevelConfig {
  let latest = campaign[0]
  for (const level of campaign) {
    if (isUnlocked(save, level.id)) latest = level
  }
  return latest
}

export function totalStars(save: SaveData) {
  return campaign.reduce((sum, level) => sum + (save.levels[level.id]?.bestStars ?? 0), 0)
}

export function chapterStars(save: SaveData, chapter: Chapter) {
  return levelsInChapter(chapter).reduce((sum, level) => sum + (save.levels[level.id]?.bestStars ?? 0), 0)
}

export function recordLevelResult(save: SaveData, level: LevelConfig, result: Result) {
  const prev = save.levels[level.id]
  const next = nextLevel(level.id)
  const wasNextUnlocked = next ? isUnlocked(save, next.id) : true
  const prevBestCp = Math.round((prev?.bestPoints ?? 0) * 100)
  const nextBestCp = Math.round(result.points * 100)
  const isNewBest = !prev || nextBestCp > prevBestCp
  const updated: LevelRecord = {
    bestPoints: isNewBest ? result.points : prev.bestPoints,
    bestStars: Math.max(prev?.bestStars ?? 0, result.stars),
    minDiffCg:
      prev?.minDiffCg !== null && prev?.minDiffCg !== undefined
        ? Math.min(prev.minDiffCg, result.diff)
        : result.diff,
    perfects: (prev?.perfects ?? 0) + (result.grade === 'PERFECT' ? 1 : 0),
    attempts: (prev?.attempts ?? 0) + 1,
  }
  const nextSave: SaveData = {
    ...save,
    updatedAt: new Date().toISOString(),
    levels: { ...save.levels, [level.id]: updated },
  }
  const unlockedNext = next && !wasNextUnlocked && isUnlocked(nextSave, next.id) ? next : null
  return { save: nextSave, unlockedNext, isNewBest }
}

export function recordPracticeResult(save: SaveData, kind: Kind, seed: number, result: Result) {
  const key = kind + ':' + seed
  const prev = save.practice[key] ?? 0
  const isNewBest = Math.round(result.points * 100) > Math.round(prev * 100)
  const nextSave: SaveData = {
    ...save,
    updatedAt: new Date().toISOString(),
    practice: { ...save.practice, [key]: isNewBest ? result.points : prev },
  }
  return { save: nextSave, isNewBest }
}

export function updateActiveMatch(save: SaveData, match: MatchState | null): SaveData {
  let nextMatch = match
  let history = save.matchHistory
  if (match && match.phase === 'summary' && !match.historyRecorded) {
    const entry = buildMatchHistoryEntry(match)
    if (entry) {
      const deduped = history.filter((item) => item.id !== entry.id)
      history = [entry, ...deduped].slice(0, MAX_HISTORY)
      nextMatch = { ...match, historyRecorded: true }
    }
  }
  return {
    ...save,
    activeMatch: nextMatch,
    matchHistory: history,
    updatedAt: new Date().toISOString(),
  }
}

export function writeLegacyBest(
  store: StorageLike | null,
  scenario: Pick<Scenario, 'kind' | 'seed' | 'practice' | 'levelId'>,
  points: number,
) {
  if (!store) return
  if (!scenario.practice && scenario.levelId && !scenario.levelId.startsWith('1-')) return
  const key = legacyBestKey(scenario)
  try {
    const prev = Number(store.getItem(key)) || 0
    const high = Math.max(prev, points)
    store.setItem(key, String(high))
  } catch {
    /* Storage may be disabled. */
  }
}

export function exportSaveEnvelope(save: SaveData, preferences: SavePreferences): SaveEnvelope {
  return {
    app: 'bisect',
    version: SAVE_VERSION,
    contentVersions: currentContentVersions(),
    updatedAt: new Date().toISOString(),
    preferences: {
      lang: preferences.lang,
      quality: preferences.quality,
      muted: preferences.muted,
      feedback: { ...preferences.feedback },
    },
    levels: structuredClone(save.levels),
    practice: { ...save.practice },
    activeMatch: save.activeMatch ? structuredClone(save.activeMatch) : null,
    matchHistory: structuredClone(save.matchHistory),
  }
}

export type ImportResult =
  | { ok: true; save: SaveData; preferences: SavePreferences | null }
  | { ok: false; error: { zh: string; en: string } }

function validatePreferences(raw: unknown): SavePreferences | null {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Record<string, unknown>
  if (p.lang !== 'zh' && p.lang !== 'en') return null
  if (p.quality !== 'auto' && p.quality !== 'low' && p.quality !== 'high') return null
  if (typeof p.muted !== 'boolean') return null
  const fb = p.feedback as Record<string, unknown> | undefined
  if (!fb || typeof fb !== 'object') return null
  for (const key of ['music', 'effects', 'voice'] as const) {
    const v = fb[key]
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 100) return null
  }
  if (typeof fb.vibration !== 'boolean') return null
  return {
    lang: p.lang,
    quality: p.quality,
    muted: p.muted,
    feedback: {
      music: fb.music as number,
      effects: fb.effects as number,
      voice: fb.voice as number,
      vibration: fb.vibration,
    },
  }
}

// Strict validator for JSON save imports: rejects malformed, out-of-range, or incompatible versions so existing data stays untouched.
export function validateSaveImport(
  rawText: string,
  options?: { allowShortTime?: boolean },
): ImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    return {
      ok: false,
      error: { zh: '存档文件不是有效的 JSON 格式，已保留当前存档。', en: 'Invalid JSON file. Existing save preserved.' },
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: { zh: '存档格式不正确，已保留当前存档。', en: 'Invalid save structure. Existing save preserved.' },
    }
  }
  const obj = parsed as Record<string, unknown>
  if (obj.app !== 'bisect') {
    return {
      ok: false,
      error: { zh: '不是 Bisect 存档文件，已保留当前存档。', en: 'Not a Bisect save file. Existing save preserved.' },
    }
  }
  if (obj.version !== 1 && obj.version !== SAVE_VERSION) {
    return {
      ok: false,
      error: {
        zh: `不支持的存档版本（${String(obj.version)}），已保留当前存档。`,
        en: `Unsupported save version (${String(obj.version)}). Existing save preserved.`,
      },
    }
  }

  // Validate content versions compatibility.
  if (obj.contentVersions !== undefined) {
    if (!obj.contentVersions || typeof obj.contentVersions !== 'object' || Array.isArray(obj.contentVersions)) {
      return {
        ok: false,
        error: { zh: '内容版本字段损坏，已保留当前存档。', en: 'Invalid content versions. Existing save preserved.' },
      }
    }
    const cv = obj.contentVersions as Record<string, unknown>
    for (const [k, v] of Object.entries(cv)) {
      if (!Object.hasOwn(items, k)) {
        return {
          ok: false,
          error: {
            zh: `包含未知物品版本（${k}），已保留当前存档。`,
            en: `Unknown item content version (${k}). Existing save preserved.`,
          },
        }
      }
      const maxVer = items[k as Kind].version
      if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > maxVer) {
        return {
          ok: false,
          error: {
            zh: `物品 ${k} 内容版本不兼容（${String(v)}），已保留当前存档。`,
            en: `Incompatible content version for ${k} (${String(v)}). Existing save preserved.`,
          },
        }
      }
    }
  }

  // Validate preferences if included.
  let preferences: SavePreferences | null = null
  if (obj.preferences !== undefined) {
    preferences = validatePreferences(obj.preferences)
    if (!preferences) {
      return {
        ok: false,
        error: { zh: '设置字段包含无效值，已保留当前存档。', en: 'Invalid preferences in save file. Existing save preserved.' },
      }
    }
  }

  // Validate solo levels strictly.
  const levels: Record<string, LevelRecord> = {}
  if (obj.levels !== undefined) {
    if (!obj.levels || typeof obj.levels !== 'object' || Array.isArray(obj.levels)) {
      return {
        ok: false,
        error: { zh: '关卡纪录格式错误，已保留当前存档。', en: 'Invalid level records. Existing save preserved.' },
      }
    }
    for (const [levelId, rawRec] of Object.entries(obj.levels as Record<string, unknown>)) {
      const cfg = levelById(levelId)
      if (!cfg) {
        return {
          ok: false,
          error: {
            zh: `包含未知关卡编号（${levelId}），已保留当前存档。`,
            en: `Unknown level ID (${levelId}). Existing save preserved.`,
          },
        }
      }
      const rec = sanitizeRecord(rawRec, 100 * items[cfg.kind].difficulty)
      if (!rec) {
        return {
          ok: false,
          error: {
            zh: `关卡 ${levelId} 纪录超出合法范围，已保留当前存档。`,
            en: `Level ${levelId} record is out of range. Existing save preserved.`,
          },
        }
      }
      levels[levelId] = rec
    }
  }

  // Validate practice records strictly.
  const practice: Record<string, number> = {}
  if (obj.practice !== undefined) {
    if (!obj.practice || typeof obj.practice !== 'object' || Array.isArray(obj.practice)) {
      return {
        ok: false,
        error: { zh: '练习纪录格式错误，已保留当前存档。', en: 'Invalid practice records. Existing save preserved.' },
      }
    }
    for (const [key, val] of Object.entries(obj.practice as Record<string, unknown>)) {
      const match = key.match(/^([a-z]+):(\d+)$/)
      if (!match || !kinds.includes(match[1] as Kind) || Number(match[2]) > 0xffffffff) {
        return {
          ok: false,
          error: {
            zh: `练习纪录键值无效（${key}），已保留当前存档。`,
            en: `Invalid practice key (${key}). Existing save preserved.`,
          },
        }
      }
      const maxPts = 100 * items[match[1] as Kind].difficulty
      if (!finiteNonNeg(val) || val > maxPts + 0.001) {
        return {
          ok: false,
          error: {
            zh: `练习分数超出合法范围（${key}），已保留当前存档。`,
            en: `Practice score out of range (${key}). Existing save preserved.`,
          },
        }
      }
      practice[key] = Math.round(val * 100) / 100
    }
  }

  // Validate active match snapshot strictly.
  let activeMatch: MatchState | null = null
  if (obj.activeMatch !== undefined && obj.activeMatch !== null) {
    activeMatch = validateMatchState(obj.activeMatch, { allowShortTime: options?.allowShortTime })
    if (!activeMatch) {
      return {
        ok: false,
        error: {
          zh: '未完成比赛快照校验失败（队伍、轮次或内容版本异常），已保留当前存档。',
          en: 'Invalid match snapshot (teams, rounds, or version mismatch). Existing save preserved.',
        },
      }
    }
  }

  // Validate match history strictly.
  const matchHistory: MatchHistoryEntry[] = []
  if (obj.matchHistory !== undefined) {
    if (!Array.isArray(obj.matchHistory)) {
      return {
        ok: false,
        error: { zh: '比赛历史格式错误，已保留当前存档。', en: 'Invalid match history. Existing save preserved.' },
      }
    }
    for (const rawEntry of obj.matchHistory.slice(0, MAX_HISTORY)) {
      const entry = sanitizeHistoryEntry(rawEntry)
      if (!entry) {
        return {
          ok: false,
          error: { zh: '比赛历史包含损坏条目，已保留当前存档。', en: 'Corrupted match history entry. Existing save preserved.' },
        }
      }
      matchHistory.push(entry)
    }
  }

  const save: SaveData = {
    version: SAVE_VERSION,
    contentVersions: currentContentVersions(),
    levels,
    practice,
    activeMatch,
    matchHistory,
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : new Date().toISOString(),
  }
  return { ok: true, save, preferences }
}

export function commitImportedSave(
  store: StorageLike | null,
  save: SaveData,
  preferences: SavePreferences | null,
): boolean {
  if (!persistSave(store, save)) return false
  if (store) {
    // Sync legacy Chapter 1 keys so older readers stay consistent.
    for (const [levelId, key] of legacyChapterOneKeys) {
      const rec = save.levels[levelId]
      try {
        if (rec) store.setItem(key, String(rec.bestPoints))
        else store.removeItem?.(key)
      } catch {
        /* Ignore storage errors. */
      }
    }
    if (preferences) {
      try {
        store.setItem('bisect:lang', preferences.lang)
        store.setItem('bisect:quality', preferences.quality)
        store.setItem('mute', preferences.muted ? 'yes' : 'no')
        store.setItem('bisect:feedback', JSON.stringify(preferences.feedback))
      } catch {
        /* Ignore storage errors. */
      }
    }
  }
  return true
}

/**
 * Clears all solo campaign progress, practice high scores, active match, and match history
 * (including legacy best-score keys) while keeping user preferences (language, quality, audio).
 */
export function resetProgress(store: StorageLike | null): { save: SaveData; persisted: boolean } {
  const fresh = emptySave()
  if (store) {
    const keysToRemove = new Set<string>(legacyChapterOneKeys.map(([, key]) => key))
    try {
      if (typeof store.length === 'number' && typeof store.key === 'function') {
        for (let i = 0; i < store.length; i++) {
          const k = store.key(i)
          if (k && (k === 'best' || k.startsWith('best:'))) keysToRemove.add(k)
        }
      }
    } catch {
      /* Ignore storage enumeration errors. */
    }
    for (const key of keysToRemove) {
      try {
        store.removeItem?.(key)
      } catch {
        /* Ignore storage errors. */
      }
    }
  }
  const persisted = persistSave(store, fresh)
  return { save: fresh, persisted }
}
