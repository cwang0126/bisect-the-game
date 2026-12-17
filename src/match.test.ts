import { describe, expect, test } from 'vitest'
import { score } from './model'
import {
  advanceAfterRound,
  advanceReveal,
  assignPlayersRandomly,
  beginTurn,
  buildLineupPreview,
  buildMatchHistoryEntry,
  createMatch,
  createPresetConfig,
  currentRound,
  defaultTeams,
  evaluatePostRound,
  liveLeader,
  memberIndexForRound,
  proceedAfterLock,
  rankedStandings,
  settleRound,
  submitSlice,
  submitTimeout,
  validateEqualRoster,
  validateMatchConfig,
  validateMatchState,
  type MatchConfig,
  type MatchState,
} from './match'

function sliceInput(a: number, b: number, w = a + b, multiplier = 1, count = 2) {
  const result = score(a, b, w, multiplier, count, 1)
  const weights = count > 2 ? [a, b, w - a - b] : [a, b]
  return {
    plane: [1, 0, 0, 0] as [number, number, number, number],
    pose: { position: [0, 0.5, 0] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number] },
    cameraRotation: [0, 0, 0, 1] as [number, number, number, number],
    view: { yaw: 0, pitch: 0.32, zoom: 1 },
    result,
    weights,
    inputTimeMs: 1200,
    remainingMs: 30000,
  }
}

function playFullRound(
  match: MatchState,
  cutsByTeam: Record<string, ReturnType<typeof sliceInput> | 'timeout'>,
  settleViaSkip = false,
): MatchState {
  let state = match
  const count = currentRound(state).order.length
  for (let i = 0; i < count; i++) {
    state = beginTurn(state)
    const teamId = currentRound(state).order[state.turnIndex].teamId
    const cut = cutsByTeam[teamId]
    state = cut === 'timeout' ? submitTimeout(state) : submitSlice(state, cut)
  }
  if (settleViaSkip) return settleRound(state)
  for (let i = 0; i < count; i++) {
    state = advanceReveal(state)
  }
  return state
}

