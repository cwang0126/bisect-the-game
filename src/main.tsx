import './style.css'
import './menu.css'
import './match.css'
import { lazy, Suspense, useEffect, useState, useRef, type ChangeEvent, type MouseEvent, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Scale } from './Scale'
import { nextToolCount, type Tool } from './tools'
import { ToolPanel } from './ToolPanel'
import { labels, language, type Language } from './language'
import { APP_VERSION } from './version'
import {
  preferences,
  configure,
  click,
  slashSound,
  prepareAudio,
  unlock,
  visibilityChanged,
  disposeFeedback,
  stopCues,
  type Settings,
} from './feedback'
import { Icon } from './icons'
import { Menu, fruitIcons } from './Menu'
import { Levels } from './LevelSelect'
import { PracticeSelect } from './PracticeSelect'
import { createMatch, type MatchConfig, type MatchState } from './match'

const MatchSetup = lazy(() => import('./MatchSetup').then((m) => ({ default: m.MatchSetup })))
const MatchPlay = lazy(() => import('./MatchPlay').then((m) => ({ default: m.MatchPlay })))
import arc from '../assets/images/Bisect_logo_citrus_arc_512.png'
import { thresholds, type Chapter, type Result } from './model'
import {
  items,
  levelScenario,
  parseRoute,
  practiceScenario,
  randomSeed,
  routeUrl,
  type Kind,
  type Route,
  type Scenario,
} from './scenario'
import { firstLevelOfKind, levelById, nextLevel, type LevelConfig } from './levels'
import {
  checkStorageAvailable,
  commitImportedSave,
  exportSaveEnvelope,
  isUnlocked,
  loadSave,
  persistSave,
  readPracticeBest,
  recordLevelResult,
  recordPracticeResult,
  resetProgress,
  updateActiveMatch,
  validateSaveImport,
  writeLegacyBest,
  type SaveData,
} from './storage'
import type { start, Mode, Notice, Quality } from './game'
import { parseQuality } from './quality'
import {
  initialPwaState,
  isSafeUpdateView,
  resolveAssetUrl,
  startPwa,
  type PwaController,
  type PwaState,
} from './pwa'

const logoVariant = new URLSearchParams(location.search).get('logo')
const variants = new Map([
  ['arc', arc],
  ['origin', resolveAssetUrl(import.meta.env.BASE_URL, 'logo.png')],
])
const brand = variants.get(logoVariant ?? '') ?? arc
const touch = matchMedia('(pointer: coarse)').matches

document.documentElement.style.setProperty(
  '--bg-wide',
  `url("${resolveAssetUrl(import.meta.env.BASE_URL, 'seaside.jpg')}")`,
)
document.documentElement.style.setProperty(
  '--bg-tall',
  `url("${resolveAssetUrl(import.meta.env.BASE_URL, 'seaside-tall.jpg')}")`,
)

const noop = () => {}

function getStorage(): Storage | null {
  try {
    return localStorage
  } catch {
    return null
  }
}

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* Storage may be disabled. */
  }
}

function formatTimer(ms: number) {
  const clamped = Math.max(0, ms)
  if (clamped <= 10000) return (Math.ceil(clamped / 100) / 10).toFixed(1) + 's'
  return Math.ceil(clamped / 1000) + 's'
}

type ModalKind = '' | 'help' | 'settings' | 'home'

type PlayProps = {
  scenario: Scenario
  lang: Language
  save: SaveData
  muted: boolean
  quality: Quality
  modal: ModalKind
  openModal: (m: ModalKind) => void
  onToggleMute: () => void
  onStats: (fps: number) => void
  onResult: (scenario: Scenario, result: Result) => { unlockedNext: LevelConfig | null; isNewBest: boolean }
  onNavigate: (route: Route) => void
  registerQuality: (fn: ((q: Quality) => void) | null) => void
}

