import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../icons'
import { formatGrams } from '../mass'
import { layers, palette, type ReviewData } from './data'
import type { Reference, Search } from './reference'
import { createReview, type Visibility } from './scene'
import './review.css'

export type ReviewTeamTab = {
  teamId: string
  name: string
  badge: string
  color: string
  playerName: string
  points: number
}

type Props = {
  data: ReviewData
  en: boolean
  close: () => void
  onReset?: () => void
  teams?: ReviewTeamTab[]
  activeTeamId?: string
  onSelectTeam?: (teamId: string) => void
}

export default function Review({
  data,
  en,
  close,
  onReset,
  teams,
  activeTeamId,
  onSelectTeam,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<ReturnType<typeof createReview> | null>(null)
  const [visible, setVisible] = useState<Visibility>({ structure: true, heat: false, analysis: true })
  const [guide, setGuide] = useState<Reference | null>()
  const [webglError, setWebglError] = useState(false)
  useLayoutEffect(() => {
    setWebglError(false)
    try {
      const scene = createReview(canvas.current!, data, (lost) => setWebglError(lost))
      view.current = scene
      return () => {
        scene.dispose()
        view.current = null
      }
    } catch {
      setWebglError(true)
      view.current = null
      return undefined
    }
  }, [data])
  useLayoutEffect(() => view.current?.show(visible, guide), [visible, guide])
  useEffect(() => {
    setGuide(undefined)
    const worker = new Worker(new URL('./reference.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Reference | null>) => {
      worker.terminate()
      setGuide(data)
    }
    worker.onerror = () => {
      worker.terminate()
      setGuide(null)
    }
    worker.postMessage({
      source: data.spec ?? { id: 'watermelon', seed: data.fruit!.snapshot.seed },
      normal: data.plane.normal.toArray(),
      constant: data.plane.constant,
    } satisfies Search)
    return () => worker.terminate()
  }, [data])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [close])

  const labels = en
    ? { structure: 'Structure', heat: 'Density', analysis: 'Analysis' }
    : { structure: '内部结构', heat: '密度热力图', analysis: '切割分析' }
  const tissues = layers(data, en)
  const { structure, heat, analysis } = visible
  const offset = guide && (Math.abs(guide.constant - data.plane.constant) * 100).toFixed(2)
  const title = en ? 'Slice review' : '切割复盘'
  return (
    <section className="dialog review" role="dialog" aria-label={title}>
      <header>
        <h2>{title}</h2>
        <div className="choices">
          {(Object.keys(labels) as (keyof Visibility)[]).map((key) => (
            <button key={key} aria-pressed={visible[key]}
              onClick={() => setVisible((prev) => ({ ...prev, [key]: !prev[key] }))}>
              {labels[key]}
            </button>
          ))}
        </div>
      </header>
      {teams && teams.length > 0 && onSelectTeam && (
        <div className="review-teams" role="group" aria-label={en ? 'Select team cut' : '切换队伍刀法'}>
          {teams.map((t) => (
            <button
              key={t.teamId}
              className="review-team-btn"
              aria-pressed={t.teamId === activeTeamId}
              onClick={() => onSelectTeam(t.teamId)}
            >
              <span className="team-dot" style={{ background: t.color }}>
                {t.badge}
              </span>
              <strong>{t.name}</strong>
              <small>
                {t.playerName} · {t.points.toFixed(2)}
              </small>
            </button>
          ))}
        </div>
      )}
      <div className="review-stage">
        <canvas ref={canvas} aria-label={en ? '3D view' : '三维视图'} />
        {webglError && (
          <div className="loading" role="alert">
            {en
              ? '3D review graphics paused. Try closing and reopening review.'
              : '三维复盘画面已暂停，请关闭后重新打开复盘。'}
          </div>
        )}
        <button className="circle" aria-label={en ? 'Reset view' : '重置视角'}
          onClick={() => view.current?.reset()}>
          <Icon name="reset" />
        </button>
        <span>{en ? 'Drag to rotate · Pinch or scroll to zoom' : '拖动旋转 · 双指或滚轮缩放'}</span>
      </div>
      <aside>
        {(structure || heat) && (
          <div className="tissues">
            {heat && (
              <div className="heat-key">
                {en ? 'Low' : '低'}
                <div>{palette.map((color) => <i key={color} style={{ background: color }} />)}</div>
                {en ? 'High' : '高'} · g/dm³
              </div>
            )}
            {tissues.map(({ name, density, heat: shade, color }) => (
              <div key={name}>
                <i style={{ background: heat ? shade : color }} />{name}
                {heat && <b>{density.toFixed(1)}</b>}
              </div>
            ))}
          </div>
        )}
        {analysis && (
          <>
            <div className="review-weights">
              {data.weights.map((cg, i) => (
                <div key={i}>
                  {i === 0 ? en ? 'Left tray' : '左盘' : i === 1 ? en ? 'Right tray' : '右盘'
                    : (en ? 'Scrap ' : '碎块 ') + (i - 1)}
                  <b>{formatGrams(cg)} g</b>
                </div>
              ))}
            </div>
            <div className="review-key">
              <div><i className="gravity" />{en ? 'Center of mass' : '重心'}</div>
              <div><i className="actual" />{en ? 'Your cut' : '实际刀面'}</div>
              <div className="reference" aria-live="polite" aria-busy={guide === undefined}>
                {guide ? (
                  <>
                    <i className="guide" />
                    {guide.gap ? en ? 'Nearest balance' : '近似等重面' : en ? 'Equal cut' : '等重面'}
                    <b>{offset} mm</b>
                  </>
                ) : guide === undefined ? en ? 'Finding balance…' : '正在计算参考面…'
                  : en ? 'No verified equal cut' : '未找到可验证的等重面'}
              </div>
              {guide && !!(guide.gap || guide.lost) && (
                <small>
                  {guide.gap ? (en ? 'Tray gap ' : '参考面盘差 ') + formatGrams(guide.gap)
                    : (en ? 'Scraps ' : '参考面碎块 ') + formatGrams(guide.lost)} g
                </small>
              )}
            </div>
          </>
        )}
      </aside>
      <footer className="choices">
        <button className={onReset ? '' : 'active'} onClick={close}>
          {en ? 'Back to results' : '返回成绩'}
        </button>
        {onReset && (
          <button className="active" onClick={onReset}>
            <Icon name="retry" />
            {en ? 'Slice again' : '再切一次'}
          </button>
        )}
      </footer>
    </section>
  )
}
