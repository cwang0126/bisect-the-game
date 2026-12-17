import { useMemo, useState } from 'react'
import { Icon } from './icons'
import type { Language } from './language'
import { FruitBadge } from './Menu'
import {
  MAX_ROUNDS,
  MAX_TEAMS,
  MAX_TEAM_SIZE,
  MAX_TIME_LIMIT,
  MAX_TOOL_LIMIT,
  MIN_ROUNDS,
  MIN_TEAMS,
  MIN_TEAM_SIZE,
  MIN_TIME_LIMIT,
  MIN_TOOL_LIMIT,
  assignPlayersRandomly,
  buildLineupPreview,
  createPresetConfig,
  formatCentipoints,
  resizeTeams,
  teamPalette,
  validateEqualRoster,
  validateMatchConfig,
  type LineupOrder,
  type MatchConfig,
  type MatchHistoryEntry,
  type MatchPreset,
  type MatchState,
  type ScoringMode,
} from './match'
import { classicKinds, items, kinds, randomSeed, type Kind } from './scenario'

type Props = {
  lang: Language
  initialPreset?: MatchPreset
  activeMatch: MatchState | null
  history: MatchHistoryEntry[]
  storageWarning: boolean
  devTimeOverride: number | null
  onBack: () => void
  onSettings: () => void
  onResumeMatch: () => void
  onDiscardMatch: () => void
  onStartMatch: (config: MatchConfig, scheduleSeed: number) => void
}

