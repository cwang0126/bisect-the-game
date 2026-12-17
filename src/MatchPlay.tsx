import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { prepareAudio, slashSound, stopCues } from './feedback'
import type { Mode, Notice, Quality, start } from './game'
import { Icon } from './icons'
import { labels, type Language } from './language'
import { formatGrams } from './mass'
import {
  advanceAfterRound,
  advanceReveal,
  beginTurn,
  currentRound,
  currentSlot,
  evaluatePostRound,
  formatCentipoints,
  liveLeader,
  rankedStandings,
  recordInitialSnapshot,
  roundScenario,
  settleRound,
  submitSlice,
  submitTimeout,
  teamById,
  updateTurnCheckpoint,
  type MatchConfig,
  type MatchState,
  type RoundState,
} from './match'
import { FruitBadge, fruitIcons } from './Menu'
import type { ReviewData } from './review/data'
import type { ReviewTeamTab } from './review/Review'
import { Scale } from './Scale'
import { items } from './scenario'
import { ToolPanel } from './ToolPanel'
import { nextToolCount, type Tool } from './tools'

const Review = lazy(() => import('./review/Review'))

type ModalKind = '' | 'help' | 'settings' | 'home'

function formatTimer(ms: number) {
  const clamped = Math.max(0, ms)
  if (clamped <= 10000) return (Math.ceil(clamped / 100) / 10).toFixed(1) + 's'
  return Math.ceil(clamped / 1000) + 's'
}

function roundTitle(round: RoundState, totalRegular: number, en: boolean) {
  if (round.isTiebreaker) {
    return en ? `Tiebreaker #${round.tiebreakerIndex}` : `加赛第 ${round.tiebreakerIndex} 轮`
  }
  return en ? `Round ${round.number} / ${totalRegular}` : `第 ${round.number} / ${totalRegular} 轮`
}

type LeaderboardProps = {
  match: MatchState
  en: boolean
  activeTeamId?: string | null
  revealedCount?: number
  inReveal?: boolean
}

