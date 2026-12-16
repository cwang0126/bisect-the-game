import type { Language } from './language'
import type { Result } from './model'
import { items, kinds, randomSeed, type Kind, type Scenario } from './scenario'

export type ScoringMode = 'points' | 'pk'
export type LineupOrder = 'sequential' | 'shuffle'
export type MatchPreset = 'quick' | 'team' | 'custom'
export type MatchPhase = 'handoff' | 'playing' | 'turn-locked' | 'reveal' | 'round-result' | 'summary'

export type TeamPaletteEntry = {
  id: string
  color: string
  badge: string
  name: { zh: string; en: string }
}

// Distinct colors paired with non-color geometric symbols so teams stay distinguishable without relying on color alone.
export const teamPalette: readonly TeamPaletteEntry[] = [
  { id: 'red', color: '#e53935', badge: '●', name: { zh: '红队', en: 'Red Team' } },
  { id: 'blue', color: '#1976d2', badge: '▲', name: { zh: '蓝队', en: 'Blue Team' } },
  { id: 'green', color: '#2e8b44', badge: '■', name: { zh: '绿队', en: 'Green Team' } },
  { id: 'orange', color: '#e87a00', badge: '◆', name: { zh: '橙队', en: 'Orange Team' } },
  { id: 'purple', color: '#8434c9', badge: '★', name: { zh: '紫队', en: 'Purple Team' } },
  { id: 'teal', color: '#008c99', badge: '✚', name: { zh: '青队', en: 'Teal Team' } },
  { id: 'pink', color: '#cf2a74', badge: '⬟', name: { zh: '粉队', en: 'Pink Team' } },
  { id: 'brown', color: '#795036', badge: '✦', name: { zh: '棕队', en: 'Brown Team' } },
]

export const MIN_TEAMS = 2
export const MAX_TEAMS = 8
export const MIN_TEAM_SIZE = 1
export const MAX_TEAM_SIZE = 8
export const MIN_ROUNDS = 1
export const MAX_ROUNDS = 30
export const MIN_TIME_LIMIT = 15
export const MAX_TIME_LIMIT = 120
export const MIN_TOOL_LIMIT = 0
export const MAX_TOOL_LIMIT = 10

export type TeamConfig = {
  id: string
  name: string
  color: string
  badge: string
  members: string[]
}

export type MatchConfig = {
  preset: MatchPreset
  teams: TeamConfig[]
  teamSize: number
  scoring: ScoringMode
  rounds: number
  lineupOrder: LineupOrder
  timeLimit: number | null
  toolLimit: number | null
  itemPool: Kind[]
  allowReview: boolean
}

export type ConfigIssueCode =
  | 'team-count'
  | 'team-size'
  | 'uneven-teams'
  | 'duplicate-team-id'
  | 'empty-team-name'
  | 'empty-member-name'
  | 'rounds'
  | 'time-limit'
  | 'tool-limit'
  | 'empty-pool'
  | 'invalid-item'
  | 'invalid-scoring'
  | 'invalid-order'

export type ConfigIssue = {
  code: ConfigIssueCode
  message: { zh: string; en: string }
}

export type PoseTuple = {
  position: [number, number, number]
  rotation: [number, number, number, number]
}

export type ViewTuple = {
  yaw: number
  pitch: number
  zoom: number
}

export type RoundItemSnapshot = {
  kind: Kind
  seed: number
  contentVersion: number
  difficulty: number
  initialPose: PoseTuple | null
  totalCg: number | null
}

export type TurnSlot = {
  teamId: string
  playerIndex: number
  playerName: string
}

export type TeamSubmission = {
  attemptId: string
  teamId: string
  playerIndex: number
  playerName: string
  status: 'sliced' | 'timeout'
  plane: [number, number, number, number] | null
  pose: PoseTuple | null
  cameraRotation: [number, number, number, number] | null
  view: ViewTuple | null
  result: Result | null
  weights: number[]
  pointsCp: number
  inputTimeMs: number
  remainingMs: number | null
  submittedAt: number
}

export type RoundTeamOutcome = {
  teamId: string
  playerName: string
  rank: number
  status: 'sliced' | 'timeout'
  pointsCp: number
  diffCg: number | null
  lostCg: number
  deduction: number
  pieceCount: number
  grade: Result['grade'] | null
  deltaPointsCp: number
  deltaPkWins: number
  isWinner: boolean
}

export type RoundSettlement = {
  roundNumber: number
  isTiebreaker: boolean
  allTimeout: boolean
  winnerTeamIds: string[]
  outcomes: RoundTeamOutcome[]
  settledAt: number
}

export type RoundState = {
  number: number
  isTiebreaker: boolean
  tiebreakerIndex: number
  activeTeamIds: string[]
  item: RoundItemSnapshot
  order: TurnSlot[]
  submissions: Record<string, TeamSubmission>
  settled: boolean
  settlement: RoundSettlement | null
}

export type TeamStanding = {
  teamId: string
  totalPointsCp: number
  pkWins: number
  roundWins: number
  validSlices: number
  timeouts: number
  bestCutCp: number
}

export type TurnCheckpoint = {
  remainingMs: number | null
  toolsUsed: number
  pausedMask: boolean
}

export type HandoffNotice = {
  teamId: string
  playerName: string
  reason: 'sliced' | 'timeout'
}

export type MatchState = {
  id: string
  version: 1
  config: MatchConfig
  scheduleSeed: number
  createdAt: number
  updatedAt: number
  phase: MatchPhase
  roundIndex: number
  turnIndex: number
  revealIndex: number
  turn: TurnCheckpoint
  lastHandoff?: HandoffNotice | null
  rounds: RoundState[]
  standings: Record<string, TeamStanding>
  winnerTeamId: string | null
  wonByTiebreaker: boolean
  historyRecorded: boolean
}