export function MatchSetup({
  lang,
  initialPreset = 'quick',
  activeMatch,
  history,
  storageWarning,
  devTimeOverride,
  onBack,
  onSettings,
  onResumeMatch,
  onDiscardMatch,
  onStartMatch,
}: Props) {
  const en = lang === 'en'
  const [config, setConfig] = useState<MatchConfig>(() => {
    const base = createPresetConfig(initialPreset, lang)
    if (devTimeOverride !== null) return { ...base, timeLimit: devTimeOverride }
    return base
  })
  const [groupMode, setGroupMode] = useState<'manual' | 'random'>('manual')
  const [roster, setRoster] = useState<string[]>(() =>
    createPresetConfig(initialPreset, lang).teams.flatMap((t) => t.members),
  )
  const [scheduleSeed, setScheduleSeed] = useState<number>(() => randomSeed([]))
  const [showPreview, setShowPreview] = useState(false)
  const [showHistory, setShowHistory] = useState(false)

  function applyPreset(preset: MatchPreset) {
    const next = createPresetConfig(preset, lang)
    if (devTimeOverride !== null) next.timeLimit = devTimeOverride
    setConfig(next)
    setRoster(next.teams.flatMap((t) => t.members))
    setGroupMode('manual')
    setScheduleSeed(randomSeed([scheduleSeed]))
  }

  function updateTeamCount(nextCount: number) {
    const clamped = Math.max(MIN_TEAMS, Math.min(MAX_TEAMS, nextCount))
    const teams = resizeTeams(config.teams, clamped, config.teamSize, lang)
    setConfig((prev) => ({ ...prev, teams }))
    if (groupMode === 'manual') {
      setRoster(teams.flatMap((t) => t.members))
    }
  }

  function updateTeamSize(nextSize: number) {
    const clamped = Math.max(MIN_TEAM_SIZE, Math.min(MAX_TEAM_SIZE, nextSize))
    const teams = resizeTeams(config.teams, config.teams.length, clamped, lang)
    setConfig((prev) => ({ ...prev, teamSize: clamped, teams }))
    if (groupMode === 'manual') {
      setRoster(teams.flatMap((t) => t.members))
    }
  }

  function switchGroupMode(nextMode: 'manual' | 'random') {
    if (nextMode === 'random') {
      setRoster(config.teams.flatMap((t) => t.members))
    }
    setGroupMode(nextMode)
  }

  const rosterIssue =
    groupMode === 'random' ? validateEqualRoster(roster.length, config.teams.length) : null

  function shuffleRosterIntoTeams() {
    if (rosterIssue) return
    const nextSize = roster.length / config.teams.length
    const assigned = assignPlayersRandomly(config.teams, roster, randomSeed([]))
    setConfig((prev) => ({ ...prev, teamSize: nextSize, teams: assigned }))
  }

  function toggleFruit(kind: Kind) {
    setConfig((prev) => {
      const exists = prev.itemPool.includes(kind)
      const nextPool = exists ? prev.itemPool.filter((k) => k !== kind) : [...prev.itemPool, kind]
      return { ...prev, itemPool: nextPool }
    })
  }

  const configIssues = useMemo(
    () => validateMatchConfig(config, { allowShortTime: devTimeOverride !== null }),
    [config, devTimeOverride],
  )
  const allIssues = rosterIssue ? [rosterIssue, ...configIssues] : configIssues
  const canStart = allIssues.length === 0

  const needPreview = config.rounds < config.teamSize && config.teamSize > 1
  const previewRows = useMemo(
    () => (needPreview || showPreview ? buildLineupPreview(config, scheduleSeed) : []),
    [config, scheduleSeed, needPreview, showPreview],
  )

  const teamMap = useMemo(() => new Map(config.teams.map((t) => [t.id, t])), [config.teams])

  function handleStart() {
    if (!canStart) return
    let finalConfig = config
    if (groupMode === 'random') {
      const assigned = assignPlayersRandomly(config.teams, roster, randomSeed([]))
      finalConfig = {
        ...config,
        teamSize: roster.length / config.teams.length,
        teams: assigned,
      }
    }
    onStartMatch(finalConfig, scheduleSeed)
  }

  return (
    <section className="match-view" aria-label={en ? 'Local match setup' : '创建本地比赛'}>
      <header className="levels-header">
        <button className="back-btn" onClick={onBack}>
          <Icon name="back" />
          {en ? 'Main menu' : '主菜单'}
        </button>
        <h1>{en ? 'Local Match' : '本地多人赛'}</h1>
        <div className="levels-meta">
          <button
            className="circle"
            title={en ? 'Settings' : '设置'}
            aria-label={en ? 'Settings' : '设置'}
            onClick={onSettings}
          >
            <Icon name="settings" />
          </button>
        </div>
      </header>

      {storageWarning && (
        <div className="match-banner warn" role="status">
          {en
            ? 'Browser storage is unavailable — progress is temporary for this session.'
            : '浏览器本地存储不可用，本局比赛进度仅临时保存在当前页面。'}
        </div>
      )}

      {activeMatch && activeMatch.phase !== 'summary' && (
        <div className="resume-card" role="region" aria-label={en ? 'Unfinished match' : '未完成比赛'}>
          <div>
            <strong>
              <Icon name="trophy" />
              {en ? 'Match in progress' : '检测到未完成的比赛'}
            </strong>
            <p>
              {en
                ? `Round ${activeMatch.rounds[activeMatch.roundIndex]?.number ?? 1} · ${activeMatch.config.teams.length} teams · ${activeMatch.config.scoring === 'pk' ? 'PK' : 'Points'}`
                : `第 ${activeMatch.rounds[activeMatch.roundIndex]?.number ?? 1} 轮 · ${activeMatch.config.teams.length} 队 · ${activeMatch.config.scoring === 'pk' ? 'PK 赛' : '积分赛'}`}
            </p>
          </div>
          <div className="choices">
            <button onClick={onDiscardMatch}>{en ? 'Discard' : '放弃旧局'}</button>
            <button className="active" onClick={onResumeMatch}>
              {en ? 'Resume match' : '继续比赛'}
            </button>
          </div>
        </div>
      )}

      <div className="match-shell">
        <div className="preset-tabs" role="tablist" aria-label={en ? 'Match presets' : '比赛模式'}>
          {(
            [
              {
                id: 'quick' as const,
                zh: '快捷赛',
                en: 'Quick Match',
                subZh: '2 队单人 · 3 轮 PK',
                subEn: '2 teams × 1 · 3 rounds PK',
              },
              {
                id: 'team' as const,
                zh: '团队赛',
                en: 'Team Match',
                subZh: '多队多人 · 5 轮 PK',
                subEn: 'Team relay · 5 rounds PK',
              },
              {
                id: 'custom' as const,
                zh: '自定义赛',
                en: 'Custom',
                subZh: '全部规则可自由配置',
                subEn: 'Configure every rule',
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={config.preset === tab.id}
              className={'preset-tab' + (config.preset === tab.id ? ' active' : '')}
              onClick={() => applyPreset(tab.id)}
            >
              <span>{en ? tab.en : tab.zh}</span>
              <small>{en ? tab.subEn : tab.subZh}</small>
            </button>
          ))}
        </div>

        {/* Teams & Players Card */}
        <section className="setup-card" aria-label={en ? 'Teams and players' : '队伍与分组'}>
          <div className="setup-card-head">
            <h2>
              <Icon name="users" />
              {en ? 'Teams & Roster' : '队伍与参赛名单'}
            </h2>
            <div className="stepper-row">
              <div className="stepper">
                <span>{en ? 'Teams' : '队伍数'}</span>
                <button
                  aria-label={en ? 'Fewer teams' : '减少队伍'}
                  disabled={config.teams.length <= MIN_TEAMS}
                  onClick={() => updateTeamCount(config.teams.length - 1)}
                >
                  −
                </button>
                <b data-testid="team-count">{config.teams.length}</b>
                <button
                  aria-label={en ? 'More teams' : '增加队伍'}
                  disabled={config.teams.length >= MAX_TEAMS}
                  onClick={() => updateTeamCount(config.teams.length + 1)}
                >
                  +
                </button>
              </div>
              {groupMode === 'manual' && (
                <div className="stepper">
                  <span>{en ? 'Per team' : '每队人数'}</span>
                  <button
                    aria-label={en ? 'Fewer players per team' : '减少每队人数'}
                    disabled={config.teamSize <= MIN_TEAM_SIZE}
                    onClick={() => updateTeamSize(config.teamSize - 1)}
                  >
                    −
                  </button>
                  <b data-testid="team-size">{config.teamSize}</b>
                  <button
                    aria-label={en ? 'More players per team' : '增加每队人数'}
                    disabled={config.teamSize >= MAX_TEAM_SIZE}
                    onClick={() => updateTeamSize(config.teamSize + 1)}
                  >
                    +
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="group-mode-bar">
            <div className="pill-toggle" role="group" aria-label={en ? 'Grouping mode' : '分组方式'}>
              <button
                aria-pressed={groupMode === 'manual'}
                className={groupMode === 'manual' ? 'active' : ''}
                onClick={() => switchGroupMode('manual')}
              >
                {en ? 'Manual teams' : '手动分组'}
              </button>
              <button
                aria-pressed={groupMode === 'random'}
                className={groupMode === 'random' ? 'active' : ''}
                onClick={() => switchGroupMode('random')}
              >
                <Icon name="shuffle" />
                {en ? 'Random roster' : '随机分组'}
              </button>
            </div>
            {groupMode === 'random' && (
              <button
                className="mini-btn"
                disabled={Boolean(rosterIssue)}
                onClick={shuffleRosterIntoTeams}
              >
                <Icon name="shuffle" />
                {en ? 'Shuffle now' : '立即随机分队'}
              </button>
            )}
          </div>

          {groupMode === 'random' && (
            <div className="roster-box">
              <div className="roster-head">
                <span>
                  {en
                    ? `Players (${roster.length}) · Must divide evenly into ${config.teams.length} teams`
                    : `参赛名单（共 ${roster.length} 人）· 需能被 ${config.teams.length} 队整除`}
                </span>
                <div className="roster-btns">
                  <button
                    className="mini-btn"
                    disabled={roster.length <= MIN_TEAMS}
                    onClick={() => setRoster((prev) => prev.slice(0, -1))}
                  >
                    {en ? '− Player' : '− 减一人'}
                  </button>
                  <button
                    className="mini-btn"
                    disabled={roster.length >= config.teams.length * MAX_TEAM_SIZE}
                    onClick={() => setRoster((prev) => [...prev, 'Player ' + (prev.length + 1)])}
                  >
                    {en ? '+ Player' : '+ 加一人'}
                  </button>
                </div>
              </div>
              <div className="roster-grid">
                {roster.map((name, idx) => (
                  <input
                    key={idx}
                    type="text"
                    maxLength={20}
                    aria-label={(en ? 'Player ' : '选手 ') + (idx + 1)}
                    value={name}
                    onChange={(e) => {
                      const val = e.target.value
                      setRoster((prev) => prev.map((p, i) => (i === idx ? val : p)))
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          <div className="team-grid">
            {config.teams.map((team, tIdx) => (
              <div key={team.id} className="team-card" style={{ borderColor: team.color }}>
                <div className="team-card-top">
                  <span className="team-badge" style={{ background: team.color }}>
                    {team.badge}
                  </span>
                  <input
                    type="text"
                    className="team-name-input"
                    maxLength={24}
                    aria-label={(en ? 'Team name ' : '队名 ') + (tIdx + 1)}
                    value={team.name}
                    onChange={(e) => {
                      const val = e.target.value
                      setConfig((prev) => ({
                        ...prev,
                        teams: prev.teams.map((t, i) => (i === tIdx ? { ...t, name: val } : t)),
                      }))
                    }}
                  />
                </div>
                <div className="color-swatches" role="group" aria-label={en ? 'Team color' : '队伍颜色'}>
                  {teamPalette.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      className={'swatch' + (team.color === entry.color ? ' selected' : '')}
                      style={{ background: entry.color }}
                      title={entry.name[lang]}
                      aria-label={entry.name[lang]}
                      aria-pressed={team.color === entry.color}
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          teams: prev.teams.map((t, i) =>
                            i === tIdx ? { ...t, color: entry.color, badge: entry.badge } : t,
                          ),
                        }))
                      }
                    >
                      {entry.badge}
                    </button>
                  ))}
                </div>
                <div className="member-list">
                  {team.members.map((member, mIdx) => (
                    <label key={mIdx} className="member-row">
                      <span>#{mIdx + 1}</span>
                      <input
                        type="text"
                        maxLength={20}
                        aria-label={`${team.name} #${mIdx + 1}`}
                        value={member}
                        disabled={groupMode === 'random'}
                        onChange={(e) => {
                          const val = e.target.value
                          setConfig((prev) => ({
                            ...prev,
                            teams: prev.teams.map((t, i) =>
                              i === tIdx
                                ? { ...t, members: t.members.map((m, j) => (j === mIdx ? val : m)) }
                                : t,
                            ),
                          }))
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Rules Card */}
        <section className="setup-card" aria-label={en ? 'Match rules' : '比赛规则'}>
          <div className="setup-card-head">
            <h2>
              <Icon name="settings" />
              {en ? 'Match Rules' : '比赛规则'}
            </h2>
            {devTimeOverride !== null && (
              <span className="dev-pill">DEV timer: {devTimeOverride}s</span>
            )}
          </div>

          <div className="rules-grid">
            <div className="rule-block">
              <span className="rule-label">{en ? 'Scoring' : '赛制'}</span>
              <div className="pill-toggle">
                {(
                  [
                    ['pk', en ? 'PK (+1/round)' : 'PK 赛（胜者 +1）'],
                    ['points', en ? 'Points (total F)' : '积分赛（累计得分）'],
                  ] as [ScoringMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    aria-pressed={config.scoring === mode}
                    className={config.scoring === mode ? 'active' : ''}
                    onClick={() => setConfig((prev) => ({ ...prev, scoring: mode }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rule-block">
              <span className="rule-label">{en ? 'Rounds (1–30)' : '轮数（1～30 轮）'}</span>
              <div className="stepper">
                <button
                  aria-label={en ? 'Fewer rounds' : '减少轮数'}
                  disabled={config.rounds <= MIN_ROUNDS}
                  onClick={() => setConfig((prev) => ({ ...prev, rounds: Math.max(MIN_ROUNDS, prev.rounds - 1) }))}
                >
                  −
                </button>
                <b data-testid="rounds-value">{config.rounds}</b>
                <button
                  aria-label={en ? 'More rounds' : '增加轮数'}
                  disabled={config.rounds >= MAX_ROUNDS}
                  onClick={() => setConfig((prev) => ({ ...prev, rounds: Math.min(MAX_ROUNDS, prev.rounds + 1) }))}
                >
                  +
                </button>
                <div className="quick-nums">
                  {[3, 5, 10].map((n) => (
                    <button
                      key={n}
                      className={'chip-num' + (config.rounds === n ? ' active' : '')}
                      onClick={() => setConfig((prev) => ({ ...prev, rounds: n }))}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rule-block">
              <span className="rule-label">{en ? 'Intra-team order' : '队内出场顺序'}</span>
              <div className="pill-toggle">
                {(
                  [
                    ['sequential', en ? 'Sequential' : '顺序轮换'],
                    ['shuffle', en ? 'Shuffle' : '随机轮换'],
                  ] as [LineupOrder, string][]
                ).map(([ord, label]) => (
                  <button
                    key={ord}
                    aria-pressed={config.lineupOrder === ord}
                    className={config.lineupOrder === ord ? 'active' : ''}
                    onClick={() => setConfig((prev) => ({ ...prev, lineupOrder: ord }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rule-block">
              <span className="rule-label">{en ? 'Turn timer' : '每次操作时间'}</span>
              <div className="stepper">
                <button
                  className={'chip-num' + (config.timeLimit === null ? ' active' : '')}
                  aria-pressed={config.timeLimit === null}
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      timeLimit: prev.timeLimit === null ? 45 : null,
                    }))
                  }
                >
                  {en ? 'Unlimited' : '无限'}
                </button>
                {config.timeLimit !== null && (
                  <>
                    <button
                      aria-label={en ? 'Shorter turn time' : '缩短时间'}
                      disabled={config.timeLimit <= MIN_TIME_LIMIT}
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          timeLimit: Math.max(MIN_TIME_LIMIT, (prev.timeLimit ?? 45) - 5),
                        }))
                      }
                    >
                      −
                    </button>
                    <b data-testid="time-limit">{config.timeLimit}s</b>
                    <button
                      aria-label={en ? 'Longer turn time' : '延长时间'}
                      disabled={config.timeLimit >= MAX_TIME_LIMIT}
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          timeLimit: Math.min(MAX_TIME_LIMIT, (prev.timeLimit ?? 45) + 5),
                        }))
                      }
                    >
                      +
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="rule-block">
              <span className="rule-label">{en ? 'Observation tools' : '每次辅助工具'}</span>
              <div className="stepper">
                <button
                  className={'chip-num' + (config.toolLimit === null ? ' active' : '')}
                  aria-pressed={config.toolLimit === null}
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      toolLimit: prev.toolLimit === null ? 3 : null,
                    }))
                  }
                >
                  ∞
                </button>
                {config.toolLimit !== null && (
                  <>
                    <button
                      aria-label={en ? 'Fewer tool uses' : '减少工具次数'}
                      disabled={config.toolLimit <= MIN_TOOL_LIMIT}
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          toolLimit: Math.max(MIN_TOOL_LIMIT, (prev.toolLimit ?? 3) - 1),
                        }))
                      }
                    >
                      −
                    </button>
                    <b data-testid="tool-limit">{config.toolLimit}</b>
                    <button
                      aria-label={en ? 'More tool uses' : '增加工具次数'}
                      disabled={config.toolLimit >= MAX_TOOL_LIMIT}
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          toolLimit: Math.min(MAX_TOOL_LIMIT, (prev.toolLimit ?? 3) + 1),
                        }))
                      }
                    >
                      +
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="rule-block">
              <span className="rule-label">{en ? 'Post-round review' : '赛后透视复盘'}</span>
              <div className="pill-toggle">
                <button
                  aria-pressed={config.allowReview}
                  className={config.allowReview ? 'active' : ''}
                  onClick={() => setConfig((prev) => ({ ...prev, allowReview: true }))}
                >
                  {en ? 'On' : '开启'}
                </button>
                <button
                  aria-pressed={!config.allowReview}
                  className={!config.allowReview ? 'active' : ''}
                  onClick={() => setConfig((prev) => ({ ...prev, allowReview: false }))}
                >
                  {en ? 'Off' : '关闭'}
                </button>
              </div>
            </div>
          </div>

          <div className="pool-block">
            <div className="preview-head">
              <span className="rule-label">
                {en
                  ? `Item pool (${config.itemPool.length}/${kinds.length}, at least 1)`
                  : `物品池（已选 ${config.itemPool.length}/${kinds.length}，至少选 1 种）`}
              </span>
              <div className="roster-btns">
                <button
                  className="mini-btn"
                  onClick={() => setConfig((prev) => ({ ...prev, itemPool: [...kinds] }))}
                >
                  {en ? 'All' : '全选'}
                </button>
                <button
                  className="mini-btn"
                  onClick={() => setConfig((prev) => ({ ...prev, itemPool: [...classicKinds] }))}
                >
                  {en ? 'Classic 5' : '经典 5 蔬果'}
                </button>
                <button
                  className="mini-btn"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      itemPool: kinds.filter((k) => !(classicKinds as readonly string[]).includes(k)),
                    }))
                  }
                >
                  {en ? 'Everyday 15' : '扩展 15 日常'}
                </button>
              </div>
            </div>
            <div className="pool-chips" role="group" aria-label={en ? 'Item pool' : '物品池'}>
              {kinds.map((kind) => {
                const selected = config.itemPool.includes(kind)
                return (
                  <button
                    key={kind}
                    className={'fruit-chip' + (selected ? ' active' : '')}
                    aria-pressed={selected}
                    onClick={() => toggleFruit(kind)}
                  >
                    <FruitBadge kind={kind} />
                    {items[kind].name[lang]}
                  </button>
                )
              })}
            </div>
          </div>

          {(needPreview || config.teamSize > 1) && (
            <div className="preview-block">
              <div className="preview-head">
                <strong>
                  {needPreview
                    ? en
                      ? 'Lineup preview (rounds < team size)'
                      : '出场预览（轮数少于每队人数）'
                    : en
                      ? 'Lineup preview'
                      : '出场顺序预览'}
                </strong>
                <div className="roster-btns">
                  {config.lineupOrder === 'shuffle' && (
                    <button
                      className="mini-btn"
                      onClick={() => setScheduleSeed(randomSeed([scheduleSeed]))}
                    >
                      <Icon name="shuffle" />
                      {en ? 'Reshuffle' : '重排抽签'}
                    </button>
                  )}
                  {!needPreview && (
                    <button className="mini-btn" onClick={() => setShowPreview((v) => !v)}>
                      {showPreview ? (en ? 'Hide' : '收起') : en ? 'Show' : '展开'}
                    </button>
                  )}
                </div>
              </div>
              {previewRows.length > 0 && (
                <div className="preview-table-wrap">
                  <table className="preview-table">
                    <thead>
                      <tr>
                        <th>{en ? 'Round' : '轮次'}</th>
                        <th>{en ? 'Turn order (starting team rotates)' : '出场顺序（每轮轮换首发队）'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewRows.slice(0, 10).map((row) => (
                        <tr key={row.roundNumber}>
                          <td>R{row.roundNumber}</td>
                          <td>
                            <div className="preview-slots">
                              {row.slots.map((slot, idx) => {
                                const t = teamMap.get(slot.teamId)
                                return (
                                  <span
                                    key={slot.teamId}
                                    className="preview-slot"
                                    style={{ borderColor: t?.color }}
                                  >
                                    <i style={{ background: t?.color }}>{t?.badge}</i>
                                    {idx === 0 && <em>{en ? '1st' : '首发'}</em>}
                                    {slot.playerName}
                                  </span>
                                )
                              })}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {previewRows.length > 10 && (
                    <small className="preview-more">
                      {en
                        ? `Showing first 10 of ${previewRows.length} rounds`
                        : `仅预览前 10 轮，共 ${previewRows.length} 轮`}
                    </small>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {allIssues.length > 0 && (
          <div className="match-banner error" role="alert">
            {allIssues.map((issue) => (
              <div key={issue.code}>{issue.message[lang]}</div>
            ))}
          </div>
        )}

        <div className="setup-footer">
          <button className="active start-match-btn" disabled={!canStart} onClick={handleStart}>
            <Icon name="trophy" />
            {en ? 'Start Local Match' : '开始本地比赛'}
          </button>
        </div>

        {history.length > 0 && (
          <section className="setup-card history-card">
            <div className="setup-card-head">
              <h2>
                <Icon name="trophy" />
                {en ? `Recent matches (${history.length})` : `历史战绩（${history.length} 场）`}
              </h2>
              <button className="mini-btn" onClick={() => setShowHistory((v) => !v)}>
                {showHistory ? (en ? 'Hide' : '收起') : en ? 'Show' : '查看'}
              </button>
            </div>
            {showHistory && (
              <div className="history-list">
                {history.slice(0, 8).map((entry) => (
                  <div key={entry.id} className="history-row">
                    <span className="team-badge" style={{ background: entry.winnerColor }}>
                      {entry.winnerBadge}
                    </span>
                    <div className="history-info">
                      <strong>
                        {entry.winnerName}
                        {entry.wonByTiebreaker && (en ? ' (Tiebreaker)' : '（加赛胜）')}
                      </strong>
                      <small>
                        {entry.scoring === 'pk' ? 'PK' : en ? 'Points' : '积分'} · {entry.regularRounds}
                        {en ? 'R' : '轮'} ·{' '}
                        {entry.standings
                          .map(
                            (s) =>
                              `${s.badge}${s.name} ${entry.scoring === 'pk' ? s.pkWins + (en ? 'W' : '胜') : formatCentipoints(s.totalPointsCp)}`,
                          )
                          .join(' / ')}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </section>
  )
}