describe('multiplayer configuration validation & grouping (TEAM-01)', () => {
  test('validates 2x1 quick, 3x2 team, and 8x8 max configurations', () => {
    const quick = createPresetConfig('quick', 'en')
    expect(quick.teams).toHaveLength(2)
    expect(quick.teamSize).toBe(1)
    expect(quick.rounds).toBe(3)
    expect(quick.scoring).toBe('pk')
    expect(validateMatchConfig(quick)).toEqual([])

    const threeByTwo: MatchConfig = {
      ...createPresetConfig('team', 'zh'),
      teams: defaultTeams(3, 2, 'zh'),
      teamSize: 2,
      rounds: 5,
      lineupOrder: 'shuffle',
    }
    expect(validateMatchConfig(threeByTwo)).toEqual([])

    const maxConfig: MatchConfig = {
      ...createPresetConfig('custom', 'en'),
      teams: defaultTeams(8, 8, 'en'),
      teamSize: 8,
      rounds: 30,
      timeLimit: null,
      toolLimit: null,
      itemPool: ['watermelon'],
    }
    expect(validateMatchConfig(maxConfig)).toEqual([])
  })

  test('rejects uneven team sizes, indivisible rosters, and out-of-range settings', () => {
    expect(validateEqualRoster(5, 2)?.code).toBe('uneven-teams')
    expect(validateEqualRoster(7, 3)?.code).toBe('uneven-teams')
    expect(validateEqualRoster(18, 2)?.code).toBe('team-size')
    expect(validateEqualRoster(6, 3)).toBeNull()
    expect(validateEqualRoster(64, 8)).toBeNull()

    const base = createPresetConfig('custom', 'en')
    const uneven: MatchConfig = {
      ...base,
      teamSize: 2,
      teams: [
        { id: 'team-1', name: 'Red', color: '#e53935', badge: '●', members: ['Alice', 'Bob'] },
        { id: 'team-2', name: 'Blue', color: '#1976d2', badge: '▲', members: ['Cara'] },
      ],
    }
    expect(validateMatchConfig(uneven).some((i) => i.code === 'uneven-teams')).toBe(true)
    expect(() => createMatch(uneven)).toThrow()

    expect(validateMatchConfig({ ...base, teams: defaultTeams(1, 1, 'en').slice(0, 1) }).some((i) => i.code === 'team-count')).toBe(true)
    expect(validateMatchConfig({ ...base, rounds: 0 }).some((i) => i.code === 'rounds')).toBe(true)
    expect(validateMatchConfig({ ...base, rounds: 31 }).some((i) => i.code === 'rounds')).toBe(true)
    expect(validateMatchConfig({ ...base, timeLimit: 10 }).some((i) => i.code === 'time-limit')).toBe(true)
    expect(validateMatchConfig({ ...base, timeLimit: 121 }).some((i) => i.code === 'time-limit')).toBe(true)
    expect(validateMatchConfig({ ...base, toolLimit: 11 }).some((i) => i.code === 'tool-limit')).toBe(true)
    expect(validateMatchConfig({ ...base, itemPool: [] }).some((i) => i.code === 'empty-pool')).toBe(true)
  })

  test('random grouping distributes players evenly and preserves every nickname', () => {
    const teams = defaultTeams(3, 2, 'en')
    const roster = ['A', 'B', 'C', 'D', 'E', 'F']
    const grouped = assignPlayersRandomly(teams, roster, 2026)
    expect(grouped).toHaveLength(3)
    expect(grouped.every((t) => t.members.length === 2)).toBe(true)
    expect(grouped.flatMap((t) => t.members).sort()).toEqual(roster)
    expect(() => assignPlayersRandomly(teams, ['A', 'B', 'C', 'D', 'E'])).toThrow()
  })

  test('per-team shuffle covers every member once per cycle and rotates starting team each round', () => {
    const config: MatchConfig = {
      ...createPresetConfig('team', 'en'),
      teams: defaultTeams(3, 4, 'en'),
      teamSize: 4,
      rounds: 12,
      lineupOrder: 'shuffle',
    }
    const seed = 778899
    // Every 4-round cycle must visit all 4 members exactly once per team.
    for (let teamIdx = 0; teamIdx < 3; teamIdx++) {
      for (let cycle = 0; cycle < 3; cycle++) {
        const seen = new Set<number>()
        for (let offset = 0; offset < 4; offset++) {
          seen.add(memberIndexForRound(teamIdx, 4, cycle * 4 + offset, 'shuffle', seed))
        }
        expect([...seen].sort()).toEqual([0, 1, 2, 3])
      }
    }

    // Starting team rotates across rounds: team-1 -> team-2 -> team-3 -> team-1...
    const preview = buildLineupPreview(config, seed)
    expect(preview).toHaveLength(12)
    expect(preview[0].slots.map((s) => s.teamId)).toEqual(['team-1', 'team-2', 'team-3'])
    expect(preview[1].slots.map((s) => s.teamId)).toEqual(['team-2', 'team-3', 'team-1'])
    expect(preview[2].slots.map((s) => s.teamId)).toEqual(['team-3', 'team-1', 'team-2'])
    expect(preview[3].slots.map((s) => s.teamId)).toEqual(['team-1', 'team-2', 'team-3'])

    // Lineup preview with rounds < teamSize reflects actual scheduled subset.
    const shortPreview = buildLineupPreview({ ...config, rounds: 2 }, seed)
    expect(shortPreview).toHaveLength(2)
  })
})