function Play({
  scenario,
  lang,
  save,
  muted,
  quality,
  modal,
  openModal,
  onToggleMute,
  onStats,
  onResult,
  onNavigate,
  registerQuality,
}: PlayProps) {
  const scene = useRef<HTMLCanvasElement>(null),
    aim = useRef<HTMLDivElement>(null),
    trail = useRef<HTMLCanvasElement>(null)
  const game = useRef<Awaited<ReturnType<typeof start>> | null>(null)
  const [mode, setMode] = useState<Mode>('slice')
  const [tool, setTool] = useState<Tool | null>(null)
  const [used, setUsed] = useState(0)
  const [deployed, setDeployed] = useState(false)
  const [rotate, setRotate] = useState(false)
  const [notice, hint] = useState<Notice>('')
  const [status, setStatus] = useState<'loading' | 'error' | ''>('loading')
  const [contextLost, setContextLost] = useState(false)
  const [full, fullscreen] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [outcome, setOutcome] = useState<{ unlockedNext: LevelConfig | null; isNewBest: boolean }>({
    unlockedNext: null,
    isNewBest: false,
  })
  const [cut, lock] = useState(false)
  const [committed, setCommitted] = useState(false)
  const [timedOut, setTimedOut] = useState(false)
  const pendingResultRef = useRef<Result | null>(null)
  const remainingRef = useRef<number | null>(
    scenario.timeLimit !== null ? scenario.timeLimit * 1000 : null,
  )
  const timerElRef = useRef<HTMLDivElement>(null)
  const timerTextRef = useRef<HTMLSpanElement>(null)
  const [nextPracticeSeed, setNextPracticeSeed] = useState(() =>
    randomSeed([scenario.seed, items[scenario.kind].levelSeed]),
  )

  const en = lang === 'en'
  const { kind, difficulty, chapter, toolLimit, practice, levelId } = scenario
  const curved = kind === 'banana'
  const icon = fruitIcons[kind]
  const [target] = thresholds(chapter)
  const { item, title, modes, observe, notices, home, focus } = labels(lang, touch, scenario)

  const qualityRef = useRef(quality)
  qualityRef.current = quality
  const onResultRef = useRef(onResult)
  onResultRef.current = onResult

  useEffect(() => {
    let alive = true
    const onFull = () => fullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFull)
    const loading = import('./game')
    prepareAudio()
    loading
      .then(({ start }) =>
        start(scene.current!, trail.current!, aim.current!, scenario, {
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
          sliced: (r, replay) => {
            lock(true)
            setCommitted(true)
            pendingResultRef.current = r
            if (!replay) {
              slashSound(kind)
              setOutcome(onResultRef.current(scenario, r))
            } else {
              setOutcome({ unlockedNext: null, isNewBest: false })
            }
          },
          cutSettled: () => {
            if (!alive || !pendingResultRef.current) return
            const r = pendingResultRef.current
            pendingResultRef.current = null
            setResult(r)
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
      .catch((e) => {
        console.error(e)
        setStatus('error')
      })
    return () => {
      alive = false
      pendingResultRef.current = null
      registerQuality(null)
      game.current?.dispose()
      game.current = null
      document.removeEventListener('fullscreenchange', onFull)
    }
  }, [scenario])

  useEffect(() => {
    game.current?.pause(!!modal || !!result || timedOut)
  }, [modal, result, timedOut])

  // Countdown timer for timed Chapter 3 levels (updates DOM refs directly to avoid 120Hz React re-renders).
  useEffect(() => {
    if (scenario.timeLimit === null || status !== '' || modal || result || timedOut || committed) return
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
            lock(true)
            setTool(null)
            setDeployed(false)
            setTimedOut(true)
          }
          return
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [scenario.timeLimit, status, modal, result, timedOut, committed])

  function changeTool(next: Tool | null, apply = deployed) {
    if (apply) {
      const count = nextToolCount(used, toolLimit, deployed ? tool : null, next)
      if (count === null) return
      if (!game.current?.tool(next)) {
        hint('wait')
        return
      }
      setUsed(count)
      setDeployed(!!next)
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

  function reset() {
    stopCues()
    openModal('')
    pendingResultRef.current = null
    setResult(null)
    setOutcome({ unlockedNext: null, isNewBest: false })
    setTimedOut(false)
    setCommitted(false)
    remainingRef.current = scenario.timeLimit !== null ? scenario.timeLimit * 1000 : null
    if (timerElRef.current && remainingRef.current !== null) {
      timerElRef.current.dataset.remainingMs = String(Math.ceil(remainingRef.current))
      timerElRef.current.classList.toggle('urgent', remainingRef.current <= 5000)
    }
    if (timerTextRef.current && remainingRef.current !== null) {
      timerTextRef.current.textContent = formatTimer(remainingRef.current)
    }
    lock(false)
    game.current?.reset()
    setTool(null)
    setDeployed(false)
    setUsed(0)
    select('slice')
  }

  const best = practice
    ? readPracticeBest(getStorage(), save, kind, scenario.seed)
    : save.levels[levelId ?? '']?.bestPoints ?? 0

  const nextCampaignLevel =
    !practice && levelId && result && result.stars >= 1 ? nextLevel(levelId) : null

  const tips = {
    slice: touch ? (
      notices.ready
    ) : en ? (
      <>
        Hold <kbd>Space</kbd> and swipe
      </>
    ) : (
      <>
        按住 <kbd>空格</kbd> 移动鼠标挥刀
      </>
    ),
  }

  const circle = (name: string, glyph: ReactNode, fn: () => void) => (
    <button className="circle" title={name} aria-label={name} onClick={fn}>
      {glyph}
    </button>
  )

  const anotherRoute: Route = {
    view: 'play',
    scenario: practiceScenario(kind, nextPracticeSeed),
  }
  const practiceListRoute: Route = { view: 'practice' }
  const firstMelonRoute: Route = {
    view: 'play',
    scenario: levelScenario(firstLevelOfKind('watermelon')!),
  }
  const zhCounter =
    curved || kind === 'carrot' || kind === 'toothpaste-tube'
      ? '换一根'
      : kind === 'sunflower'
        ? '换一朵'
        : kind === 'drink-bottle' || kind === 'bowling-pin'
          ? '换一瓶'
          : kind === 'plush-bear' || kind === 'rubber-duck'
            ? '换一只'
            : kind === 'apple' || kind === 'avocado' || kind === 'watermelon'
              ? '换一颗'
              : '换一个'

  function navLink(route: Route, afterClick?: () => void) {
    return (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
      e.preventDefault()
      afterClick?.()
      onNavigate(route)
    }
  }

  return (
    <>
      <canvas id="scene" ref={scene} aria-label={item + (en ? ' cutting board' : '切割台')} />
      <canvas id="trail" ref={trail} />
      <div id="aim" ref={aim} hidden aria-hidden="true" />
      {contextLost && (
        <div className="overlay">
          <section className="dialog" role="alertdialog" aria-label={en ? 'Graphics paused' : '画面已暂停'}>
            <h2>{en ? 'WebGL context lost' : '三维画面暂时中断'}</h2>
            <p>
              {en
                ? 'Graphics context was interrupted. Waiting for recovery, or reload to continue.'
                : '图形上下文意外中断。正在等待自动恢复，也可以刷新页面继续。'}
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
      {status ? (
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
        !cut &&
        !modal && (
          <>
            <img
              className={logoVariant === 'origin' ? 'logo' : 'logo citrus'}
              alt="Bisect"
              src={brand}
            />
            <div className="hud-top">
              <div className="level">
                <Icon name="star" />
                <strong>{title}</strong>
                <span>{en ? 'Goal ' + target + ' pts' : '目标 ' + target + ' 分'}</span>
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
                  {notice ? notices[notice] : mode === 'slice' && tips.slice}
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
                {circle(en ? 'Home' : '主页', <Icon name="home" />, () => openModal('home'))}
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

      {result && (
        <div className="overlay">
          <Scale
            brand={brand}
            en={en}
            portraits={game.current!.portraits}
            review={game.current!.review}
            result={result}
            onReset={reset}
            nextLevel={nextCampaignLevel}
            onNextLevel={
              nextCampaignLevel
                ? () => onNavigate({ view: 'play', scenario: levelScenario(nextCampaignLevel) })
                : undefined
            }
            unlockedNext={outcome.unlockedNext}
            isNewBest={outcome.isNewBest}
          />
        </div>
      )}

      {timedOut && !result && (
        <div className="overlay">
          <section className="dialog timeout-dialog" role="dialog" aria-label={en ? "Time's up" : '时间到'}>
            <h2>{en ? "Time's up!" : '时间到！'}</h2>
            <div className="stars" aria-label={en ? '0 stars' : '0 星'}>
              {[1, 2, 3].map((n) => (
                <Icon key={n} name="star" dim />
              ))}
            </div>
            <p className="timeout-score">0.00 {en ? 'pts' : '分'}</p>
            <p>
              {en
                ? 'No slice before the clock ran out. Try again!'
                : '超时未完成挥刀记 0 分，再试一次吧！'}
            </p>
            <div className="choices">
              <button onClick={() => onNavigate({ view: 'levels', chapter })}>
                <Icon name="levels" />
                {en ? 'Levels' : '关卡选择'}
              </button>
              <button className="active" onClick={reset}>
                <Icon name="retry" />
                {en ? 'Slice again' : '再切一次'}
              </button>
            </div>
          </section>
        </div>
      )}

      {modal === 'home' && !result && !timedOut && (
        <div className="overlay">
          <section className="dialog" role="dialog">
            <div className="close">
              {circle(en ? 'Close' : '关闭', <Icon name="close" />, () => openModal(''))}
            </div>
            <img className="title" src={brand} alt="Bisect" />
            <h2>{home}</h2>
            {focus && <p className="home-focus">{focus}</p>}
            <p>
              {practice ? (en ? 'Seed ' : '编号 ') + scenario.seed : title} · {en ? 'Best' : '最佳'}{' '}
              {best.toFixed(2)} {en ? 'pts' : '分'}
            </p>
            <div className="choices">
              <button onClick={reset}>{en ? 'Restart' : '重新开始'}</button>
              <button className="active" onClick={() => openModal('')}>
                {en ? 'Resume' : '继续游戏'}
              </button>
            </div>
            <div className="choices home-nav">
              <button onClick={() => onNavigate({ view: 'levels', chapter })}>
                <Icon name="levels" />
                {en ? 'Levels' : '关卡选择'}
              </button>
              <button onClick={() => onNavigate({ view: 'menu' })}>
                <Icon name="home" />
                {en ? 'Main menu' : '主菜单'}
              </button>
            </div>
            <div className="item-links">
              <a
                className="switch-item"
                href={routeUrl(anotherRoute, location.href).href}
                onClick={navLink(anotherRoute, () =>
                  setNextPracticeSeed(randomSeed([nextPracticeSeed, scenario.seed, items[kind].levelSeed])),
                )}
              >
                {en ? 'New ' + item : zhCounter + item}
              </a>
              {practice ? (
                <a
                  className="switch-item"
                  href={routeUrl(practiceListRoute, location.href).href}
                  onClick={navLink(practiceListRoute)}
                >
                  {en ? 'Back to items' : '返回物品选择'}
                </a>
              ) : (
                levelId !== '1-1' && (
                  <a
                    className="switch-item"
                    href={routeUrl(firstMelonRoute, location.href).href}
                    onClick={navLink(firstMelonRoute)}
                  >
                    {en ? 'Back to level 1-1' : '返回西瓜关卡'}
                  </a>
                )
              )}
            </div>
          </section>
        </div>
      )}
    </>
  )
}

function resolveRoute(candidate: Route, save: SaveData): { route: Route; locked: string | null } {
  if (candidate.view === 'match' && !save.activeMatch) {
    return {
      route: { view: 'match-setup', devTimeOverride: candidate.devTimeOverride },
      locked: null,
    }
  }
  if (
    candidate.view === 'play' &&
    !candidate.scenario.practice &&
    !candidate.scenario.directPreview &&
    candidate.scenario.levelId &&
    !isUnlocked(save, candidate.scenario.levelId)
  ) {
    const level = levelById(candidate.scenario.levelId)
    return {
      route: { view: 'levels', chapter: level?.chapter ?? 1 },
      locked: candidate.scenario.levelId,
    }
  }
  return { route: candidate, locked: null }
}

function App() {
  const [storageWarning, setStorageWarning] = useState<boolean>(() => !checkStorageAvailable(getStorage()))
  const [save, setSave] = useState<SaveData>(() =>
    loadSave(getStorage(), { allowShortTime: import.meta.env.DEV }),
  )
  const initial = useRef<ReturnType<typeof resolveRoute> | null>(null)
  if (!initial.current) {
    initial.current = resolveRoute(parseRoute(location.search, import.meta.env.DEV), save)
  }
  const [route, setRoute] = useState<Route>(initial.current.route)
  const [lockedNotice, setLockedNotice] = useState<string | null>(initial.current.locked)
  const [quality, setQuality] = useState<Quality>(() => parseQuality(read('bisect:quality')))
  const [muted, mute] = useState(() => read('mute') === 'yes')
  const [settings, setSettings] = useState(() => preferences(read('bisect:feedback')))
  const [lang, setLang] = useState(() => language(read('bisect:lang')))
  const [modal, openModal] = useState<ModalKind>('')
  const [saveFeedback, setSaveFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [pwa, setPwa] = useState<PwaState>(() => initialPwaState())
  const pwaRef = useRef<PwaController | null>(null)
  const importInputRef = useRef<HTMLInputElement>(null)

  const qualityCallback = useRef<((q: Quality) => void) | null>(null)
  const saveRef = useRef(save)
  saveRef.current = save

  const en = lang === 'en'

  function changeQuality(q: Quality) {
    setQuality(q)
    write('bisect:quality', q)
    qualityCallback.current?.(q)
  }

  function changeLanguage(value: Language) {
    setLang(value)
    write('bisect:lang', value)
  }

  function adjust(next: Settings) {
    setSettings(next)
    write('bisect:feedback', JSON.stringify(next))
  }

  function toggleMute() {
    mute((prev) => {
      write('mute', prev ? 'no' : 'yes')
      return !prev
    })
  }

  function navigate(target: Route, push = true) {
    stopCues()
    openModal('')
    const resolved = resolveRoute(target, saveRef.current)
    setRoute(resolved.route)
    setLockedNotice(resolved.locked)
    if (push) {
      const nextUrl = routeUrl(resolved.route, location.href)
      if (nextUrl.href !== location.href) history.pushState(null, '', nextUrl)
    }
  }

  useEffect(() => {
    document.documentElement.lang = en ? 'en' : 'zh-CN'
    document.title = en ? 'Bisect · Split it evenly' : 'Bisect · 一刀平分'
  }, [en])

  useEffect(() => {
    configure({ ...settings, voice: 0, vibration: false }, muted)
  }, [settings, muted])

  useEffect(() => {
    const controller = startPwa(setPwa)
    pwaRef.current = controller
    return () => {
      controller.dispose()
      pwaRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!pwa.updateReady || modal !== '' || !isSafeUpdateView(route.view)) return
    pwaRef.current?.applyUpdate({ auto: true })
  }, [pwa.updateReady, route.view, modal])

  useEffect(() => {
    const preventGesture = (e: Event) => e.preventDefault()
    const preventPinchTouch = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault()
    }
    const preventPinchWheel = (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault()
    }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    document.addEventListener('visibilitychange', visibilityChanged)
    document.addEventListener('gesturestart', preventGesture, { passive: false })
    document.addEventListener('gesturechange', preventGesture, { passive: false })
    document.addEventListener('gestureend', preventGesture, { passive: false })
    document.addEventListener('touchmove', preventPinchTouch, { passive: false })
    window.addEventListener('wheel', preventPinchWheel, { passive: false })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      document.removeEventListener('visibilitychange', visibilityChanged)
      document.removeEventListener('gesturestart', preventGesture)
      document.removeEventListener('gesturechange', preventGesture)
      document.removeEventListener('gestureend', preventGesture)
      document.removeEventListener('touchmove', preventPinchTouch)
      window.removeEventListener('wheel', preventPinchWheel)
      disposeFeedback()
    }
  }, [])

  useEffect(() => {
    function onPop() {
      const latestSave = loadSave(getStorage(), { allowShortTime: import.meta.env.DEV })
      saveRef.current = latestSave
      setSave(latestSave)
      const resolved = resolveRoute(parseRoute(location.search, import.meta.env.DEV), latestSave)
      stopCues()
      openModal('')
      setRoute(resolved.route)
      setLockedNotice(resolved.locked)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    if (modal !== 'settings') setConfirmReset(false)
  }, [modal])

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') openModal('')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  function saveAndPersist(nextSave: SaveData) {
    saveRef.current = nextSave
    setSave(nextSave)
    if (!persistSave(getStorage(), nextSave)) {
      setStorageWarning(true)
    }
  }

  function handleResult(scenario: Scenario, r: Result) {
    const store = getStorage()
    const currentSave = saveRef.current
    if (!scenario.practice && scenario.levelId) {
      const level = levelById(scenario.levelId)
      if (level) {
        const outcome = recordLevelResult(currentSave, level, r)
        saveAndPersist(outcome.save)
        writeLegacyBest(store, scenario, r.points)
        return { unlockedNext: outcome.unlockedNext, isNewBest: outcome.isNewBest }
      }
    }
    const outcome = recordPracticeResult(currentSave, scenario.kind, scenario.seed, r)
    saveAndPersist(outcome.save)
    writeLegacyBest(store, scenario, r.points)
    return { unlockedNext: null, isNewBest: outcome.isNewBest }
  }

  function handleUpdateMatch(nextMatch: MatchState | null) {
    const nextSave = updateActiveMatch(saveRef.current, nextMatch)
    saveAndPersist(nextSave)
  }

  function handleStartMatch(config: MatchConfig, scheduleSeed?: number) {
    const created = createMatch(config, {
      scheduleSeed,
      allowShortTime: import.meta.env.DEV,
    })
    handleUpdateMatch(created)
    navigate({ view: 'match' })
  }

  function handleExportSave() {
    const envelope = exportSaveEnvelope(saveRef.current, {
      lang,
      quality,
      muted,
      feedback: settings,
    })
    const json = JSON.stringify(envelope, null, 2)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    a.href = url
    a.download = `bisect-save-${stamp}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setSaveFeedback({
      kind: 'ok',
      text: en ? 'Save exported as JSON.' : '存档已导出为 JSON 文件。',
    })
  }

  function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    void file.text().then((raw) => {
      const result = validateSaveImport(raw, { allowShortTime: import.meta.env.DEV })
      if (!result.ok) {
        setSaveFeedback({ kind: 'err', text: result.error[lang] })
        return
      }
      const committed = commitImportedSave(getStorage(), result.save, result.preferences)
      if (!committed) setStorageWarning(true)
      saveRef.current = result.save
      setSave(result.save)
      if (result.preferences) {
        setLang(result.preferences.lang)
        changeQuality(result.preferences.quality)
        mute(result.preferences.muted)
        setSettings(result.preferences.feedback)
      }
      setSaveFeedback({
        kind: 'ok',
        text: en ? 'Save imported successfully!' : '存档已成功校验并导入！',
      })
      if (route.view === 'match' && !result.save.activeMatch) {
        navigate({ view: 'match-setup' })
      }
    })
  }

  function handleResetProgress() {
    const { save: fresh, persisted } = resetProgress(getStorage())
    if (!persisted) setStorageWarning(true)
    try {
      const cutKeys: string[] = []
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i)
        if (k && k.startsWith('bisect:') && k.endsWith('Cut')) cutKeys.push(k)
      }
      for (const k of cutKeys) sessionStorage.removeItem(k)
    } catch {
      /* Session storage may be unavailable. */
    }
    saveRef.current = fresh
    setSave(fresh)
    setConfirmReset(false)
    setSaveFeedback({
      kind: 'ok',
      text: en
        ? 'All progress, best scores, and match history cleared.'
        : '已清空所有游戏进度、最高分与对战历史。',
    })
    const mustExitCurrent =
      route.view === 'match' ||
      (route.view === 'play' &&
        !route.scenario.practice &&
        !route.scenario.directPreview &&
        route.scenario.levelId !== null &&
        !isUnlocked(fresh, route.scenario.levelId))
    if (mustExitCurrent) {
      stopCues()
      const menuRoute: Route = { view: 'menu' }
      setRoute(menuRoute)
      setLockedNotice(null)
      const nextUrl = routeUrl(menuRoute, location.href)
      if (nextUrl.href !== location.href) history.replaceState(null, '', nextUrl)
    }
  }

  function startPractice(kind: Kind) {
    const next = randomSeed([items[kind].levelSeed])
    navigate({ view: 'play', scenario: practiceScenario(kind, next) })
  }

  const helpScenario: Scenario =
    route.view === 'play'
      ? route.scenario
      : levelScenario(firstLevelOfKind('watermelon')!)
  const { modes, help } = labels(lang, touch, helpScenario)

  const circle = (name: string, glyph: ReactNode, fn: () => void) => (
    <button className="circle" title={name} aria-label={name} onClick={fn}>
      {glyph}
    </button>
  )

  const playKey =
    route.view === 'play'
      ? [
          route.scenario.levelId ?? 'practice',
          route.scenario.kind,
          route.scenario.seed,
          route.scenario.toolLimit,
          route.scenario.timeLimit,
        ].join(':')
      : ''

  return (
    <main
      className={quality === 'low' ? 'light' : ''}
      onClick={(e) => {
        const el = e.target as Element
        if (!el.closest('.scale, .review') && el.closest('button')) click()
      }}
    >
      {route.view === 'menu' && (
        <Menu
          brand={brand}
          originLogo={logoVariant === 'origin'}
          lang={lang}
          save={save}
          muted={muted}
          storageWarning={storageWarning}
          onMute={toggleMute}
          onHelp={() => openModal('help')}
          onSettings={() => {
            setSaveFeedback(null)
            openModal('settings')
          }}
          onPlayLevel={(level) => navigate({ view: 'play', scenario: levelScenario(level) })}
          onOpenLevels={() => navigate({ view: 'levels' })}
          onOpenMatch={() => navigate({ view: 'match-setup' })}
          onResumeMatch={() => navigate({ view: 'match' })}
          onOpenPractice={() => navigate({ view: 'practice' })}
        />
      )}

      {route.view === 'practice' && (
        <PracticeSelect
          lang={lang}
          save={save}
          onBack={() => navigate({ view: 'menu' })}
          onPractice={startPractice}
          onSettings={() => {
            setSaveFeedback(null)
            openModal('settings')
          }}
        />
      )}

      {route.view === 'levels' && (
        <Levels
          lang={lang}
          save={save}
          initialChapter={route.chapter}
          lockedNotice={lockedNotice}
          onBack={() => navigate({ view: 'menu' })}
          onSelect={(level) => navigate({ view: 'play', scenario: levelScenario(level) })}
          onPractice={startPractice}
          onSettings={() => {
            setSaveFeedback(null)
            openModal('settings')
          }}
        />
      )}

      {route.view === 'match-setup' && (
        <Suspense fallback={<div className="loading">{en ? 'Loading…' : '加载中…'}</div>}>
          <MatchSetup
            lang={lang}
            initialPreset={route.preset}
            activeMatch={save.activeMatch}
            history={save.matchHistory}
            storageWarning={storageWarning}
            devTimeOverride={route.devTimeOverride ?? null}
            onBack={() => navigate({ view: 'menu' })}
            onSettings={() => {
              setSaveFeedback(null)
              openModal('settings')
            }}
            onResumeMatch={() => navigate({ view: 'match' })}
            onDiscardMatch={() => handleUpdateMatch(null)}
            onStartMatch={handleStartMatch}
          />
        </Suspense>
      )}

      {route.view === 'match' && save.activeMatch && (
        <Suspense fallback={<div className="loading">{en ? 'Loading…' : '加载中…'}</div>}>
          <MatchPlay
            match={save.activeMatch}
            brand={brand}
            originLogo={logoVariant === 'origin'}
            lang={lang}
            touch={touch}
            muted={muted}
            quality={quality}
            modal={modal}
            storageWarning={storageWarning}
            openModal={(m) => {
              if (m === 'settings') setSaveFeedback(null)
              openModal(m)
            }}
            onToggleMute={toggleMute}
            onStats={noop}
            onUpdateMatch={handleUpdateMatch}
            onRematch={(cfg) => handleStartMatch(cfg)}
            onNewMatch={() => {
              handleUpdateMatch(null)
              navigate({ view: 'match-setup' })
            }}
            onExitToMenu={() => navigate({ view: 'menu' })}
            onDiscardMatch={() => {
              handleUpdateMatch(null)
              navigate({ view: 'match-setup' })
            }}
            registerQuality={(fn) => {
              qualityCallback.current = fn
            }}
          />
        </Suspense>
      )}

      {route.view === 'play' && (
        <Play
          key={playKey}
          scenario={route.scenario}
          lang={lang}
          save={save}
          muted={muted}
          quality={quality}
          modal={modal}
          openModal={openModal}
          onToggleMute={toggleMute}
          onStats={noop}
          onResult={handleResult}
          onNavigate={(nextRoute) => navigate(nextRoute)}
          registerQuality={(fn) => {
            qualityCallback.current = fn
          }}
        />
      )}

      {pwa.updateReady && isSafeUpdateView(route.view) && (
        <div className="pwa-banner" role="status" aria-live="polite">
          <span>{en ? 'New version ready' : '新版本已就绪，可安全更新'}</span>
          <button className="active" onClick={() => pwaRef.current?.applyUpdate()}>
            {en ? 'Update now' : '立即更新'}
          </button>
        </div>
      )}

      {(modal === 'help' || modal === 'settings') && (
        <div className="overlay">
          <section className="dialog" role="dialog">
            <div className="close">
              {circle(en ? 'Close' : '关闭', <Icon name="close" />, () => openModal(''))}
            </div>
            {modal === 'help' ? (
              <>
                <h2>{en ? 'How to play' : '一刀平分'}</h2>
                <p>{help[0]}</p>
                {(Object.keys(modes) as Mode[]).map((m, i) => (
                  <p key={m}>
                    <b>{modes[m]}　</b>
                    {help[i + 1]}
                    {m === 'observe' &&
                      (en
                        ? ' Try the fulcrum or tilt the board. Retract the tool and let the fruit settle before slicing.'
                        : ' 可用支点找平衡，或倾斜菜板观察滚动。撤回工具，等食材放稳后再切。')}
                  </p>
                ))}
                <button className="active" onClick={() => openModal('')}>
                  {en ? 'Got it' : '知道了'}
                </button>
              </>
            ) : (
              <div className="settings">
                <h2>{en ? 'Settings' : '游戏设置'}</h2>
                <div className="preferences">
                  <div className="choices">
                    {(['zh', 'en'] as const).map((code) => (
                      <button
                        key={code}
                        aria-pressed={lang === code}
                        className={lang === code ? 'active' : ''}
                        onClick={() => changeLanguage(code)}
                      >
                        {code === 'zh' ? '中文' : 'English'}
                      </button>
                    ))}
                  </div>
                  <div className="choices">
                    {(['auto', 'low', 'high'] as const).map((q, i) => (
                      <button
                        key={q}
                        className={q === quality ? 'active' : ''}
                        onClick={() => changeQuality(q)}
                      >
                        {(en ? ['Auto', 'Low', 'High'] : ['自动', '流畅', '精细'])[i]}
                      </button>
                    ))}
                  </div>
                  <p>
                    {en ? 'Auto lowers resolution if frames drop.' : '自动模式会在掉帧时降低分辨率。'}
                  </p>
                </div>
                <div className="mixer">
                  {(['music', 'effects'] as const).map((key, i) => (
                    <label key={key}>
                      {(en ? ['Music', 'Effects'] : ['音乐', '效果音'])[i]}
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="1"
                        value={settings[key]}
                        onChange={(e) => adjust({ ...settings, [key]: e.target.valueAsNumber })}
                      />
                      <span>{settings[key]}%</span>
                    </label>
                  ))}
                  {muted && <p>{en ? 'Sound is muted' : '当前已静音'}</p>}
                </div>
                <div className="save-tools">
                  <h3>{en ? 'Save data' : '本地存档与备份'}</h3>
                  {storageWarning && (
                    <p className="save-msg err" role="status">
                      {en
                        ? 'Storage unavailable — progress is temporary for this session.'
                        : '本地存储不可用，本局进度仅临时保存在当前页面。'}
                    </p>
                  )}
                  <div className="choices">
                    <button onClick={handleExportSave}>
                      <Icon name="download" />
                      {en ? 'Export JSON' : '导出存档'}
                    </button>
                    <button onClick={() => importInputRef.current?.click()}>
                      <Icon name="upload" />
                      {en ? 'Import JSON' : '导入存档'}
                    </button>
                    <button
                      className="danger-btn"
                      onClick={() => {
                        setSaveFeedback(null)
                        setConfirmReset(true)
                      }}
                    >
                      <Icon name="retry" />
                      {en ? 'Reset progress' : '重置进度'}
                    </button>
                    <input
                      ref={importInputRef}
                      type="file"
                      accept=".json,application/json"
                      hidden
                      data-testid="save-import-input"
                      onChange={handleImportFile}
                    />
                  </div>
                  {confirmReset && (
                    <div className="reset-confirm" role="alertdialog" aria-label={en ? 'Confirm reset' : '确认重置进度'}>
                      <p>
                        {en
                          ? 'Clear all levels, stars, best scores, active match, and match history? Preferences stay untouched.'
                          : '确定清空全部关卡解锁、星级、最高分、进行中的比赛和对战历史吗？语言和音效设置将保留。'}
                      </p>
                      <div className="choices">
                        <button onClick={() => setConfirmReset(false)}>
                          {en ? 'Cancel' : '取消'}
                        </button>
                        <button className="danger-btn active" onClick={handleResetProgress}>
                          {en ? 'Confirm reset' : '确认清空'}
                        </button>
                      </div>
                    </div>
                  )}
                  {saveFeedback && (
                    <p className={'save-msg ' + saveFeedback.kind} role="status">
                      {saveFeedback.text}
                    </p>
                  )}
                  <div className="pwa-status" data-offline-ready={pwa.offlineReady ? 'true' : 'false'}>
                    <span>
                      {!pwa.online
                        ? en
                          ? 'Offline mode'
                          : '当前离线运行'
                        : pwa.offlineReady
                          ? en
                            ? 'Ready for offline play'
                            : '已缓存，可离线游玩'
                          : import.meta.env.PROD && pwa.supported
                            ? en
                              ? 'Preparing offline cache…'
                              : '正在准备离线缓存…'
                            : en
                              ? 'Offline cache active in production build'
                              : '生产构建启用离线缓存'}
                    </span>
                    {pwa.canInstall && (
                      <button onClick={() => void pwaRef.current?.promptInstall()}>
                        {en ? 'Install app' : '安装应用'}
                      </button>
                    )}
                    {pwa.updateReady && isSafeUpdateView(route.view) && (
                      <button className="active" onClick={() => pwaRef.current?.applyUpdate()}>
                        {en ? 'Update' : '更新版本'}
                      </button>
                    )}
                  </div>
                </div>
                <div
                  className="settings-version"
                  aria-label={en ? `Version ${APP_VERSION}` : `当前版本 ${APP_VERSION}`}
                >
                  <span>{en ? 'Version' : '版本'}</span>
                  <span className="version-pill">{APP_VERSION}</span>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