function MatchLeaderboard({ match, en, activeTeamId, revealedCount, inReveal }: LeaderboardProps) {
  const [open, setOpen] = useState(false)
  const round = currentRound(match)
  const standings = rankedStandings(match)
  const isPk = match.config.scoring === 'pk'
  const orderIndex = useMemo(() => {
    const map = new Map<string, number>()
    round.order.forEach((s, i) => map.set(s.teamId, i))
    return map
  }, [round.order])

  return (
    <aside
      className={'match-leaderboard' + (inReveal ? ' in-reveal' : '') + (open ? ' open' : '')}
      aria-label={en ? 'Live leaderboard' : '实时排行榜'}
      data-revealed={revealedCount !== undefined ? String(revealedCount) : undefined}
    >
      <div className="lb-head">
        <span className="lb-title">
          <Icon name="trophy" />
          <strong>{en ? 'Standings' : '实时排行'}</strong>
        </span>
        <span className="lb-mode">{isPk ? (en ? 'PK' : '胜场') : en ? 'Pts' : '积分'}</span>
        <button
          type="button"
          className="lb-toggle"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? (en ? 'Hide' : '收起') : en ? 'Board' : '排行'}
        </button>
      </div>
      <ol className="lb-list">
        {standings.map((st) => {
          const t = teamById(match, st.teamId)!
          const idx = orderIndex.get(st.teamId)
          const sub = round.submissions[st.teamId]
          const isActive = st.teamId === activeTeamId
          let statusNode: ReactNode = <em className="lb-tag idle">—</em>
          if (idx !== undefined) {
            if (revealedCount !== undefined) {
              if (idx < revealedCount && sub) {
                statusNode =
                  sub.status === 'timeout' ? (
                    <em className="lb-tag timeout">{en ? '0.00' : '超时'}</em>
                  ) : (
                    <em className="lb-tag revealed">{formatCentipoints(sub.pointsCp)}</em>
                  )
              } else if (isActive) {
                statusNode = <em className="lb-tag active">▶</em>
              } else {
                statusNode = <em className="lb-tag wait">···</em>
              }
            } else {
              // During handoff and playing, show neutral completion status only (zero score/cut leaks).
              if (sub) {
                statusNode = (
                  <em className="lb-tag done" aria-label={en ? 'Submitted' : '已完成'}>
                    ✓
                  </em>
                )
              } else if (isActive) {
                statusNode = (
                  <em className="lb-tag active" aria-label={en ? 'Active turn' : '当前回合'}>
                    ▶
                  </em>
                )
              } else {
                statusNode = (
                  <em className="lb-tag wait" aria-label={en ? 'Waiting' : '等待中'}>
                    ···
                  </em>
                )
              }
            }
          }
          return (
            <li
              key={st.teamId}
              className={
                'lb-row' +
                (st.rank === 1 && (st.pkWins > 0 || st.totalPointsCp > 0) ? ' leader' : '') +
                (isActive ? ' current' : '')
              }
            >
              <span className="lb-rank">#{st.rank}</span>
              <span className="team-badge lb-badge" style={{ background: t.color }}>
                {t.badge}
              </span>
              <span className="lb-name" title={t.name}>
                {t.name}
              </span>
              <span className="lb-score">
                <b>{isPk ? `${st.pkWins}${en ? 'W' : '胜'}` : formatCentipoints(st.totalPointsCp)}</b>
                {statusNode}
              </span>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}

type TurnStageProps = {
  match: MatchState
  brand: string
  originLogo: boolean
  lang: Language
  touch: boolean
  muted: boolean
  quality: Quality
  modal: ModalKind
  openModal: (m: ModalKind) => void
  onToggleMute: () => void
  onStats: (fps: number) => void
  onUpdateMatch: (next: MatchState) => void
  onExitToMenu: () => void
  onDiscardMatch: () => void
  registerQuality: (fn: ((q: Quality) => void) | null) => void
}

function MatchTurnStage({
  match,
  brand,
  originLogo,
  lang,
  touch,
  muted,
  quality,
  modal,
  openModal,
  onToggleMute,
  onStats,
  onUpdateMatch,
  onExitToMenu,
  onDiscardMatch,
  registerQuality,
}: TurnStageProps) {
  const en = lang === 'en'
  const round = currentRound(match)
  const slot = currentSlot(match)!
  const team = teamById(match, slot.teamId)!
  const scenario = useMemo(() => roundScenario(round, match.config), [round.number, round.item.kind, round.item.seed, match.config.timeLimit, match.config.toolLimit])
  const { kind, toolLimit } = scenario
  const icon = fruitIcons[kind]
  const { item, modes, observe, notices } = labels(lang, touch, scenario)

  const scene = useRef<HTMLCanvasElement>(null)
  const trail = useRef<HTMLCanvasElement>(null)
  const aim = useRef<HTMLDivElement>(null)
  const game = useRef<Awaited<ReturnType<typeof start>> | null>(null)

  const [mode, setMode] = useState<Mode>('slice')
  const [tool, setTool] = useState<Tool | null>(null)
  const [used, setUsed] = useState<number>(match.turn.toolsUsed)
  const [deployed, setDeployed] = useState(false)
  const [rotate, setRotate] = useState(false)
  const [notice, hint] = useState<Notice>('')
  const [status, setStatus] = useState<'loading' | 'error' | ''>('loading')
  const [contextLost, setContextLost] = useState(false)
  const [full, setFull] = useState(false)
  const [initialSettled, setInitialSettled] = useState(false)
  const [committed, setCommitted] = useState(false)
  const [pausedMask, setPausedMask] = useState<boolean>(match.turn.pausedMask)
  const remainingRef = useRef<number | null>(
    match.turn.remainingMs !== null
      ? match.turn.remainingMs
      : scenario.timeLimit !== null
        ? scenario.timeLimit * 1000
        : null,
  )
  const timerElRef = useRef<HTMLDivElement>(null)
  const timerTextRef = useRef<HTMLSpanElement>(null)

  const matchRef = useRef(match)
  matchRef.current = match
  const onUpdateRef = useRef(onUpdateMatch)
  onUpdateRef.current = onUpdateMatch
  const qualityRef = useRef(quality)
  qualityRef.current = quality
  const usedRef = useRef(used)
  usedRef.current = used
  const committedRef = useRef(committed)
  committedRef.current = committed

  useEffect(() => {
    let alive = true
    const onFull = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFull)
    prepareAudio()
    import('./game')
      .then(({ start }) =>
        start(scene.current!, trail.current!, aim.current!, scenario, {
          blind: true,
          notice: hint,
          stats: onStats,
          contextLost: (lost) => {
            if (alive) setContextLost(lost)
          },
          dropped: () => {
            setTool(null)
            setDeployed(false)
          },
          committed: (active) => {
            setCommitted(active)
          },
          settled: (pose, totalCg) => {
            setInitialSettled(true)
            const latest = matchRef.current
            if (!currentRound(latest).item.initialPose) {
              const next = recordInitialSnapshot(latest, pose, totalCg)
              if (next !== latest) onUpdateRef.current(next)
            }
          },
          blindSliced: (payload) => {
            committedRef.current = true
            setCommitted(true)
            const next = submitSlice(matchRef.current, {
              plane: payload.plane,
              pose: payload.pose,
              cameraRotation: payload.cameraRotation,
              view: payload.view,
              result: payload.result,
              weights: payload.weights,
              inputTimeMs: payload.inputTimeMs,
              remainingMs: remainingRef.current,
            })
            onUpdateRef.current(next)
          },
          sliced: () => {
            committedRef.current = true
            setCommitted(true)
            slashSound(kind)
          },
        }),
      )
      .then((g) => {
        if (!alive) {
          g.dispose()
          return
        }
        game.current = g
        if (qualityRef.current !== 'auto') g.setQuality(qualityRef.current)
        registerQuality((q) => g.setQuality(q))
        setStatus('')
      })
      .catch((err) => {
        console.error(err)
        setStatus('error')
      })

    return () => {
      alive = false
      registerQuality(null)
      game.current?.dispose()
      game.current = null
      document.removeEventListener('fullscreenchange', onFull)
    }
  }, [scenario])

  useEffect(() => {
    game.current?.pause(!!modal || pausedMask)
  }, [modal, pausedMask, status])

  // Pause, mask, and checkpoint immediately when tab goes to background or unloads.
  useEffect(() => {
    function onVis() {
      if (document.hidden) {
        if (committedRef.current) {
          game.current?.flushBlind()
          return
        }
        stopCues()
        setPausedMask(true)
        const next = updateTurnCheckpoint(matchRef.current, {
          remainingMs: remainingRef.current,
          toolsUsed: usedRef.current,
          pausedMask: true,
        })
        onUpdateRef.current(next)
      }
    }
    function onUnload() {
      if (committedRef.current) {
        game.current?.flushBlind()
        return
      }
      const next = updateTurnCheckpoint(matchRef.current, {
        remainingMs: remainingRef.current,
        toolsUsed: usedRef.current,
        pausedMask: true,
      })
      onUpdateRef.current(next)
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('beforeunload', onUnload)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [])

  // Countdown timer: starts once fruit settles (or player interacts), updates DOM refs directly with zero React re-renders.
  useEffect(() => {
    if (scenario.timeLimit === null || status !== '' || !initialSettled || modal || pausedMask || committed) return
    let last = performance.now()
    let lastText = remainingRef.current !== null ? formatTimer(remainingRef.current) : ''
    let lastUrgent = (remainingRef.current ?? Infinity) <= 5000
    let raf = 0
    const tick = (now: number) => {
      const dt = document.hidden ? 0 : Math.min(250, Math.max(0, now - last))
      last = now
      if (dt > 0 && remainingRef.current !== null) {
        const next = Math.max(0, remainingRef.current - dt)
        remainingRef.current = next
        const el = timerElRef.current
        if (el) {
          el.dataset.remainingMs = String(Math.ceil(next))
          const urgent = next <= 5000
          if (urgent !== lastUrgent) {
            el.classList.toggle('urgent', urgent)
            lastUrgent = urgent
          }
        }
        const text = formatTimer(next)
        if (text !== lastText && timerTextRef.current) {
          timerTextRef.current.textContent = text
          lastText = text
        }
        if (next <= 0) {
          if (game.current?.expire()) {
            stopCues()
            committedRef.current = true
            setCommitted(true)
            setTool(null)
            setDeployed(false)
            onUpdateRef.current(submitTimeout(matchRef.current))
          }
          return
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [scenario.timeLimit, status, initialSettled, modal, pausedMask, committed])

  function changeTool(next: Tool | null, apply = deployed) {
    if (apply) {
      const count = nextToolCount(used, toolLimit, deployed ? tool : null, next)
      if (count === null) return
      if (!game.current?.tool(next)) {
        hint('wait')
        return
      }
      setUsed(count)
      usedRef.current = count
      setDeployed(!!next)
      onUpdateRef.current(
        updateTurnCheckpoint(matchRef.current, {
          remainingMs: remainingRef.current,
          toolsUsed: count,
          pausedMask: false,
        }),
      )
    }
    setTool(next)
    hint('')
  }

  function select(m: Mode, turn = false) {
    setMode(m)
    setRotate(turn)
    game.current?.mode(m, turn)
    hint('')
  }

  function resumeFromMask() {
    setPausedMask(false)
    onUpdateRef.current(
      updateTurnCheckpoint(matchRef.current, {
        remainingMs: remainingRef.current,
        toolsUsed: usedRef.current,
        pausedMask: false,
      }),
    )
  }

  const circle = (name: string, glyph: ReactNode, fn: () => void) => (
    <button className="circle" title={name} aria-label={name} onClick={fn}>
      {glyph}
    </button>
  )

  const tips = touch ? (
    notices.ready
  ) : en ? (
    <>
      Hold <kbd>Space</kbd> and swipe
    </>
  ) : (
    <>
      按住 <kbd>空格</kbd> 移动鼠标挥刀
    </>
  )

  return (
    <>
      <canvas
        id="scene"
        ref={scene}
        aria-label={item + (en ? ' cutting board' : '切割台')}
        onPointerDown={() => {
          if (!initialSettled) setInitialSettled(true)
        }}
      />
      <canvas id="trail" ref={trail} />
      <div id="aim" ref={aim} hidden aria-hidden="true" />

      {pausedMask && (
        <section className="match-curtain" data-phase="paused-mask" aria-label={en ? 'Turn paused' : '回合已暂停'}>
          <div className="match-top-bar">
            <div className={'round-chip' + (round.isTiebreaker ? ' tiebreaker' : '')}>
              {roundTitle(round, match.config.rounds, en)}
            </div>
            <button
              className="back-btn"
              onClick={() => {
                onUpdateRef.current(
                  updateTurnCheckpoint(matchRef.current, {
                    remainingMs: remainingRef.current,
                    toolsUsed: usedRef.current,
                    pausedMask: true,
                  }),
                )
                onExitToMenu()
              }}
            >
              <Icon name="home" />
              {en ? 'Main menu' : '主菜单'}
            </button>
          </div>
          <div className="handoff-card">
            <Icon name="shield" />
            <div className="handoff-team" style={{ background: team.color }}>
              <i>{team.badge}</i>
              <span>{team.name}</span>
            </div>
            <h2 className="handoff-player">{slot.playerName}</h2>
            <p className="handoff-note">
              {en
                ? 'Match paused & screen hidden to protect fairness.'
                : '比赛已暂停并遮蔽画面。请确认由该选手本人继续操作。'}
            </p>
            {remainingRef.current !== null && (
              <div className="round-chip">
                <Icon name="clock" />
                {en ? 'Time left: ' : '剩余时间：'}
                {formatTimer(remainingRef.current)}
              </div>
            )}
            <button className="active handoff-cta" onClick={resumeFromMask}>
              {en ? 'Resume turn' : '继续操作'}
            </button>
          </div>
        </section>
      )}

      {contextLost && !pausedMask && (
        <div className="overlay">
          <section className="dialog" role="alertdialog" aria-label={en ? 'Graphics paused' : '画面已暂停'}>
            <h2>{en ? 'WebGL context lost' : '三维画面暂时中断'}</h2>
            <p>
              {en
                ? 'Graphics context was interrupted. Waiting for recovery, or reload to continue your saved match.'
                : '图形上下文意外中断。正在等待恢复，也可以刷新页面从当前进度继续。'}
            </p>
            <div className="choices">
              <button className="active" onClick={() => location.reload()}>
                <Icon name="retry" />
                {en ? 'Reload' : '刷新恢复'}
              </button>
            </div>
          </section>
        </div>
      )}

      {!pausedMask && status ? (
        <div className="loading">
          {status === 'loading'
            ? en
              ? 'Setting up…'
              : '刀台准备中…'
            : en
              ? 'Check WebGL 2 and hardware acceleration.'
              : '无法启动三维场景，请检查 WebGL 2 和硬件加速'}
        </div>
      ) : (
        !pausedMask &&
        !committed &&
        !modal && (
          <>
            <img className={originLogo ? 'logo' : 'logo citrus'} alt="Bisect" src={brand} />
            <div className="hud-top">
              <div className="match-turn-pill" style={{ borderColor: team.color }}>
                <span className="team-badge" style={{ background: team.color }}>
                  {team.badge}
                </span>
                <strong>{team.name}</strong>
                <span>{slot.playerName}</span>
                <small>{round.isTiebreaker ? 'TB' + round.tiebreakerIndex : 'R' + round.number + '/' + match.config.rounds}</small>
              </div>
              {remainingRef.current !== null && (
                <div
                  ref={timerElRef}
                  className={'timer' + (remainingRef.current <= 5000 ? ' urgent' : '')}
                  role="timer"
                  aria-label={en ? 'Time left' : '剩余时间'}
                  data-remaining-ms={Math.ceil(remainingRef.current)}
                >
                  <Icon name="clock" />
                  <span ref={timerTextRef}>{formatTimer(remainingRef.current)}</span>
                </div>
              )}
            </div>
            {!tool && (
              <MatchLeaderboard match={match} en={en} activeTeamId={slot.teamId} />
            )}
            <div className="right cluster">
              {circle(
                en ? (muted ? 'Unmute' : 'Mute') : muted ? '开启音效' : '关闭音效',
                muted ? <Icon name="mute" /> : <Icon name="sound" />,
                onToggleMute,
              )}
              {circle(en ? 'How to play' : '操作说明', <Icon name="help" />, () => openModal('help'))}
              {circle(en ? 'Settings' : '设置', <Icon name="settings" />, () => openModal('settings'))}
            </div>
            <div className="right camera">
              {circle(en ? 'Reset view R' : '重置视角 R', <Icon name="reset" />, () =>
                game.current?.resetView(),
              )}
              {circle(en ? 'Top view T' : '俯视 T', <Icon name="camera" />, () =>
                game.current?.resetView(true),
              )}
            </div>
            <div className="controls">
              {tool ? (
                <ToolPanel
                  tool={tool}
                  en={en}
                  deployed={deployed}
                  change={changeTool}
                  waiting={notice === 'wait'}
                />
              ) : mode === 'observe' && !notice ? (
                <div className="placement instruments" role="group" aria-label={observe}>
                  <button
                    disabled={used >= toolLimit}
                    onClick={() => changeTool({ kind: 'balance', value: 0, angle: 0 })}
                  >
                    {en ? 'Fulcrum' : '平衡支点'}
                  </button>
                  <button
                    disabled={used >= toolLimit}
                    onClick={() => changeTool({ kind: 'tilt', value: 6, angle: 0 })}
                  >
                    {en ? 'Tilt board' : '倾斜菜板'}
                  </button>
                  <span>
                    {en ? 'Uses' : '已用'} {used} / {Number.isFinite(toolLimit) ? toolLimit : '∞'}
                  </span>
                </div>
              ) : mode === 'place' && !notice ? (
                <div className="placement" role="group" aria-label={(en ? 'Drag the ' : '拖动') + item}>
                  <button aria-pressed={!rotate} onClick={() => select('place')}>
                    <Icon name="move" />
                    {en ? 'Move' : '移动'}
                  </button>
                  <button aria-pressed={rotate} onClick={() => select('place', true)}>
                    <Icon name="rotate" />
                    {en ? 'Rotate' : '旋转'}
                  </button>
                </div>
              ) : (
                <div className="hint" role="status">
                  {notice ? notices[notice] : mode === 'slice' && tips}
                </div>
              )}
              {!tool && (
                <nav>
                  {(Object.keys(modes) as Mode[]).map((m, i) => (
                    <button
                      key={m}
                      aria-pressed={m === mode}
                      className={m === mode ? 'active' : ''}
                      onClick={() => select(m)}
                    >
                      {icon && m === 'slice' ? (
                        <img src={icon} alt="" className="sticker" />
                      ) : (
                        <Icon name={i === 0 ? 'eye' : i === 1 ? 'hand' : 'melon'} />
                      )}
                      {modes[m]}
                    </button>
                  ))}
                </nav>
              )}
            </div>
            {!tool && (
              <div className="home">
                {circle(en ? 'Match menu' : '比赛暂停', <Icon name="home" />, () => openModal('home'))}
              </div>
            )}
            {!tool && document.fullscreenEnabled && (
              <div className="right full">
                {circle(
                  en ? (full ? 'Exit fullscreen' : 'Fullscreen') : full ? '退出全屏' : '全屏',
                  full ? <Icon name="exit" /> : <Icon name="full" />,
                  () => {
                    void (
                      document.fullscreenElement
                        ? document.exitFullscreen()
                        : document.documentElement.requestFullscreen()
                    ).catch(() => {})
                  },
                )}
              </div>
            )}
          </>
        )
      )}

      {modal === 'home' && !pausedMask && (
        <div className="overlay">
          <section className="dialog" role="dialog" aria-label={en ? 'Match paused' : '比赛暂停'}>
            <div className="close">
              {circle(en ? 'Close' : '关闭', <Icon name="close" />, () => openModal(''))}
            </div>
            <h2>{en ? 'Match Paused' : '比赛已暂停'}</h2>
            <p>
              {roundTitle(round, match.config.rounds, en)} · {team.badge} {team.name} · {slot.playerName}
            </p>
            <div className="choices">
              <button className="active" onClick={() => openModal('')}>
                {en ? 'Resume' : '继续本轮'}
              </button>
            </div>
            <div className="choices home-nav">
              <button
                onClick={() => {
                  onUpdateRef.current(
                    updateTurnCheckpoint(matchRef.current, {
                      remainingMs: remainingRef.current,
                      toolsUsed: usedRef.current,
                      pausedMask: true,
                    }),
                  )
                  openModal('')
                  onExitToMenu()
                }}
              >
                <Icon name="home" />
                {en ? 'Save & Menu' : '暂存并返回主菜单'}
              </button>
              <button
                onClick={() => {
                  openModal('')
                  onDiscardMatch()
                }}
              >
                {en ? 'End match' : '结束本场比赛'}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  )
}

type RevealStageProps = {
  match: MatchState
  brand: string
  lang: Language
  quality: Quality
  onStats: (fps: number) => void
  onUpdateMatch: (next: MatchState) => void
  registerQuality: (fn: ((q: Quality) => void) | null) => void
}

function MatchRevealStage({
  match,
  brand,
  lang,
  quality,
  onStats,
  onUpdateMatch,
  registerQuality,
}: RevealStageProps) {
  const en = lang === 'en'
  const round = currentRound(match)
  const slot = round.order[match.revealIndex]
  const sub = round.submissions[slot.teamId]
  const team = teamById(match, slot.teamId)!
  const hasAnySlice = useMemo(
    () => round.activeTeamIds.some((id) => round.submissions[id]?.status === 'sliced'),
    [round],
  )
  const scenario = useMemo(() => roundScenario(round, match.config), [round.number, round.item.kind, round.item.seed, match.config.timeLimit, match.config.toolLimit])

  const scene = useRef<HTMLCanvasElement>(null)
  const trail = useRef<HTMLCanvasElement>(null)
  const aim = useRef<HTMLDivElement>(null)
  const game = useRef<Awaited<ReturnType<typeof start>> | null>(null)

  const [engineReady, setEngineReady] = useState(!hasAnySlice)
  const [shownAttemptId, setShownAttemptId] = useState(sub.attemptId)
  const [subPhase, setSubPhase] = useState<'preparing' | 'scale' | 'timeout'>(
    sub.status === 'timeout' ? 'timeout' : 'preparing',
  )
  const [currentLocked, setCurrentLocked] = useState(sub.status === 'timeout')
  const [showRevealToast, setShowRevealToast] = useState(
    Boolean(match.lastHandoff && match.revealIndex === 0),
  )

  useEffect(() => {
    if (!showRevealToast) return
    const timer = window.setTimeout(() => setShowRevealToast(false), 2600)
    return () => clearTimeout(timer)
  }, [showRevealToast])

  const matchRef = useRef(match)
  matchRef.current = match
  const onUpdateRef = useRef(onUpdateMatch)
  onUpdateRef.current = onUpdateMatch
  const qualityRef = useRef(quality)
  qualityRef.current = quality

  useEffect(() => {
    if (!hasAnySlice) return
    let alive = true
    prepareAudio()
    import('./game')
      .then(({ start }) =>
        start(scene.current!, trail.current!, aim.current!, scenario, {
          revealOnly: true,
          notice: () => {},
          stats: onStats,
          dropped: () => {},
          sliced: () => {},
        }),
      )
      .then((g) => {
        if (!alive) {
          g.dispose()
          return
        }
        game.current = g
        if (qualityRef.current !== 'auto') g.setQuality(qualityRef.current)
        // Batch reveal shows weighing only; pause the 3D scene loop and use the engine strictly for pan portraits.
        g.pause(true)
        registerQuality((q) => g.setQuality(q))
        setEngineReady(true)
      })
      .catch((err) => {
        console.error(err)
        setEngineReady(true)
      })
    return () => {
      alive = false
      registerQuality(null)
      game.current?.dispose()
      game.current = null
    }
  }, [hasAnySlice, scenario])

  // Prepare silent cut-face portraits for the current team and jump straight into weighing.
  useEffect(() => {
    stopCues()
    setShownAttemptId(sub.attemptId)
    if (sub.status === 'timeout') {
      setSubPhase('timeout')
      setCurrentLocked(true)
      return
    }
    if (!engineReady || !game.current || !sub.plane || !sub.pose) {
      setSubPhase('preparing')
      setCurrentLocked(false)
      return
    }
    let alive = true
    setSubPhase('preparing')
    setCurrentLocked(false)
    void game.current
      .prepareSubmission({
        plane: sub.plane,
        pose: sub.pose,
        view: sub.view,
      })
      .then(() => {
        if (!alive) return
        game.current?.pause(true)
        setSubPhase('scale')
      })
    return () => {
      alive = false
    }
  }, [match.revealIndex, engineReady, sub.attemptId])

  const attemptSynced = shownAttemptId === sub.attemptId
  const revealedCount = match.revealIndex + (attemptSynced && currentLocked ? 1 : 0)
  const leader = liveLeader(round, revealedCount)
  const isLastTeam = match.revealIndex + 1 >= round.order.length
  const turnLabel = `${match.revealIndex + 1} / ${round.order.length}`

  function handleSkipRound() {
    stopCues()
    onUpdateRef.current(settleRound(matchRef.current))
  }

  function handleNextTeam() {
    stopCues()
    onUpdateRef.current(advanceReveal(matchRef.current))
  }

  return (
    <>
      {hasAnySlice && (
        <>
          <canvas id="scene" ref={scene} className="reveal-offscreen" aria-hidden="true" />
          <canvas id="trail" ref={trail} className="reveal-offscreen" aria-hidden="true" />
          <div id="aim" ref={aim} hidden aria-hidden="true" />
        </>
      )}

      {/* Live Leader Banner: strictly derived from already-revealed teams only. */}
      <div className="live-leader" role="status" data-revealed={revealedCount}>
        <span className="live-leader-tag">{roundTitle(round, match.config.rounds, en)}</span>
        {leader ? (
          <>
            <span>
              {leader.teamIds.length > 1
                ? en
                  ? 'Tied lead:'
                  : '并列领先：'
                : en
                  ? 'Leading:'
                  : '当前领先：'}
            </span>
            {leader.teamIds.map((tid) => {
              const t = teamById(match, tid)!
              return (
                <span key={tid} className="live-leader-team">
                  <span className="team-badge" style={{ background: t.color }}>
                    {t.badge}
                  </span>
                  <strong>{t.name}</strong>
                </span>
              )
            })}
            <b>
              {formatCentipoints(leader.pointsCp)} {en ? 'pts' : '分'}
            </b>
          </>
        ) : (
          <span>
            {revealedCount === 0
              ? en
                ? 'Batch reveal · Waiting for first weigh-in…'
                : '集中揭晓 · 等待首位称重…'
              : en
                ? 'No valid score yet'
                : '暂无人有效得分'}
          </span>
        )}
      </div>

      {showRevealToast && (
        <div className="handoff-toast reveal-toast" role="status" data-reason={match.lastHandoff?.reason}>
          <Icon name="shield" />
          <span>
            {match.lastHandoff?.reason === 'timeout'
              ? en
                ? "Time's up — all teams finished, revealing results!"
                : '时间到！全员已完成，开始集中揭晓'
              : en
                ? 'All teams finished — revealing results!'
                : '全员已完成，开始集中揭晓！'}
          </span>
        </div>
      )}

      <MatchLeaderboard
        match={match}
        en={en}
        activeTeamId={slot.teamId}
        revealedCount={revealedCount}
        inReveal
      />

      {(!attemptSynced || subPhase === 'preparing') && (
        <div className="overlay">
          <div className="loading">{en ? 'Preparing scale…' : '正在准备称重台…'}</div>
        </div>
      )}

      {attemptSynced && subPhase === 'scale' && sub.result && (
        <div className="overlay">
          <Scale
            key={sub.attemptId}
            brand={brand}
            en={en}
            result={sub.result}
            portraits={(trays) => game.current?.portraits(trays)}
            match={{
              teamName: team.name,
              teamBadge: team.badge,
              teamColor: team.color,
              playerName: slot.playerName,
              turnLabel,
              isLastTeam,
              onRevealed: () => setCurrentLocked(true),
              onNextTeam: handleNextTeam,
              onSkipRound: handleSkipRound,
            }}
          />
        </div>
      )}

      {attemptSynced && subPhase === 'timeout' && (
        <div className="overlay">
          <section className="dialog timeout-dialog" role="dialog" data-reveal-phase="timeout">
            <div className="scale-team-bar" style={{ borderColor: team.color }}>
              <span className="scale-team-badge" style={{ background: team.color }}>
                {team.badge}
              </span>
              <strong>{team.name}</strong>
              <span className="scale-team-player">{slot.playerName}</span>
              <em className="scale-team-order">{turnLabel}</em>
            </div>
            <h2>{en ? 'Timed out' : '超时未切'}</h2>
            <p className="timeout-score">0.00 {en ? 'pts' : '分'}</p>
            <p>
              {en
                ? 'No valid slice submitted before time expired.'
                : '本队在规定时间内未提交有效刀面，记 0 分。'}
            </p>
            <div className="choices">
              {!isLastTeam && (
                <button onClick={handleSkipRound}>
                  <Icon name="skip" />
                  {en ? 'Skip round' : '跳过整轮'}
                </button>
              )}
              <button className="active" onClick={handleNextTeam}>
                {isLastTeam
                  ? en
                    ? 'Round standings'
                    : '查看本轮排名'
                  : en
                    ? 'Next team'
                    : '下一队'}
                <Icon name="next" />
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  )
}

type MatchPlayProps = {
  match: MatchState
  brand: string
  originLogo: boolean
  lang: Language
  touch: boolean
  muted: boolean
  quality: Quality
  modal: ModalKind
  storageWarning: boolean
  openModal: (m: ModalKind) => void
  onToggleMute: () => void
  onStats: (fps: number) => void
  onUpdateMatch: (next: MatchState) => void
  onRematch: (config: MatchConfig) => void
  onNewMatch: () => void
  onExitToMenu: () => void
  onDiscardMatch: () => void
  registerQuality: (fn: ((q: Quality) => void) | null) => void
}

export function MatchPlay({
  match,
  brand,
  originLogo,
  lang,
  touch,
  muted,
  quality,
  modal,
  storageWarning,
  openModal,
  onToggleMute,
  onStats,
  onUpdateMatch,
  onRematch,
  onNewMatch,
  onExitToMenu,
  onDiscardMatch,
  registerQuality,
}: MatchPlayProps) {
  const en = lang === 'en'
  const round = currentRound(match)
  const slot = currentSlot(match)

  // Lazy post-round multi-team Review state.
  const [reviewRoundIdx, setReviewRoundIdx] = useState<number | null>(null)
  const [reviewTeamId, setReviewTeamId] = useState<string>('')
  const [reviewData, setReviewData] = useState<ReviewData | null>(null)
  const [reviewLoading, setReviewLoading] = useState(false)
  const reviewBuilderRef = useRef<{
    roundKey: string
    build: (sub: RoundState['submissions'][string]) => ReviewData | null
    dispose: () => void
  } | null>(null)

  useEffect(() => {
    return () => {
      reviewBuilderRef.current?.dispose()
      reviewBuilderRef.current = null
    }
  }, [match.id, match.roundIndex, match.phase])

  function closeReview() {
    setReviewRoundIdx(null)
    setReviewTeamId('')
    setReviewData(null)
    reviewBuilderRef.current?.dispose()
    reviewBuilderRef.current = null
  }

  async function openRoundReview(rIdx: number, teamId?: string) {
    const targetRound = match.rounds[rIdx]
    if (!targetRound) return
    const validSlots = targetRound.order.filter((s) => targetRound.submissions[s.teamId]?.status === 'sliced')
    if (validSlots.length === 0) return
    const chosenId = teamId && targetRound.submissions[teamId]?.status === 'sliced' ? teamId : validSlots[0].teamId
    const roundKey = `${match.id}:${targetRound.number}:${targetRound.item.kind}:${targetRound.item.seed}`
    setReviewLoading(true)
    setReviewRoundIdx(rIdx)
    setReviewTeamId(chosenId)
    try {
      let builder = reviewBuilderRef.current
      if (!builder || builder.roundKey !== roundKey) {
        builder?.dispose()
        const { createRoundReviewBuilder } = await import('./review/build')
        const created = createRoundReviewBuilder(targetRound.item.kind, targetRound.item.seed)
        builder = { roundKey, ...created }
        reviewBuilderRef.current = builder
      }
      const data = builder.build(targetRound.submissions[chosenId])
      setReviewData(data)
    } finally {
      setReviewLoading(false)
    }
  }

  const reviewTabs: ReviewTeamTab[] = useMemo(() => {
    if (reviewRoundIdx === null) return []
    const r = match.rounds[reviewRoundIdx]
    if (!r) return []
    return r.order
      .filter((s) => r.submissions[s.teamId]?.status === 'sliced')
      .map((s) => {
        const t = teamById(match, s.teamId)!
        const sub = r.submissions[s.teamId]
        return {
          teamId: t.id,
          name: t.name,
          badge: t.badge,
          color: t.color,
          playerName: s.playerName,
          points: sub.pointsCp / 100,
        }
      })
  }, [match, reviewRoundIdx])

  const circle = (name: string, glyph: ReactNode, fn: () => void) => (
    <button className="circle" title={name} aria-label={name} onClick={fn}>
      {glyph}
    </button>
  )

  if (match.phase === 'handoff' && slot) {
    const team = teamById(match, slot.teamId)!
    const handoffNotice = match.lastHandoff
    return (
      <section className="match-curtain" data-phase="handoff" aria-label={en ? 'Device handoff' : '交接设备'}>
        <div className="match-top-bar">
          <div className={'round-chip' + (round.isTiebreaker ? ' tiebreaker' : '')}>
            {roundTitle(round, match.config.rounds, en)} · {match.turnIndex + 1} / {round.order.length}
          </div>
          <div className="cluster">
            {circle(en ? 'Main menu' : '暂存并返回主菜单', <Icon name="home" />, onExitToMenu)}
            {circle(
              en ? (muted ? 'Unmute' : 'Mute') : muted ? '开启音效' : '关闭音效',
              muted ? <Icon name="mute" /> : <Icon name="sound" />,
              onToggleMute,
            )}
            {circle(en ? 'Settings' : '设置', <Icon name="settings" />, () => openModal('settings'))}
          </div>
        </div>
        {handoffNotice && (
          <div className="handoff-toast" role="status" data-reason={handoffNotice.reason}>
            <Icon name="shield" />
            <span>
              {handoffNotice.reason === 'timeout'
                ? en
                  ? `Time's up! Pass the device to ${team.name} · ${slot.playerName}`
                  : `时间到！请换人，将设备交给 ${team.name} · ${slot.playerName}`
                : en
                  ? `Locked in! Pass the device to ${team.name} · ${slot.playerName}`
                  : `已提交！请换人，将设备交给 ${team.name} · ${slot.playerName}`}
            </span>
          </div>
        )}
        {storageWarning && (
          <div className="match-banner warn" role="status">
            {en ? 'Storage unavailable — temporary session only.' : '本地存储不可用，进度仅临时保存。'}
          </div>
        )}
        <MatchLeaderboard match={match} en={en} activeTeamId={slot.teamId} />
        <div className="handoff-card">
          <div className={'round-chip' + (round.isTiebreaker ? ' tiebreaker' : '')}>
            {roundTitle(round, match.config.rounds, en)}
          </div>
          <div className="handoff-team" style={{ background: team.color }}>
            <i>{team.badge}</i>
            <span>{team.name}</span>
          </div>
          <h2 className="handoff-player">{slot.playerName}</h2>
          <p className="handoff-note">
            {en
              ? 'Pass the device to this player. The timer starts only after Ready.'
              : '请将设备交给该选手。点击准备并加载完成后开始计时。'}
          </p>
          <button className="active handoff-cta" onClick={() => onUpdateMatch(beginTurn(match))}>
            {en ? 'Ready' : '准备好了'}
          </button>
        </div>
      </section>
    )
  }

  if (match.phase === 'playing' && slot) {
    return (
      <MatchTurnStage
        key={`${match.id}:${round.number}:${slot.teamId}`}
        match={match}
        brand={brand}
        originLogo={originLogo}
        lang={lang}
        touch={touch}
        muted={muted}
        quality={quality}
        modal={modal}
        openModal={openModal}
        onToggleMute={onToggleMute}
        onStats={onStats}
        onUpdateMatch={onUpdateMatch}
        onExitToMenu={onExitToMenu}
        onDiscardMatch={onDiscardMatch}
        registerQuality={registerQuality}
      />
    )
  }

  if (match.phase === 'reveal') {
    return (
      <MatchRevealStage
        key={`${match.id}:reveal:${round.number}`}
        match={match}
        brand={brand}
        lang={lang}
        quality={quality}
        onStats={onStats}
        onUpdateMatch={onUpdateMatch}
        registerQuality={registerQuality}
      />
    )
  }

  if (match.phase === 'round-result' && round.settlement) {
    const settlement = round.settlement
    const decision = evaluatePostRound(match)
    const standings = rankedStandings(match)
    const hasValidSlice = round.activeTeamIds.some((id) => round.submissions[id]?.status === 'sliced')
    const canReview = match.config.allowReview && hasValidSlice

    return (
      <section className="match-curtain" data-phase="round-result" aria-label={en ? 'Round results' : '本轮结算'}>
        <div className="match-top-bar">
          <div className={'round-chip' + (round.isTiebreaker ? ' tiebreaker' : '')}>
            {roundTitle(round, match.config.rounds, en)}
          </div>
          <div className="cluster">
            {circle(en ? 'Main menu' : '暂存并返回主菜单', <Icon name="home" />, onExitToMenu)}
            {circle(en ? 'Settings' : '设置', <Icon name="settings" />, () => openModal('settings'))}
          </div>
        </div>

        <div className="standings-dialog">
          <div className="standings-head">
            <h2>
              {round.isTiebreaker
                ? en
                  ? `Tiebreaker #${round.tiebreakerIndex} Results`
                  : `加赛第 ${round.tiebreakerIndex} 轮结果`
                : en
                  ? `Round ${round.number} Results`
                  : `第 ${round.number} 轮结算`}
            </h2>
            <div className="fruit-meta-pill">
              <FruitBadge kind={round.item.kind} />
              <span>
                {items[round.item.kind].name[lang]} · #{round.item.seed} ({en ? 'Diff ' : '难度 '}
                {round.item.difficulty})
              </span>
            </div>
            {settlement.allTimeout ? (
              <div className="winner-callout">
                {en ? 'All teams timed out — no points awarded' : '全员超时未切 · 本轮无人得分'}
              </div>
            ) : (
              <div className="winner-callout">
                <Icon name="trophy" />
                {settlement.winnerTeamIds.length > 1
                  ? en
                    ? 'Round tie: '
                    : '本轮并列第一：'
                  : en
                    ? 'Round winner: '
                    : '本轮第一：'}
                {settlement.winnerTeamIds.map((tid) => {
                  const t = teamById(match, tid)!
                  return (
                    <strong key={tid}>
                      {t.badge} {t.name}
                    </strong>
                  )
                })}
              </div>
            )}
          </div>

          <div className="board-table-wrap">
            <table className="board-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{en ? 'Team / Player' : '队伍 / 选手'}</th>
                  <th>{en ? 'Gap' : '重量差'}</th>
                  <th>{en ? 'Scraps' : '碎块损耗'}</th>
                  <th>{en ? 'Score F' : '综合分'}</th>
                  <th>{en ? 'Earned' : '本轮得分'}</th>
                </tr>
              </thead>
              <tbody>
                {settlement.outcomes.map((out) => {
                  const t = teamById(match, out.teamId)!
                  return (
                    <tr key={out.teamId} className={out.isWinner ? 'winner-row' : ''}>
                      <td>#{out.rank}</td>
                      <td>
                        <span className="team-cell">
                          <span className="team-badge" style={{ background: t.color }}>
                            {t.badge}
                          </span>
                          <strong>{t.name}</strong>
                          <small>{out.playerName}</small>
                        </span>
                      </td>
                      <td>
                        {out.status === 'timeout' ? (
                          <span className="timeout-pill">{en ? 'Timeout' : '超时'}</span>
                        ) : (
                          formatGrams(out.diffCg ?? 0) + ' g'
                        )}
                      </td>
                      <td>
                        {out.status === 'timeout'
                          ? '—'
                          : out.lostCg > 0
                            ? `${formatGrams(out.lostCg)} g (−${out.deduction.toFixed(2)})`
                            : '0.00 g'}
                      </td>
                      <td>
                        <b>{formatCentipoints(out.pointsCp)}</b>
                      </td>
                      <td>
                        {round.isTiebreaker ? (
                          <span className={'delta-pill' + (out.isWinner ? '' : ' zero')}>
                            {out.isWinner ? (en ? 'TB Lead' : '加赛领先') : en ? 'Tiebreaker' : '加赛轮'}
                          </span>
                        ) : match.config.scoring === 'pk' ? (
                          <span className={'delta-pill' + (out.deltaPkWins > 0 ? '' : ' zero')}>
                            +{out.deltaPkWins} {en ? 'W' : '胜'}
                          </span>
                        ) : (
                          <span className={'delta-pill' + (out.deltaPointsCp > 0 ? '' : ' zero')}>
                            +{formatCentipoints(out.deltaPointsCp)}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <h3 className="standings-section-title">
            {en
              ? `Match Standings (${match.config.scoring === 'pk' ? 'PK Wins' : 'Total Points'})`
              : `总积分榜（${match.config.scoring === 'pk' ? 'PK 胜场制' : '累计积分制'}）`}
          </h3>
          <div className="board-table-wrap">
            <table className="board-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{en ? 'Team' : '队伍'}</th>
                  {match.config.scoring === 'pk' && <th>{en ? 'PK Wins' : '胜场分'}</th>}
                  <th>{en ? 'Total F' : '累计综合分'}</th>
                  <th>{en ? 'Best cut' : '最佳单刀'}</th>
                </tr>
              </thead>
              <tbody>
                {standings.map((st) => {
                  const t = teamById(match, st.teamId)!
                  return (
                    <tr key={st.teamId} className={st.rank === 1 ? 'winner-row' : ''}>
                      <td>#{st.rank}</td>
                      <td>
                        <span className="team-cell">
                          <span className="team-badge" style={{ background: t.color }}>
                            {t.badge}
                          </span>
                          <strong>{t.name}</strong>
                        </span>
                      </td>
                      {match.config.scoring === 'pk' && (
                        <td>
                          <b>{st.pkWins}</b>
                        </td>
                      )}
                      <td>{formatCentipoints(st.totalPointsCp)}</td>
                      <td>{formatCentipoints(st.bestCutCp)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="choices">
            {canReview && (
              <button onClick={() => void openRoundReview(match.roundIndex)}>
                <Icon name="eye" />
                {en ? 'Review cuts' : '复盘本轮刀法'}
              </button>
            )}
            {decision && (
              <button
                className="active"
                onClick={() => {
                  closeReview()
                  onUpdateMatch(advanceAfterRound(match))
                }}
              >
                {decision.kind === 'next-regular' ? (
                  <>
                    {en ? `Next Round (${decision.nextRoundNumber})` : `进入第 ${decision.nextRoundNumber} 轮`}
                    <Icon name="next" />
                  </>
                ) : decision.kind === 'tiebreaker' ? (
                  <>
                    <Icon name="trophy" />
                    {decision.replayAllTimeout
                      ? en
                        ? `Replay Tiebreaker #${decision.tiebreakerIndex}`
                        : `全员超时 · 重赛加赛第 ${decision.tiebreakerIndex} 轮`
                      : en
                        ? `Start Tiebreaker #${decision.tiebreakerIndex} (${decision.teamIds.length} teams)`
                        : `进入加赛第 ${decision.tiebreakerIndex} 轮（${decision.teamIds.length} 队）`}
                  </>
                ) : (
                  <>
                    <Icon name="trophy" />
                    {en ? 'Match Summary' : '查看最终颁奖'}
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {(reviewLoading || reviewData) && (
          <div className="overlay">
            {reviewLoading || !reviewData ? (
              <div className="loading">{en ? 'Loading review…' : '正在准备复盘…'}</div>
            ) : (
              <Suspense fallback={<div className="loading">{en ? 'Loading…' : '加载中…'}</div>}>
                <Review
                  key={reviewRoundIdx + ':' + reviewTeamId}
                  data={reviewData}
                  en={en}
                  close={closeReview}
                  teams={reviewTabs}
                  activeTeamId={reviewTeamId}
                  onSelectTeam={(tid) => void openRoundReview(reviewRoundIdx!, tid)}
                />
              </Suspense>
            )}
          </div>
        )}
      </section>
    )
  }

  // Match Summary Podium
  const standings = rankedStandings(match)
  const champion = match.winnerTeamId ? teamById(match, match.winnerTeamId) : teamById(match, standings[0].teamId)
  const tiebreakers = match.rounds.filter((r) => r.isTiebreaker && r.settlement)
  const lastRoundIdx = match.rounds.length - 1
  const canReviewLast =
    match.config.allowReview &&
    match.rounds[lastRoundIdx]?.activeTeamIds.some((id) => match.rounds[lastRoundIdx].submissions[id]?.status === 'sliced')

  return (
    <section className="match-curtain" data-phase="summary" aria-label={en ? 'Match summary' : '比赛总结'}>
      <div className="standings-dialog">
        <div className="standings-head">
          <Icon name="trophy" />
          <h2>{en ? 'Match Champion!' : '比赛结束 · 最终冠军！'}</h2>
          {champion && (
            <div className="handoff-team" style={{ background: champion.color }}>
              <i>{champion.badge}</i>
              <span>{champion.name}</span>
            </div>
          )}
          {match.wonByTiebreaker && (
            <div className="winner-callout">
              {en
                ? `Decided by Tiebreaker (${tiebreakers.length} extra round${tiebreakers.length > 1 ? 's' : ''})`
                : `加赛决胜！（共加赛 ${tiebreakers.length} 轮，常规赛总分保持不变）`}
            </div>
          )}
        </div>

        <h3 className="standings-section-title">
          {en ? 'Final Regular Standings' : '常规赛最终积分榜'}
        </h3>
        <div className="board-table-wrap">
          <table className="board-table">
            <thead>
              <tr>
                <th>#</th>
                <th>{en ? 'Team' : '队伍'}</th>
                {match.config.scoring === 'pk' && <th>{en ? 'PK Wins' : '胜场分'}</th>}
                <th>{en ? 'Total F' : '累计综合分'}</th>
                <th>{en ? 'Best Cut' : '最佳单刀'}</th>
                <th>{en ? 'Timeouts' : '超时'}</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((st) => {
                const t = teamById(match, st.teamId)!
                return (
                  <tr key={st.teamId} className={t.id === champion?.id ? 'winner-row' : ''}>
                    <td>#{st.rank}</td>
                    <td>
                      <span className="team-cell">
                        <span className="team-badge" style={{ background: t.color }}>
                          {t.badge}
                        </span>
                        <strong>{t.name}</strong>
                      </span>
                    </td>
                    {match.config.scoring === 'pk' && (
                      <td>
                        <b>{st.pkWins}</b>
                      </td>
                    )}
                    <td>{formatCentipoints(st.totalPointsCp)}</td>
                    <td>{formatCentipoints(st.bestCutCp)}</td>
                    <td>{st.timeouts}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {tiebreakers.length > 0 && (
          <div className="tiebreaker-log">
            <h3>{en ? 'Tiebreaker Log (recorded separately)' : '加赛记录（独立记录，不改动常规总分）'}</h3>
            {tiebreakers.map((tb) => (
              <p key={tb.number}>
                {en ? `TB #${tb.tiebreakerIndex}` : `加赛 #${tb.tiebreakerIndex}`} ({items[tb.item.kind].name[lang]}):{' '}
                {tb.settlement!.outcomes
                  .map((o) => {
                    const t = teamById(match, o.teamId)!
                    return `${t.badge}${t.name} ${o.status === 'timeout' ? (en ? 'Timeout' : '超时') : formatCentipoints(o.pointsCp)}`
                  })
                  .join(' · ')}
              </p>
            ))}
          </div>
        )}

        <div className="choices">
          {canReviewLast && (
            <button onClick={() => void openRoundReview(lastRoundIdx)}>
              <Icon name="eye" />
              {en ? 'Review last round' : '复盘末轮'}
            </button>
          )}
          <button className="active" onClick={() => onRematch(match.config)}>
            <Icon name="retry" />
            {en ? 'Rematch' : '再来一局'}
          </button>
          <button onClick={onNewMatch}>{en ? 'New setup' : '重新配置'}</button>
          <button onClick={onExitToMenu}>
            <Icon name="home" />
            {en ? 'Main menu' : '主菜单'}
          </button>
        </div>
      </div>

      {(reviewLoading || reviewData) && (
        <div className="overlay">
          {reviewLoading || !reviewData ? (
            <div className="loading">{en ? 'Loading review…' : '正在准备复盘…'}</div>
          ) : (
            <Suspense fallback={<div className="loading">{en ? 'Loading…' : '加载中…'}</div>}>
              <Review
                key={reviewRoundIdx + ':' + reviewTeamId}
                data={reviewData}
                en={en}
                close={closeReview}
                teams={reviewTabs}
                activeTeamId={reviewTeamId}
                onSelectTeam={(tid) => void openRoundReview(reviewRoundIdx!, tid)}
              />
            </Suspense>
          )}
        </div>
      )}
    </section>
  )
}