describe('multiplayer scoring, scrap upset, ties, tiebreakers and idempotency (SCORE-01 & TEAM-02)', () => {
  test('scrap-loss upset (97.47 vs 99.39) decides both Points and PK modes correctly', () => {
    const redCut = sliceInput(9006, 8994, 20000, 1, 3) // 0.12 g gap, 20 g scraps -> 97.89
    const blueCut = sliceInput(10007, 9993, 20000, 1, 2) // 0.14 g gap, 0 g scraps -> 99.87
    expect(redCut.result.points).toBe(97.89)
    expect(blueCut.result.points).toBe(99.87)

    // PK mode: Blue wins +1, Red gets +0.
    const pkConfig: MatchConfig = { ...createPresetConfig('quick', 'en'), rounds: 1, scoring: 'pk', itemPool: ['watermelon'] }
    let pk = createMatch(pkConfig, { scheduleSeed: 101, firstRoundItem: { kind: 'watermelon', seed: 42 } })
    pk = playFullRound(pk, { 'team-1': redCut, 'team-2': blueCut })
    expect(pk.standings['team-1'].pkWins).toBe(0)
    expect(pk.standings['team-2'].pkWins).toBe(1)
    expect(currentRound(pk).settlement?.winnerTeamIds).toEqual(['team-2'])

    // Points mode: Red gets +97.47 (9747 cp), Blue gets +99.39 (9939 cp).
    const ptsConfig: MatchConfig = { ...pkConfig, scoring: 'points' }
    let pts = createMatch(ptsConfig, { scheduleSeed: 101, firstRoundItem: { kind: 'watermelon', seed: 42 } })
    pts = playFullRound(pts, { 'team-1': redCut, 'team-2': blueCut })
    expect(pts.standings['team-1'].totalPointsCp).toBe(9789)
    expect(pts.standings['team-2'].totalPointsCp).toBe(9987)
    expect(rankedStandings(pts)[0].teamId).toBe('team-2')
  })

  test('PK tied highest both earn +1 and all-timeout awards +0 to everyone', () => {
    const cfg: MatchConfig = {
      ...createPresetConfig('team', 'en'),
      teams: defaultTeams(3, 1, 'en'),
      teamSize: 1,
      rounds: 2,
      scoring: 'pk',
      itemPool: ['watermelon'],
    }
    let m = createMatch(cfg, { scheduleSeed: 55 })
    const high = sliceInput(10050, 9950, 20000, 1, 2)
    const low = sliceInput(11000, 9000, 20000, 1, 2)
    // Round 1: team-1 and team-2 tie for highest -> both +1, team-3 +0.
    m = playFullRound(m, { 'team-1': high, 'team-2': high, 'team-3': low })
    expect(m.standings['team-1'].pkWins).toBe(1)
    expect(m.standings['team-2'].pkWins).toBe(1)
    expect(m.standings['team-3'].pkWins).toBe(0)
    expect(currentRound(m).settlement?.winnerTeamIds).toEqual(['team-1', 'team-2'])

    // Round 2: all timeout -> +0 for everyone.
    m = advanceAfterRound(m)
    m = playFullRound(m, { 'team-1': 'timeout', 'team-2': 'timeout', 'team-3': 'timeout' })
    expect(currentRound(m).settlement?.allTimeout).toBe(true)
    expect(currentRound(m).settlement?.winnerTeamIds).toEqual([])
    expect(m.standings['team-1'].pkWins).toBe(1)
    expect(m.standings['team-2'].pkWins).toBe(1)
    expect(m.standings['team-3'].pkWins).toBe(0)
  })

  test('tiebreaker involves only tied first-place teams, handles all-timeout & nested ties, and preserves regular totals', () => {
    const cfg: MatchConfig = {
      ...createPresetConfig('custom', 'en'),
      teams: defaultTeams(3, 1, 'en'),
      teamSize: 1,
      rounds: 1,
      scoring: 'pk',
      itemPool: ['watermelon'],
    }
    const tieCut = sliceInput(10050, 9950, 20000, 1, 2)
    const lowCut = sliceInput(12000, 8000, 20000, 1, 2)
    const winCut = sliceInput(10000, 10000, 20000, 1, 2)

    let m = createMatch(cfg, { scheduleSeed: 88 })
    // Regular round 1: team-1 and team-2 tie at 1 PK win, team-3 has 0.
    m = playFullRound(m, { 'team-1': tieCut, 'team-2': tieCut, 'team-3': lowCut })
    const regTotalsBefore = structuredClone(m.standings)

    const dec1 = evaluatePostRound(m)
    expect(dec1).toEqual({
      kind: 'tiebreaker',
      teamIds: ['team-1', 'team-2'],
      tiebreakerIndex: 1,
      replayAllTimeout: false,
    })

    // Tiebreaker 1: only team-1 and team-2 play! Both timeout -> must replay tiebreaker with same 2 teams.
    m = advanceAfterRound(m)
    expect(currentRound(m).isTiebreaker).toBe(true)
    expect(currentRound(m).activeTeamIds).toEqual(['team-1', 'team-2'])
    m = playFullRound(m, { 'team-1': 'timeout', 'team-2': 'timeout' })
    expect(evaluatePostRound(m)).toEqual({
      kind: 'tiebreaker',
      teamIds: ['team-1', 'team-2'],
      tiebreakerIndex: 2,
      replayAllTimeout: true,
    })
    // Regular standings MUST remain untouched after tiebreaker.
    expect(m.standings).toEqual(regTotalsBefore)

    // Tiebreaker 2: team-2 wins by higher F.
    m = advanceAfterRound(m)
    m = playFullRound(m, { 'team-1': tieCut, 'team-2': winCut })
    expect(evaluatePostRound(m)).toEqual({
      kind: 'finish',
      winnerTeamId: 'team-2',
      wonByTiebreaker: true,
    })
    m = advanceAfterRound(m)
    expect(m.phase).toBe('summary')
    expect(m.winnerTeamId).toBe('team-2')
    expect(m.wonByTiebreaker).toBe(true)
    expect(m.standings).toEqual(regTotalsBefore)

    const hist = buildMatchHistoryEntry(m)
    expect(hist?.winnerTeamId).toBe('team-2')
    expect(hist?.wonByTiebreaker).toBe(true)
    expect(hist?.tiebreakerRounds).toBe(2)
  })

  test('liveLeader reveals only confirmed prefix, skip-round matches full reveal, and settlement is strictly idempotent', () => {
    const cfg: MatchConfig = {
      ...createPresetConfig('quick', 'en'),
      rounds: 1,
      scoring: 'points',
      itemPool: ['watermelon'],
    }
    const base = createMatch(cfg, { scheduleSeed: 303 })
    const c1 = sliceInput(10500, 9500, 20000, 1, 2) // lower
    const c2 = sliceInput(10010, 9990, 20000, 1, 2) // higher

    // Play turns without settling yet (submitSlice transitions directly to next handoff / reveal).
    let s = beginTurn(base)
    s = submitSlice(s, c1)
    expect(s.phase).toBe('handoff')
    expect(s.turnIndex).toBe(1)
    expect(s.lastHandoff).toEqual({ teamId: 'team-1', playerName: 'Player 1', reason: 'sliced' })
    // Duplicate submission attempt while on handoff must be ignored.
    const dup = submitSlice(s, c2)
    expect(dup).toBe(s)
    s = beginTurn(s)
    expect(s.lastHandoff).toBeNull()
    s = submitSlice(s, c2)
    expect(s.phase).toBe('reveal')
    expect(s.lastHandoff).toEqual({ teamId: 'team-2', playerName: 'Player 2', reason: 'sliced' })

    // Live leader must never peek ahead to unrevealed team-2!
    expect(liveLeader(currentRound(s), 0)).toBeNull()
    expect(liveLeader(currentRound(s), 1)).toEqual({
      teamIds: ['team-1'],
      pointsCp: Math.round(c1.result.points * 100),
    })
    expect(liveLeader(currentRound(s), 2)).toEqual({
      teamIds: ['team-2'],
      pointsCp: Math.round(c2.result.points * 100),
    })

    // Compare full sequential reveal vs instant skip-round.
    const viaFull = advanceReveal(advanceReveal(s))
    const viaSkip = settleRound(s)
    expect(viaSkip.standings).toEqual(viaFull.standings)
    expect(viaSkip.rounds[0].settlement?.outcomes).toEqual(viaFull.rounds[0].settlement?.outcomes)

    // Calling settleRound repeatedly must NEVER double-score.
    const again = settleRound(settleRound(viaSkip))
    expect(again.standings).toEqual(viaSkip.standings)
  })

  test('validateMatchState masks active playing turns on recovery and rejects tampered snapshots', () => {
    const m = beginTurn(createMatch(createPresetConfig('quick', 'en'), { scheduleSeed: 404 }))
    expect(m.phase).toBe('playing')
    expect(m.turn.pausedMask).toBe(false)

    const restored = validateMatchState(JSON.parse(JSON.stringify(m)))
    expect(restored).not.toBeNull()
    expect(restored?.phase).toBe('playing')
    expect(restored?.turn.pausedMask).toBe(true)

    // Reject unknown content version or tampered team id.
    const badVersion = structuredClone(m)
    badVersion.rounds[0].item.contentVersion = 99
    expect(validateMatchState(badVersion)).toBeNull()

    const badTeamRef = structuredClone(m)
    badTeamRef.rounds[0].activeTeamIds = ['team-999']
    expect(validateMatchState(badTeamRef)).toBeNull()

    // Legacy persisted turn-locked saves auto-upgrade directly to next handoff.
    const legacyLocked = structuredClone(m)
    legacyLocked.phase = 'turn-locked'
    const upgraded = validateMatchState(legacyLocked)
    expect(upgraded?.phase).toBe('handoff')
    expect(upgraded?.turnIndex).toBe(1)
    expect(proceedAfterLock(upgraded!).phase).toBe('handoff')
  })
})
