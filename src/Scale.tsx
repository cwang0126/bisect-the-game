import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './icons'
import { scaleCue, stopCues } from './feedback'
import type { LevelConfig } from './levels'
import { formatGrams as grams } from './mass'
import type { Result } from './model'
import { scaleDuration as duration, scaleProgress } from './weighing'
import type { ReviewData } from './review/data'
import './scale.css'

const Review = lazy(() => import('./review/Review'))

const pending = '—.——'

export type MatchScaleProps = {
  teamName: string
  teamBadge: string
  teamColor: string
  playerName: string
  turnLabel: string
  isLastTeam: boolean
  initialSkipped?: boolean
  onRevealed: () => void
  onNextTeam: () => void
  onSkipRound: () => void
}

type Props = {
  result: Result
  portraits: (trays: HTMLCanvasElement[]) => void
  review?: () => ReviewData
  onReset?: () => void
  en: boolean
  brand: string
  nextLevel?: LevelConfig | null
  onNextLevel?: () => void
  unlockedNext?: LevelConfig | null
  isNewBest?: boolean
  match?: MatchScaleProps
}

export function Scale({
  result,
  portraits,
  review,
  onReset,
  en,
  brand,
  nextLevel,
  onNextLevel,
  unlockedNext,
  isNewBest,
  match,
}: Props) {
  const [data, setData] = useState<ReviewData | null>(null)
  const [stage, setStage] = useState(0)
  const [skipped, skip] = useState(() => Boolean(match?.initialSkipped))
  const final = skipped || stage === duration.length
  const { stars } = result
  const perfect = result.grade === 'PERFECT'
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const revealedNotified = useRef(false)
  const onRevealedRef = useRef(match?.onRevealed)
  onRevealedRef.current = match?.onRevealed

  useLayoutEffect(() => {
    if (final && match && !revealedNotified.current) {
      revealedNotified.current = true
      onRevealedRef.current?.()
    }
  }, [final, match])

  const left = useRef<HTMLCanvasElement>(null)
  const right = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    portraits([left.current!, right.current!])
  }, [portraits])

  const reading = useRef<HTMLSpanElement>(null)
  const meter = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (skipped) return
    scaleCue(stage, result)
    if (stage === duration.length) return
    const ms = duration[stage]
    const digits = reading.current?.firstChild
    const bar = meter.current
    if (!digits || !bar) {
      const timer = setTimeout(() => setStage(stage + 1), ms)
      return () => clearTimeout(timer)
    }

    // Drive digits, progress and lock from the same clock. A normalized
    // exponential keeps slowing down while retaining a nonzero final speed.
    const mass = stage === 1 ? result.a : result.b
    const pan = stage === 1 ? 1 : 2
    const start = performance.now()
    let lastCg = 0
    let lastBar = -1
    const tick = (now: number) => {
      const t = (now - start) / ms
      if (t >= 1) {
        bar.style.transform = 'translate3d(0,0,0) scaleX(1)'
        setStage(stage + 1)
        return
      }
      if (t > 0) {
        const progress = scaleProgress(pan, t)
        const cg = Math.floor(mass * progress)
        if (cg !== lastCg) {
          digits.nodeValue = grams(cg)
          lastCg = cg
        }
        if (progress - lastBar >= 0.0005) {
          bar.style.transform = 'translate3d(0,0,0) scaleX(' + progress + ')'
          lastBar = progress
        }
      }
      frame = requestAnimationFrame(tick)
    }
    let frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [stage, result, skipped])
  useEffect(() => stopCues, [])

  useEffect(() => {
    if (!import.meta.env.DEV || final) return
    const start = performance.now()
    let last = start
    const frames: number[] = []
    function tick(time: number) {
      if (time > last) frames.push(time - last)
      last = time
      frame = requestAnimationFrame(tick)
    }
    let frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      frames.sort((a, b) => a - b)
      performance.clearMeasures('bisect:weighing')
      performance.measure('bisect:weighing', {
        start,
        detail: { frames: frames.length, frameP95: frames[Math.floor(frames.length * 0.95)] },
      })
    }
  }, [final])

  const messages = en
    ? ['Loading trays', 'Weighing left', 'Weighing right', 'Comparing']
    : ['切块上秤', '左盘称重', '右盘称重', '对比重量']
  const verdict = match
    ? perfect
      ? en
        ? 'Perfect bisect!'
        : '完美平分！'
      : en
        ? 'Weigh-in complete'
        : '本队称重完毕'
    : perfect
      ? en
        ? 'Perfect bisect!'
        : '完美平分！'
      : stars
        ? en
          ? 'Level clear!'
          : '挑战成功'
        : en
          ? 'Keep trying!'
          : '再接再厉'
  const toastParts: string[] = []
  if (isNewBest) toastParts.push(en ? 'New best!' : '新纪录！')
  if (unlockedNext)
    toastParts.push(en ? 'Unlocked Level ' + unlockedNext.id + '!' : '已解锁第 ' + unlockedNext.id + ' 关！')

  return (
    <>
      {final && !data && toastParts.length > 0 && (
        <div className="result-toast" role="status">
          <Icon name="star" />
          <span>{toastParts.join(' · ')}</span>
        </div>
      )}
      <section
        hidden={!!data}
        className={
          'dialog scale' +
          (match ? ' scale-match' : '') +
          (skipped ? ' skipped' : '') +
          (final && perfect ? ' perfect' : '')
        }
        role="dialog"
        aria-label={en ? 'Weigh-in' : '称重结果'}
        data-stage={final ? 'result' : stage}
      >
        {match && (
          <div className="scale-team-bar" style={{ borderColor: match.teamColor }}>
            <span className="scale-team-badge" style={{ background: match.teamColor }}>
              {match.teamBadge}
            </span>
            <strong>{match.teamName}</strong>
            <span className="scale-team-player">{match.playerName}</span>
            <em className="scale-team-order">{match.turnLabel}</em>
          </div>
        )}
        <h2 aria-live="polite">{final ? verdict : messages[stage]}</h2>
        <div className="machine">
          {[result.a, result.b].map((mass, i) => {
            const locked = final || stage > i + 1
            const rolling = !locked && stage === i + 1
            const name = en ? (i ? 'Right' : 'Left') : i ? '右盘' : '左盘'
            return (
              <div key={i} className={'pan' + (locked ? ' locked' : '')}>
                <div className="tray">
                  <canvas ref={i ? right : left} role="img" aria-label={name} />
                </div>
                <div className="display">
                  <span>
                    {name} <i>{locked ? '✓' : rolling ? '•••' : '–'}</i>
                  </span>
                  <output aria-live="off" aria-label={name}>
                    <span
                      className="digits"
                      ref={rolling && !reduced ? reading : undefined}
                      style={{ minWidth: grams(mass).length + 'ch' }}
                    >
                      {locked ? grams(mass) : rolling && !reduced ? grams(0) : pending}
                    </span>{' '}
                    <small>g</small>
                  </output>
                  {rolling && !reduced && <div className="meter" ref={meter} aria-hidden="true" />}
                </div>
              </div>
            )
          })}
          <div className="delta">
            <img src={brand} alt="Bisect" />
            <b>
              {en ? 'Gap' : '重量差'}{' '}
              <strong>{final || stage >= 3 ? grams(result.diff) : pending} g</strong>
            </b>
          </div>
        </div>
        <div className="scoreline">
          {final ? (
            <>
              {!match && (
                <div className="stars" aria-label={en ? stars + ' stars' : stars + ' 星'}>
                  {[1, 2, 3].map((n) => (
                    <Icon key={n} name="star" dim={n > stars} />
                  ))}
                </div>
              )}
              <h3>
                <span>{result.grade}</span> {result.points.toFixed(2)} <small>{en ? 'pts' : '分'}</small>
              </h3>
            </>
          ) : (
            <div className="steps" aria-hidden="true">
              {duration.map((_, i) => (
                <i key={i} className={stage >= i ? 'lit' : ''} />
              ))}
            </div>
          )}
        </div>
        {(result.count > 2 || match) && (
          <p className="loss">
            {result.count > 2 ? (
              <>
                {en
                  ? result.count + ' pieces · Two heaviest weighed'
                  : '共 ' + result.count + ' 块 · 最重两块上秤'}
                <br />
                {final &&
                  (en
                    ? 'Scraps ' + grams(result.lost) + ' g · −' + result.deduction.toFixed(2) + ' pts'
                    : '碎块 ' + grams(result.lost) + ' g　扣 ' + result.deduction.toFixed(2) + ' 分')}
              </>
            ) : (
              final &&
              (en ? '2 pieces · Scraps 0.00 g · No loss' : '共 2 块 · 碎块 0.00 g · 无损耗')
            )}
          </p>
        )}
        {match ? (
          final ? (
            <div className="choices scale-actions">
              {!match.isLastTeam && (
                <button
                  onClick={() => {
                    stopCues()
                    match.onSkipRound()
                  }}
                >
                  <Icon name="skip" />
                  {en ? 'Skip round' : '跳过整轮'}
                </button>
              )}
              <button
                className="active"
                onClick={() => {
                  stopCues()
                  match.onNextTeam()
                }}
              >
                {match.isLastTeam
                  ? en
                    ? 'Round standings'
                    : '查看本轮排名'
                  : en
                    ? 'Next team'
                    : '下一队'}
                <Icon name="next" />
              </button>
            </div>
          ) : (
            <div className="choices scale-actions">
              <button
                key="skip-team"
                onClick={() => {
                  stopCues()
                  skip(true)
                }}
              >
                <Icon name="skip" />
                {en ? 'Skip team' : '跳过本队'}
              </button>
              <button
                key="skip-round"
                onClick={() => {
                  stopCues()
                  match.onSkipRound()
                }}
              >
                <Icon name="skip" />
                {en ? 'Skip round' : '跳过整轮'}
              </button>
            </div>
          )
        ) : final ? (
          <div className="choices scale-actions">
            {review && (
              <button
                onClick={() => {
                  skip(true)
                  setData(review())
                }}
              >
                <Icon name="eye" />
                {en ? 'Review' : '复盘'}
              </button>
            )}
            {onReset && (
              <button className={nextLevel && onNextLevel ? '' : 'active'} onClick={onReset}>
                <Icon name="retry" />
                {en ? 'Slice again' : '再切一次'}
              </button>
            )}
            {nextLevel && onNextLevel && (
              <button className="active" onClick={onNextLevel}>
                {en ? 'Next ' + nextLevel.id : '下一关 ' + nextLevel.id}
                <Icon name="next" />
              </button>
            )}
          </div>
        ) : (
          <button
            key="skip"
            onClick={() => {
              stopCues()
              skip(true)
            }}
          >
            <Icon name="skip" />
            {en ? 'Skip weighing' : '跳过称重'}
          </button>
        )}
      </section>
      {data && (
        <Suspense fallback={<div className="loading">{en ? 'Loading…' : '加载中…'}</div>}>
          <Review data={data} en={en} close={() => setData(null)} onReset={onReset} />
        </Suspense>
      )}
    </>
  )
}