export type MatchHistoryEntry = {
  id: string
  finishedAt: number
  preset: MatchPreset
  scoring: ScoringMode
  regularRounds: number
  tiebreakerRounds: number
  teamSize: number
  winnerTeamId: string
  winnerName: string
  winnerBadge: string
  winnerColor: string
  wonByTiebreaker: boolean
  standings: Array<{
    teamId: string
    name: string
    badge: string
    color: string
    totalPointsCp: number
    pkWins: number
  }>
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function formatCentipoints(cp: number) {
  return (cp / 100).toFixed(2)
}

export function defaultTeams(teamCount: number, teamSize: number, lang: Language): TeamConfig[] {
  const count = Math.max(MIN_TEAMS, Math.min(MAX_TEAMS, Math.trunc(teamCount)))
  const size = Math.max(MIN_TEAM_SIZE, Math.min(MAX_TEAM_SIZE, Math.trunc(teamSize)))
  const teams: TeamConfig[] = []
  let playerNum = 1
  for (let i = 0; i < count; i++) {
    const entry = teamPalette[i % teamPalette.length]
    const members: string[] = []
    for (let j = 0; j < size; j++) {
      members.push('Player ' + playerNum++)
    }
    teams.push({
      id: 'team-' + (i + 1),
      name: entry.name[lang],
      color: entry.color,
      badge: entry.badge,
      members,
    })
  }
  return teams
}

export function createPresetConfig(preset: MatchPreset, lang: Language): MatchConfig {
  if (preset === 'quick') {
    return {
      preset: 'quick',
      teams: defaultTeams(2, 1, lang),
      teamSize: 1,
      scoring: 'pk',
      rounds: 3,
      lineupOrder: 'sequential',
      timeLimit: 45,
      toolLimit: 3,
      itemPool: [...kinds],
      allowReview: true,
    }
  }
  if (preset === 'team') {
    return {
      preset: 'team',
      teams: defaultTeams(2, 2, lang),
      teamSize: 2,
      scoring: 'pk',
      rounds: 5,
      lineupOrder: 'sequential',
      timeLimit: 45,
      toolLimit: 3,
      itemPool: [...kinds],
      allowReview: true,
    }
  }
  return {
    preset: 'custom',
    teams: defaultTeams(2, 1, lang),
    teamSize: 1,
    scoring: 'pk',
    rounds: 5,
    lineupOrder: 'sequential',
    timeLimit: 45,
    toolLimit: 3,
    itemPool: [...kinds],
    allowReview: true,
  }
}

export function validateEqualRoster(totalPlayers: number, teamCount: number): ConfigIssue | null {
  if (!Number.isInteger(teamCount) || teamCount < MIN_TEAMS || teamCount > MAX_TEAMS) {
    return {
      code: 'team-count',
      message: {
        zh: `队伍数量需在 ${MIN_TEAMS}～${MAX_TEAMS} 队之间`,
        en: `Team count must be between ${MIN_TEAMS} and ${MAX_TEAMS}.`,
      },
    }
  }
  if (!Number.isInteger(totalPlayers) || totalPlayers < teamCount || totalPlayers % teamCount !== 0) {
    return {
      code: 'uneven-teams',
      message: {
        zh: `总人数（${totalPlayers}）必须能被 ${teamCount} 队整除，且每队至少 1 人`,
        en: `Total players (${totalPlayers}) must divide evenly into ${teamCount} teams.`,
      },
    }
  }
  const perTeam = totalPlayers / teamCount
  if (perTeam < MIN_TEAM_SIZE || perTeam > MAX_TEAM_SIZE) {
    return {
      code: 'team-size',
      message: {
        zh: `每队人数需在 ${MIN_TEAM_SIZE}～${MAX_TEAM_SIZE} 人之间（当前为 ${perTeam} 人）`,
        en: `Each team must have ${MIN_TEAM_SIZE}–${MAX_TEAM_SIZE} players (currently ${perTeam}).`,
      },
    }
  }
  return null
}

export function resizeTeams(
  current: readonly TeamConfig[],
  teamCount: number,
  teamSize: number,
  lang: Language,
): TeamConfig[] {
  const count = Math.max(MIN_TEAMS, Math.min(MAX_TEAMS, Math.trunc(teamCount)))
  const size = Math.max(MIN_TEAM_SIZE, Math.min(MAX_TEAM_SIZE, Math.trunc(teamSize)))
  const usedNames = new Set<string>()
  const out: TeamConfig[] = []
  let nextPlayer = 1
  const claimDefault = () => {
    while (usedNames.has('Player ' + nextPlayer)) nextPlayer++
    const name = 'Player ' + nextPlayer++
    usedNames.add(name)
    return name
  }
  for (let i = 0; i < count; i++) {
    const existing = current[i]
    const palette = teamPalette[i % teamPalette.length]
    const members: string[] = []
    for (let j = 0; j < size; j++) {
      const kept = existing?.members[j]?.trim()
      if (kept) {
        members.push(kept)
        usedNames.add(kept)
      } else {
        members.push('')
      }
    }
    out.push({
      id: existing?.id || 'team-' + (i + 1),
      name: existing?.name?.trim() || palette.name[lang],
      color: existing?.color || palette.color,
      badge: existing?.badge || palette.badge,
      members,
    })
  }
  for (const team of out) {
    for (let j = 0; j < team.members.length; j++) {
      if (!team.members[j]) team.members[j] = claimDefault()
    }
  }
  return out
}

export function assignPlayersRandomly(
  teams: readonly TeamConfig[],
  players: readonly string[],
  seed = randomSeed([]),
): TeamConfig[] {
  const issue = validateEqualRoster(players.length, teams.length)
  if (issue) throw new RangeError(issue.message.en)
  const pool = players.map((p, i) => p.trim() || 'Player ' + (i + 1))
  const rng = mulberry32(seed)
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  const size = pool.length / teams.length
  return teams.map((team, idx) => ({
    ...team,
    members: pool.slice(idx * size, (idx + 1) * size),
  }))
}

export function validateMatchConfig(
  config: MatchConfig,
  options?: { allowShortTime?: boolean },
): ConfigIssue[] {
  const issues: ConfigIssue[] = []
  if (!Array.isArray(config.teams) || config.teams.length < MIN_TEAMS || config.teams.length > MAX_TEAMS) {
    issues.push({
      code: 'team-count',
      message: {
        zh: `队伍数量需为 ${MIN_TEAMS}～${MAX_TEAMS} 队`,
        en: `Number of teams must be ${MIN_TEAMS}–${MAX_TEAMS}.`,
      },
    })
  }
  if (!Number.isInteger(config.teamSize) || config.teamSize < MIN_TEAM_SIZE || config.teamSize > MAX_TEAM_SIZE) {
    issues.push({
      code: 'team-size',
      message: {
        zh: `每队人数需为 ${MIN_TEAM_SIZE}～${MAX_TEAM_SIZE} 人`,
        en: `Players per team must be ${MIN_TEAM_SIZE}–${MAX_TEAM_SIZE}.`,
      },
    })
  }
  const seenIds = new Set<string>()
  for (const team of config.teams ?? []) {
    if (!team.id || seenIds.has(team.id)) {
      issues.push({
        code: 'duplicate-team-id',
        message: { zh: '存在重复或无效的队伍编号', en: 'Duplicate or invalid team ID.' },
      })
      break
    }
    seenIds.add(team.id)
    if (!team.name || !team.name.trim()) {
      issues.push({
        code: 'empty-team-name',
        message: { zh: '所有队伍名称不能为空', en: 'Every team must have a name.' },
      })
      break
    }
    if (!Array.isArray(team.members) || team.members.length !== config.teamSize) {
      issues.push({
        code: 'uneven-teams',
        message: {
          zh: '所有队伍人数必须完全相等',
          en: 'All teams must have the exact same number of players.',
        },
      })
      break
    }
    if (team.members.some((m) => typeof m !== 'string' || !m.trim())) {
      issues.push({
        code: 'empty-member-name',
        message: { zh: '所有参赛者昵称不能为空', en: 'Every player must have a nickname.' },
      })
      break
    }
  }
  if (config.scoring !== 'points' && config.scoring !== 'pk') {
    issues.push({
      code: 'invalid-scoring',
      message: { zh: '无效的赛制选项', en: 'Invalid scoring mode.' },
    })
  }
  if (config.lineupOrder !== 'sequential' && config.lineupOrder !== 'shuffle') {
    issues.push({
      code: 'invalid-order',
      message: { zh: '无效的队内出场方式', en: 'Invalid intra-team order.' },
    })
  }
  if (!Number.isInteger(config.rounds) || config.rounds < MIN_ROUNDS || config.rounds > MAX_ROUNDS) {
    issues.push({
      code: 'rounds',
      message: {
        zh: `比赛轮数需为 ${MIN_ROUNDS}～${MAX_ROUNDS} 轮`,
        en: `Rounds must be between ${MIN_ROUNDS} and ${MAX_ROUNDS}.`,
      },
    })
  }
  if (config.timeLimit !== null) {
    const minTime = options?.allowShortTime ? 1 : MIN_TIME_LIMIT
    if (!Number.isInteger(config.timeLimit) || config.timeLimit < minTime || config.timeLimit > MAX_TIME_LIMIT) {
      issues.push({
        code: 'time-limit',
        message: {
          zh: `每次操作时间需为 ${MIN_TIME_LIMIT}～${MAX_TIME_LIMIT} 秒或无限`,
          en: `Turn time must be ${MIN_TIME_LIMIT}–${MAX_TIME_LIMIT}s or unlimited.`,
        },
      })
    }
  }
  if (
    config.toolLimit !== null &&
    (!Number.isInteger(config.toolLimit) || config.toolLimit < MIN_TOOL_LIMIT || config.toolLimit > MAX_TOOL_LIMIT)
  ) {
    issues.push({
      code: 'tool-limit',
      message: {
        zh: `工具次数需为 ${MIN_TOOL_LIMIT}～${MAX_TOOL_LIMIT} 次或无限`,
        en: `Tool uses must be ${MIN_TOOL_LIMIT}–${MAX_TOOL_LIMIT} or unlimited.`,
      },
    })
  }
  if (!Array.isArray(config.itemPool) || config.itemPool.length === 0) {
    issues.push({
      code: 'empty-pool',
      message: { zh: '请至少选择一种食材加入物品池', en: 'Select at least one fruit for the item pool.' },
    })
  } else if (config.itemPool.some((k) => !Object.hasOwn(items, k))) {
    issues.push({
      code: 'invalid-item',
      message: { zh: '物品池包含无效食材', en: 'Item pool contains an unknown fruit.' },
    })
  }
  return issues
}

// Per-team deterministic cycle permutation: every team member appears once per cycle before reshuffling.
export function memberIndexForRound(
  teamIndex: number,
  teamSize: number,
  roundIndexZeroBased: number,
  lineupOrder: LineupOrder,
  scheduleSeed: number,
) {
  if (teamSize <= 1) return 0
  const posInCycle = roundIndexZeroBased % teamSize
  if (lineupOrder === 'sequential') return posInCycle
  const cycle = Math.floor(roundIndexZeroBased / teamSize)
  const deck = Array.from({ length: teamSize }, (_, i) => i)
  const mixed = (scheduleSeed ^ Math.imul(teamIndex + 1, 0x9e3779b1) ^ Math.imul(cycle + 1, 0x85ebca6b)) >>> 0
  const rng = mulberry32(mixed)
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck[posInCycle]
}

export function roundTurnOrder(
  config: MatchConfig,
  activeTeamIds: readonly string[],
  roundIndexZeroBased: number,
  scheduleSeed: number,
): TurnSlot[] {
  const n = activeTeamIds.length
  const startOffset = n > 0 ? roundIndexZeroBased % n : 0
  const order: TurnSlot[] = []
  for (let i = 0; i < n; i++) {
    const teamId = activeTeamIds[(startOffset + i) % n]
    const teamIndex = config.teams.findIndex((t) => t.id === teamId)
    const team = config.teams[teamIndex]
    const playerIndex = memberIndexForRound(
      teamIndex,
      config.teamSize,
      roundIndexZeroBased,
      config.lineupOrder,
      scheduleSeed,
    )
    order.push({
      teamId,
      playerIndex,
      playerName: team.members[playerIndex],
    })
  }
  return order
}

export type LineupPreviewRow = {
  roundNumber: number
  slots: TurnSlot[]
}

export function buildLineupPreview(config: MatchConfig, scheduleSeed: number): LineupPreviewRow[] {
  const activeIds = config.teams.map((t) => t.id)
  const rows: LineupPreviewRow[] = []
  for (let r = 0; r < config.rounds; r++) {
    rows.push({
      roundNumber: r + 1,
      slots: roundTurnOrder(config, activeIds, r, scheduleSeed),
    })
  }
  return rows
}

function pickRoundItem(
  itemPool: readonly Kind[],
  roundIndexZeroBased: number,
  scheduleSeed: number,
  prevKind: Kind | null,
  override?: { kind?: Kind; seed?: number },
): RoundItemSnapshot {
  const uniquePool = [...new Set(itemPool)]
  const rng = mulberry32((scheduleSeed ^ Math.imul(roundIndexZeroBased + 1, 0xc2b2ae35)) >>> 0)
  let kind: Kind
  if (override?.kind && Object.hasOwn(items, override.kind)) {
    kind = override.kind
  } else {
    const candidates =
      uniquePool.length > 1 && prevKind ? uniquePool.filter((k) => k !== prevKind) : uniquePool
    kind = candidates[Math.floor(rng() * candidates.length)]
  }
  const seed =
    override?.seed !== undefined
      ? override.seed >>> 0
      : Math.floor(rng() * 0xfffffff0) + 100
  const safeSeed = seed === items[kind].levelSeed ? ((seed + 1) >>> 0) : seed
  return {
    kind,
    seed: safeSeed,
    contentVersion: items[kind].version,
    difficulty: items[kind].difficulty,
    initialPose: null,
    totalCg: null,
  }
}

export function roundScenario(round: RoundState, config: MatchConfig): Scenario {
  return {
    kind: round.item.kind,
    seed: round.item.seed,
    difficulty: round.item.difficulty,
    chapter: 1,
    levelId: null,
    timeLimit: config.timeLimit,
    toolLimit: config.toolLimit === null ? Infinity : config.toolLimit,
    practice: false,
  }
}

export function createMatch(
  config: MatchConfig,
  options?: {
    scheduleSeed?: number
    id?: string
    now?: number
    firstRoundItem?: { kind?: Kind; seed?: number }
    allowShortTime?: boolean
  },
): MatchState {
  const issues = validateMatchConfig(config, { allowShortTime: options?.allowShortTime })
  if (issues.length > 0) throw new RangeError(issues[0].message.en)
  const cleanConfig: MatchConfig = {
    ...config,
    itemPool: [...new Set(config.itemPool)],
    teams: config.teams.map((t) => ({
      ...t,
      name: t.name.trim(),
      members: t.members.map((m) => m.trim()),
    })),
  }
  const now = options?.now ?? Date.now()
  const scheduleSeed = (options?.scheduleSeed ?? randomSeed([])) >>> 0
  const activeTeamIds = cleanConfig.teams.map((t) => t.id)
  const firstRound: RoundState = {
    number: 1,
    isTiebreaker: false,
    tiebreakerIndex: 0,
    activeTeamIds,
    item: pickRoundItem(cleanConfig.itemPool, 0, scheduleSeed, null, options?.firstRoundItem),
    order: roundTurnOrder(cleanConfig, activeTeamIds, 0, scheduleSeed),
    submissions: {},
    settled: false,
    settlement: null,
  }
  const standings: Record<string, TeamStanding> = {}
  for (const team of cleanConfig.teams) {
    standings[team.id] = {
      teamId: team.id,
      totalPointsCp: 0,
      pkWins: 0,
      roundWins: 0,
      validSlices: 0,
      timeouts: 0,
      bestCutCp: 0,
    }
  }
  return {
    id: options?.id ?? 'match-' + now.toString(36) + '-' + (scheduleSeed & 0xffff).toString(36),
    version: 1,
    config: cleanConfig,
    scheduleSeed,
    createdAt: now,
    updatedAt: now,
    phase: 'handoff',
    roundIndex: 0,
    turnIndex: 0,
    revealIndex: 0,
    turn: {
      remainingMs: cleanConfig.timeLimit !== null ? cleanConfig.timeLimit * 1000 : null,
      toolsUsed: 0,
      pausedMask: false,
    },
    lastHandoff: null,
    rounds: [firstRound],
    standings,
    winnerTeamId: null,
    wonByTiebreaker: false,
    historyRecorded: false,
  }
}

export function currentRound(match: MatchState): RoundState {
  return match.rounds[match.roundIndex]
}

export function currentSlot(match: MatchState): TurnSlot | null {
  const round = currentRound(match)
  return round?.order[match.turnIndex] ?? null
}

export function teamById(match: MatchState, teamId: string): TeamConfig | undefined {
  return match.config.teams.find((t) => t.id === teamId)
}

export function beginTurn(match: MatchState, now = Date.now()): MatchState {
  if (match.phase !== 'handoff') return match
  return {
    ...match,
    phase: 'playing',
    updatedAt: now,
    lastHandoff: null,
    turn: {
      remainingMs: match.config.timeLimit !== null ? match.config.timeLimit * 1000 : null,
      toolsUsed: 0,
      pausedMask: false,
    },
  }
}

export function updateTurnCheckpoint(
  match: MatchState,
  patch: Partial<TurnCheckpoint>,
  now = Date.now(),
): MatchState {
  if (match.phase !== 'playing') return match
  return {
    ...match,
    updatedAt: now,
    turn: {
      ...match.turn,
      ...patch,
    },
  }
}

export function recordInitialSnapshot(
  match: MatchState,
  initialPose: PoseTuple,
  totalCg: number,
): MatchState {
  const round = currentRound(match)
  if (!round || round.item.initialPose) return match
  const updatedRound: RoundState = {
    ...round,
    item: {
      ...round.item,
      initialPose,
      totalCg,
    },
  }
  const rounds = match.rounds.slice()
  rounds[match.roundIndex] = updatedRound
  return { ...match, rounds }
}

export type SubmitSliceInput = {
  plane: [number, number, number, number]
  pose: PoseTuple
  cameraRotation: [number, number, number, number] | null
  view: ViewTuple | null
  result: Result
  weights: number[]
  inputTimeMs: number
  remainingMs: number | null
  now?: number
}

// Immutable per-team submission: once a team has submitted in a round, duplicate calls are ignored.
export function submitSlice(match: MatchState, input: SubmitSliceInput): MatchState {
  if (match.phase !== 'playing') return match
  const round = currentRound(match)
  const slot = currentSlot(match)
  if (!round || !slot) return match
  if (round.submissions[slot.teamId]) return match

  const now = input.now ?? Date.now()
  const pointsCp = Math.round(input.result.points * 100)
  const submission: TeamSubmission = {
    attemptId: 'r' + round.number + '-' + slot.teamId,
    teamId: slot.teamId,
    playerIndex: slot.playerIndex,
    playerName: slot.playerName,
    status: 'sliced',
    plane: [...input.plane],
    pose: {
      position: [...input.pose.position],
      rotation: [...input.pose.rotation],
    },
    cameraRotation: input.cameraRotation ? [...input.cameraRotation] : null,
    view: input.view ? { ...input.view } : null,
    result: { ...input.result },
    weights: [...input.weights],
    pointsCp,
    inputTimeMs: input.inputTimeMs,
    remainingMs: input.remainingMs,
    submittedAt: now,
  }
  const updatedRound: RoundState = {
    ...round,
    submissions: {
      ...round.submissions,
      [slot.teamId]: submission,
    },
  }
  const rounds = match.rounds.slice()
  rounds[match.roundIndex] = updatedRound
  const lastHandoff: HandoffNotice = {
    teamId: slot.teamId,
    playerName: slot.playerName,
    reason: 'sliced',
  }
  const nextTurn = match.turnIndex + 1
  if (nextTurn < round.order.length) {
    return {
      ...match,
      phase: 'handoff',
      turnIndex: nextTurn,
      updatedAt: now,
      lastHandoff,
      turn: {
        remainingMs: match.config.timeLimit !== null ? match.config.timeLimit * 1000 : null,
        toolsUsed: 0,
        pausedMask: false,
      },
      rounds,
    }
  }
  return {
    ...match,
    phase: 'reveal',
    revealIndex: 0,
    updatedAt: now,
    lastHandoff,
    turn: {
      remainingMs: input.remainingMs,
      toolsUsed: match.turn.toolsUsed,
      pausedMask: false,
    },
    rounds,
  }
}

export function submitTimeout(match: MatchState, now = Date.now()): MatchState {
  if (match.phase !== 'playing') return match
  const round = currentRound(match)
  const slot = currentSlot(match)
  if (!round || !slot) return match
  if (round.submissions[slot.teamId]) return match

  const submission: TeamSubmission = {
    attemptId: 'r' + round.number + '-' + slot.teamId,
    teamId: slot.teamId,
    playerIndex: slot.playerIndex,
    playerName: slot.playerName,
    status: 'timeout',
    plane: null,
    pose: null,
    cameraRotation: null,
    view: null,
    result: null,
    weights: [],
    pointsCp: 0,
    inputTimeMs: 0,
    remainingMs: 0,
    submittedAt: now,
  }
  const updatedRound: RoundState = {
    ...round,
    submissions: {
      ...round.submissions,
      [slot.teamId]: submission,
    },
  }
  const rounds = match.rounds.slice()
  rounds[match.roundIndex] = updatedRound
  const lastHandoff: HandoffNotice = {
    teamId: slot.teamId,
    playerName: slot.playerName,
    reason: 'timeout',
  }
  const nextTurn = match.turnIndex + 1
  if (nextTurn < round.order.length) {
    return {
      ...match,
      phase: 'handoff',
      turnIndex: nextTurn,
      updatedAt: now,
      lastHandoff,
      turn: {
        remainingMs: match.config.timeLimit !== null ? match.config.timeLimit * 1000 : null,
        toolsUsed: 0,
        pausedMask: false,
      },
      rounds,
    }
  }
  return {
    ...match,
    phase: 'reveal',
    revealIndex: 0,
    updatedAt: now,
    lastHandoff,
    turn: {
      remainingMs: 0,
      toolsUsed: match.turn.toolsUsed,
      pausedMask: false,
    },
    rounds,
  }
}

export function proceedAfterLock(match: MatchState, now = Date.now()): MatchState {
  if (match.phase !== 'turn-locked') return match
  const round = currentRound(match)
  if (!round) return match
  const nextTurn = match.turnIndex + 1
  if (nextTurn < round.order.length) {
    return {
      ...match,
      phase: 'handoff',
      turnIndex: nextTurn,
      updatedAt: now,
      turn: {
        remainingMs: match.config.timeLimit !== null ? match.config.timeLimit * 1000 : null,
        toolsUsed: 0,
        pausedMask: false,
      },
    }
  }
  return {
    ...match,
    phase: 'reveal',
    revealIndex: 0,
    updatedAt: now,
  }
}

export function advanceReveal(match: MatchState, now = Date.now()): MatchState {
  if (match.phase !== 'reveal') return match
  const round = currentRound(match)
  if (!round) return match
  const next = match.revealIndex + 1
  if (next < round.order.length) {
    return {
      ...match,
      revealIndex: next,
      updatedAt: now,
    }
  }
  return settleRound(match, now)
}

export type LiveLeader = {
  teamIds: string[]
  pointsCp: number
} | null

// Strictly computes the leading team(s) from the revealed prefix only (zero peeking ahead).
export function liveLeader(round: RoundState, revealedCount: number): LiveLeader {
  const limit = Math.max(0, Math.min(revealedCount, round.order.length))
  let bestCp = -1
  let leaders: string[] = []
  for (let i = 0; i < limit; i++) {
    const slot = round.order[i]
    const sub = round.submissions[slot.teamId]
    if (!sub || sub.status !== 'sliced') continue
    if (sub.pointsCp > bestCp) {
      bestCp = sub.pointsCp
      leaders = [slot.teamId]
    } else if (sub.pointsCp === bestCp) {
      leaders.push(slot.teamId)
    }
  }
  return leaders.length > 0 ? { teamIds: leaders, pointsCp: bestCp } : null
}

// Idempotent single-entry round settlement: safe under double-click, skip-all, or page reload.
export function settleRound(match: MatchState, now = Date.now()): MatchState {
  const round = currentRound(match)
  if (!round) return match
  if (round.settled) {
    return match.phase === 'round-result' || match.phase === 'summary'
      ? match
      : { ...match, phase: 'round-result', updatedAt: now }
  }
  const allSubmitted = round.activeTeamIds.every((id) => Boolean(round.submissions[id]))
  if (!allSubmitted) return match

  const validSubs = round.activeTeamIds
    .map((id) => round.submissions[id])
    .filter((sub) => sub.status === 'sliced')
  const allTimeout = validSubs.length === 0
  const maxValidCp = allTimeout ? -1 : Math.max(...validSubs.map((s) => s.pointsCp))
  const winnerTeamIds = allTimeout
    ? []
    : round.activeTeamIds.filter((id) => {
        const sub = round.submissions[id]
        return sub.status === 'sliced' && sub.pointsCp === maxValidCp
      })
  const winnerSet = new Set(winnerTeamIds)

  const sortedIds = [...round.activeTeamIds].sort((a, b) => {
    const sa = round.submissions[a]
    const sb = round.submissions[b]
    if (sa.status !== sb.status) return sa.status === 'sliced' ? -1 : 1
    if (sb.pointsCp !== sa.pointsCp) return sb.pointsCp - sa.pointsCp
    return round.order.findIndex((s) => s.teamId === a) - round.order.findIndex((s) => s.teamId === b)
  })

  const outcomes: RoundTeamOutcome[] = []
  let prevRank = 1
  for (let i = 0; i < sortedIds.length; i++) {
    const id = sortedIds[i]
    const sub = round.submissions[id]
    let rank = i + 1
    if (i > 0) {
      const prevSub = round.submissions[sortedIds[i - 1]]
      if (prevSub.status === sub.status && prevSub.pointsCp === sub.pointsCp) rank = prevRank
    }
    prevRank = rank
    const isWinner = winnerSet.has(id)
    const isRegular = !round.isTiebreaker
    const deltaPointsCp = isRegular && sub.status === 'sliced' ? sub.pointsCp : 0
    const deltaPkWins = isRegular && match.config.scoring === 'pk' && isWinner ? 1 : 0
    outcomes.push({
      teamId: id,
      playerName: sub.playerName,
      rank,
      status: sub.status,
      pointsCp: sub.pointsCp,
      diffCg: sub.result ? sub.result.diff : null,
      lostCg: sub.result ? sub.result.lost : 0,
      deduction: sub.result ? sub.result.deduction : 0,
      pieceCount: sub.result ? sub.result.count : 0,
      grade: sub.result ? sub.result.grade : null,
      deltaPointsCp,
      deltaPkWins,
      isWinner,
    })
  }

  const nextStandings: Record<string, TeamStanding> = {}
  for (const [id, st] of Object.entries(match.standings)) {
    nextStandings[id] = { ...st }
  }
  // Regular rounds update match standings; tiebreakers are recorded separately without mutating regular totals.
  if (!round.isTiebreaker) {
    for (const out of outcomes) {
      const st = nextStandings[out.teamId]
      if (!st) continue
      st.totalPointsCp += out.deltaPointsCp
      st.pkWins += out.deltaPkWins
      if (out.isWinner) st.roundWins += 1
      if (out.status === 'sliced') {
        st.validSlices += 1
        if (out.pointsCp > st.bestCutCp) st.bestCutCp = out.pointsCp
      } else {
        st.timeouts += 1
      }
    }
  }

  const settlement: RoundSettlement = {
    roundNumber: round.number,
    isTiebreaker: round.isTiebreaker,
    allTimeout,
    winnerTeamIds,
    outcomes,
    settledAt: now,
  }
  const updatedRound: RoundState = {
    ...round,
    settled: true,
    settlement,
  }
  const rounds = match.rounds.slice()
  rounds[match.roundIndex] = updatedRound
  return {
    ...match,
    phase: 'round-result',
    updatedAt: now,
    lastHandoff: null,
    rounds,
    standings: nextStandings,
  }
}

export function rankedStandings(match: MatchState): Array<TeamStanding & { rank: number }> {
  const scoring = match.config.scoring
  const list = match.config.teams.map((t) => match.standings[t.id])
  list.sort((a, b) => {
    if (match.winnerTeamId) {
      if (a.teamId === match.winnerTeamId) return -1
      if (b.teamId === match.winnerTeamId) return 1
    }
    const primaryA = scoring === 'pk' ? a.pkWins : a.totalPointsCp
    const primaryB = scoring === 'pk' ? b.pkWins : b.totalPointsCp
    if (primaryB !== primaryA) return primaryB - primaryA
    if (b.totalPointsCp !== a.totalPointsCp) return b.totalPointsCp - a.totalPointsCp
    return match.config.teams.findIndex((t) => t.id === a.teamId) - match.config.teams.findIndex((t) => t.id === b.teamId)
  })
  const out: Array<TeamStanding & { rank: number }> = []
  let prevRank = 1
  for (let i = 0; i < list.length; i++) {
    const item = list[i]
    let rank = i + 1
    if (i > 0) {
      const prev = list[i - 1]
      const sameMetric =
        scoring === 'pk' ? prev.pkWins === item.pkWins : prev.totalPointsCp === item.totalPointsCp
      const championBreak = match.winnerTeamId && prev.teamId === match.winnerTeamId
      if (sameMetric && !championBreak) rank = prevRank
    }
    prevRank = rank
    out.push({ ...item, rank })
  }
  return out
}

export function tiedFirstPlaceTeamIds(match: MatchState): string[] {
  const scoring = match.config.scoring
  const values = match.config.teams.map((t) => {
    const st = match.standings[t.id]
    return { id: t.id, metric: scoring === 'pk' ? st.pkWins : st.totalPointsCp }
  })
  const top = Math.max(...values.map((v) => v.metric))
  return values.filter((v) => v.metric === top).map((v) => v.id)
}

export type PostRoundDecision =
  | { kind: 'next-regular'; nextRoundNumber: number }
  | { kind: 'tiebreaker'; teamIds: string[]; tiebreakerIndex: number; replayAllTimeout: boolean }
  | { kind: 'finish'; winnerTeamId: string; wonByTiebreaker: boolean }

export function evaluatePostRound(match: MatchState): PostRoundDecision | null {
  const round = currentRound(match)
  if (!round || !round.settled || !round.settlement) return null

  if (!round.isTiebreaker) {
    if (round.number < match.config.rounds) {
      return { kind: 'next-regular', nextRoundNumber: round.number + 1 }
    }
    const leaders = tiedFirstPlaceTeamIds(match)
    if (leaders.length === 1) {
      return { kind: 'finish', winnerTeamId: leaders[0], wonByTiebreaker: false }
    }
    return {
      kind: 'tiebreaker',
      teamIds: leaders,
      tiebreakerIndex: 1,
      replayAllTimeout: false,
    }
  }

  // Tiebreaker round decision: single-round composite F among active teams decides.
  const { allTimeout, winnerTeamIds } = round.settlement
  if (allTimeout) {
    return {
      kind: 'tiebreaker',
      teamIds: [...round.activeTeamIds],
      tiebreakerIndex: round.tiebreakerIndex + 1,
      replayAllTimeout: true,
    }
  }
  if (winnerTeamIds.length === 1) {
    return { kind: 'finish', winnerTeamId: winnerTeamIds[0], wonByTiebreaker: true }
  }
  return {
    kind: 'tiebreaker',
    teamIds: [...winnerTeamIds],
    tiebreakerIndex: round.tiebreakerIndex + 1,
    replayAllTimeout: false,
  }
}

export function advanceAfterRound(
  match: MatchState,
  options?: { now?: number; nextItem?: { kind?: Kind; seed?: number } },
): MatchState {
  if (match.phase !== 'round-result') return match
  const decision = evaluatePostRound(match)
  if (!decision) return match
  const now = options?.now ?? Date.now()
  const prevRound = currentRound(match)

  if (decision.kind === 'finish') {
    return {
      ...match,
      phase: 'summary',
      winnerTeamId: decision.winnerTeamId,
      wonByTiebreaker: decision.wonByTiebreaker,
      updatedAt: now,
      lastHandoff: null,
    }
  }

  const nextIndex = match.rounds.length
  const isTiebreaker = decision.kind === 'tiebreaker'
  const activeTeamIds = isTiebreaker
    ? decision.teamIds
    : match.config.teams.map((t) => t.id)
  const nextRound: RoundState = {
    number: nextIndex + 1,
    isTiebreaker,
    tiebreakerIndex: isTiebreaker ? decision.tiebreakerIndex : 0,
    activeTeamIds,
    item: pickRoundItem(
      match.config.itemPool,
      nextIndex,
      match.scheduleSeed,
      prevRound.item.kind,
      options?.nextItem,
    ),
    order: roundTurnOrder(match.config, activeTeamIds, nextIndex, match.scheduleSeed),
    submissions: {},
    settled: false,
    settlement: null,
  }
  return {
    ...match,
    phase: 'handoff',
    roundIndex: nextIndex,
    turnIndex: 0,
    revealIndex: 0,
    updatedAt: now,
    lastHandoff: null,
    turn: {
      remainingMs: match.config.timeLimit !== null ? match.config.timeLimit * 1000 : null,
      toolsUsed: 0,
      pausedMask: false,
    },
    rounds: [...match.rounds, nextRound],
  }
}

export function buildMatchHistoryEntry(match: MatchState): MatchHistoryEntry | null {
  if (match.phase !== 'summary' || !match.winnerTeamId) return null
  const winner = teamById(match, match.winnerTeamId)
  if (!winner) return null
  const ranked = rankedStandings(match)
  return {
    id: match.id,
    finishedAt: match.updatedAt,
    preset: match.config.preset,
    scoring: match.config.scoring,
    regularRounds: match.config.rounds,
    tiebreakerRounds: match.rounds.filter((r) => r.isTiebreaker).length,
    teamSize: match.config.teamSize,
    winnerTeamId: winner.id,
    winnerName: winner.name,
    winnerBadge: winner.badge,
    winnerColor: winner.color,
    wonByTiebreaker: match.wonByTiebreaker,
    standings: ranked.map((st) => {
      const t = teamById(match, st.teamId)!
      return {
        teamId: st.teamId,
        name: t.name,
        badge: t.badge,
        color: t.color,
        totalPointsCp: st.totalPointsCp,
        pkWins: st.pkWins,
      }
    }),
  }
}

function isTuple(raw: unknown, len: number): raw is number[] {
  return Array.isArray(raw) && raw.length === len && raw.every((n) => typeof n === 'number' && Number.isFinite(n))
}

function isNonNegInt(raw: unknown): raw is number {
  return typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0
}

// Strict validator for persisted/imported MatchState; forces pausedMask when restoring mid-turn.
export function validateMatchState(raw: unknown, options?: { allowShortTime?: boolean }): MatchState | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  if (m.version !== 1 || typeof m.id !== 'string' || !m.id) return null
  if (!isNonNegInt(m.scheduleSeed) || m.scheduleSeed > 0xffffffff) return null
  if (typeof m.createdAt !== 'number' || !Number.isFinite(m.createdAt)) return null
  if (typeof m.updatedAt !== 'number' || !Number.isFinite(m.updatedAt)) return null
  const phases: MatchPhase[] = ['handoff', 'playing', 'turn-locked', 'reveal', 'round-result', 'summary']
  if (typeof m.phase !== 'string' || !phases.includes(m.phase as MatchPhase)) return null
  if (!m.config || typeof m.config !== 'object') return null

  const cfg = m.config as MatchConfig
  const issues = validateMatchConfig(cfg, { allowShortTime: options?.allowShortTime })
  if (issues.length > 0) return null
  const teamIds = new Set(cfg.teams.map((t) => t.id))

  if (!Array.isArray(m.rounds) || m.rounds.length === 0 || m.rounds.length > MAX_ROUNDS + 30) return null
  if (!isNonNegInt(m.roundIndex) || m.roundIndex >= m.rounds.length) return null

  for (let idx = 0; idx < m.rounds.length; idx++) {
    const r = m.rounds[idx] as Record<string, unknown>
    if (!r || typeof r !== 'object') return null
    if (r.number !== idx + 1 || typeof r.isTiebreaker !== 'boolean' || !isNonNegInt(r.tiebreakerIndex)) return null
    if (!Array.isArray(r.activeTeamIds) || r.activeTeamIds.length === 0) return null
    const activeSet = new Set<string>()
    for (const tid of r.activeTeamIds) {
      if (typeof tid !== 'string' || !teamIds.has(tid) || activeSet.has(tid)) return null
      activeSet.add(tid)
    }
    const item = r.item as Record<string, unknown> | undefined
    if (!item || typeof item !== 'object') return null
    if (typeof item.kind !== 'string' || !Object.hasOwn(items, item.kind)) return null
    const spec = items[item.kind as Kind]
    if (!isNonNegInt(item.seed) || item.seed > 0xffffffff) return null
    if (!isNonNegInt(item.contentVersion) || item.contentVersion < 1 || item.contentVersion > spec.version) return null
    if (typeof item.difficulty !== 'number' || item.difficulty !== spec.difficulty) return null
    if (item.initialPose !== null) {
      const p = item.initialPose as Record<string, unknown>
      if (!p || !isTuple(p.position, 3) || !isTuple(p.rotation, 4)) return null
    }
    if (item.totalCg !== null && !isNonNegInt(item.totalCg)) return null

    if (!Array.isArray(r.order) || r.order.length !== activeSet.size) return null
    for (const slot of r.order as Record<string, unknown>[]) {
      if (!slot || typeof slot.teamId !== 'string' || !activeSet.has(slot.teamId)) return null
      if (!isNonNegInt(slot.playerIndex) || slot.playerIndex >= cfg.teamSize) return null
      if (typeof slot.playerName !== 'string' || !slot.playerName.trim()) return null
    }
    if (!r.submissions || typeof r.submissions !== 'object') return null
    for (const [tid, rawSub] of Object.entries(r.submissions as Record<string, unknown>)) {
      if (!activeSet.has(tid) || !rawSub || typeof rawSub !== 'object') return null
      const sub = rawSub as Record<string, unknown>
      if (sub.teamId !== tid || (sub.status !== 'sliced' && sub.status !== 'timeout')) return null
      if (!isNonNegInt(sub.pointsCp) || sub.pointsCp > Math.round(100 * spec.difficulty * 100)) return null
      if (sub.status === 'sliced') {
        if (!isTuple(sub.plane, 4)) return null
        const pose = sub.pose as Record<string, unknown> | null
        if (!pose || !isTuple(pose.position, 3) || !isTuple(pose.rotation, 4)) return null
        if (!sub.result || typeof sub.result !== 'object') return null
        if (!Array.isArray(sub.weights) || sub.weights.length < 2 || !sub.weights.every(isNonNegInt)) return null
      }
    }
    if (typeof r.settled !== 'boolean') return null
    if (r.settled && (!r.settlement || typeof r.settlement !== 'object')) return null
  }

  const activeRound = m.rounds[m.roundIndex] as RoundState
  if (!isNonNegInt(m.turnIndex) || m.turnIndex >= activeRound.order.length) return null
  if (!isNonNegInt(m.revealIndex) || m.revealIndex >= activeRound.order.length) return null

  if (!m.standings || typeof m.standings !== 'object') return null
  for (const tid of teamIds) {
    const st = (m.standings as Record<string, unknown>)[tid] as Record<string, unknown> | undefined
    if (!st || st.teamId !== tid) return null
    if (
      !isNonNegInt(st.totalPointsCp) ||
      !isNonNegInt(st.pkWins) ||
      !isNonNegInt(st.roundWins) ||
      !isNonNegInt(st.validSlices) ||
      !isNonNegInt(st.timeouts) ||
      !isNonNegInt(st.bestCutCp)
    )
      return null
  }

  if (m.winnerTeamId !== null && (typeof m.winnerTeamId !== 'string' || !teamIds.has(m.winnerTeamId))) {
    return null
  }
  if (typeof m.wonByTiebreaker !== 'boolean' || typeof m.historyRecorded !== 'boolean') return null

  const turn = m.turn as Record<string, unknown> | undefined
  if (!turn || typeof turn !== 'object') return null
  if (
    turn.remainingMs !== null &&
    (typeof turn.remainingMs !== 'number' || !Number.isFinite(turn.remainingMs) || turn.remainingMs < 0)
  )
    return null
  if (!isNonNegInt(turn.toolsUsed)) return null

  const copy = structuredClone(m as MatchState)
  if (copy.lastHandoff) {
    const h = copy.lastHandoff as unknown as Record<string, unknown>
    if (
      typeof h !== 'object' ||
      typeof h.teamId !== 'string' ||
      !teamIds.has(h.teamId) ||
      typeof h.playerName !== 'string' ||
      !h.playerName.trim() ||
      (h.reason !== 'sliced' && h.reason !== 'timeout')
    ) {
      copy.lastHandoff = null
    }
  } else {
    copy.lastHandoff = null
  }
  // Upgrade legacy persisted turn-locked saves directly to the next handoff or reveal.
  if (copy.phase === 'turn-locked') {
    const upgraded = proceedAfterLock(copy, copy.updatedAt)
    return upgraded
  }
  // Always mask an in-progress turn on load/import so reloading never leaks or resumes unexpectedly.
  if (copy.phase === 'playing') copy.turn.pausedMask = true
  return copy
}
