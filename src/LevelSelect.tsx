import { useState } from 'react'
import { Icon } from './icons'
import type { Language } from './language'
import {
  campaign,
  chapters,
  levelsInChapter,
  maxCampaignStars,
  type LevelConfig,
} from './levels'
import { formatGrams } from './mass'
import { FruitBadge } from './Menu'
import { chapterOneStarPct, thresholds, type Chapter } from './model'
import { items, kinds, type Kind } from './scenario'
import {
  chapterStars,
  highestUnlocked,
  isUnlocked,
  totalStars,
  type SaveData,
} from './storage'

type Props = {
  lang: Language
  save: SaveData
  initialChapter?: Chapter
  lockedNotice?: string | null
  onBack: () => void
  onSelect: (level: LevelConfig) => void
  onPractice: (kind: Kind) => void
  onSettings: () => void
}

export function Levels({
  lang,
  save,
  initialChapter,
  lockedNotice,
  onBack,
  onSelect,
  onPractice,
  onSettings,
}: Props) {
  const en = lang === 'en'
  const [chapter, setChapter] = useState<Chapter>(
    () => initialChapter ?? highestUnlocked(save).chapter,
  )
  const stars = totalStars(save)
  const activeChapter = chapters[chapter - 1]
  const list = levelsInChapter(chapter)
  const oneStarPct = chapterOneStarPct(chapter)

  return (
    <section className="levels-view" aria-label={en ? 'Level select' : '关卡选择'}>
      <header className="levels-header">
        <button className="back-btn" onClick={onBack}>
          <Icon name="back" />
          {en ? 'Menu' : '主菜单'}
        </button>
        <h1>{en ? 'Classic Levels' : '经典关卡'}</h1>
        <div className="levels-meta">
          <span className="star-counter" aria-label={en ? `${stars} of ${maxCampaignStars} stars` : `已获得 ${stars} / ${maxCampaignStars} 星`}>
            <Icon name="star" />
            {stars} / {maxCampaignStars}
          </span>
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

      {lockedNotice && (
        <div className="locked-banner" role="status">
          <Icon name="lock" />
          {en
            ? `Earn 1 star on the previous level to unlock ${lockedNotice}.`
            : `请先在上一关获得一星以解锁第 ${lockedNotice} 关。`}
        </div>
      )}

      <div className="chapter-tabs" role="tablist" aria-label={en ? 'Chapters' : '章节'}>
        {chapters.map((ch) => {
          const chStars = chapterStars(save, ch.id)
          const chMaxStars = levelsInChapter(ch.id).length * 3
          const selected = ch.id === chapter
          return (
            <button
              key={ch.id}
              role="tab"
              aria-selected={selected}
              className={'chapter-tab' + (selected ? ' active' : '')}
              onClick={() => setChapter(ch.id)}
            >
              <span>{ch.name[lang]}</span>
              <small>★ {chStars} / {chMaxStars}</small>
            </button>
          )
        })}
      </div>

      <p className="chapter-summary">
        <strong>{activeChapter.subtitle[lang]}</strong>
        <span>
          {en
            ? `1★ ${oneStarPct}% · 2★ 80% · 3★ 90%`
            : `一星 ${oneStarPct}% · 二星 80% · 三星 90%`}
        </span>
      </p>

      <div className="level-grid" role="tabpanel">
        {list.map((level) => {
          const unlocked = isUnlocked(save, level.id)
          const rec = save.levels[level.id]
          const earned = rec?.bestStars ?? 0
          const [goal] = thresholds(level.chapter)
          const prevId = level.index > 0 ? campaign[level.index - 1].id : null
          return (
            <button
              key={level.id}
              className={'level-card' + (unlocked ? '' : ' locked') + (earned > 0 ? ' cleared' : '')}
              disabled={!unlocked}
              data-level={level.id}
              onClick={() => onSelect(level)}
            >
              <div className="card-top">
                <span className="card-id">{level.id}</span>
                <span className="card-fruit">
                  <FruitBadge kind={level.kind} />
                </span>
                {unlocked ? (
                  <span className="card-stars" aria-label={en ? earned + ' stars' : earned + ' 星'}>
                    {[1, 2, 3].map((n) => (
                      <Icon key={n} name="star" dim={n > earned} />
                    ))}
                  </span>
                ) : (
                  <span className="card-lock" aria-label={en ? 'Locked' : '未解锁'}>
                    <Icon name="lock" />
                  </span>
                )}
              </div>

              <div className="card-body">
                <strong>
                  {level.title[lang]} · {items[level.kind].name[lang]}
                </strong>
                <p>{level.focus[lang]}</p>
              </div>

              <div className="card-rules">
                <span>{en ? 'Goal ' + goal : '目标 ' + goal}</span>
                <span>
                  {Number.isFinite(level.toolLimit)
                    ? level.toolLimit === 0
                      ? en
                        ? 'No tools'
                        : '无工具'
                      : en
                        ? 'Tools ' + level.toolLimit
                        : '工具 ' + level.toolLimit
                    : en
                      ? 'Tools ∞'
                      : '工具 ∞'}
                </span>
                {level.timeLimit !== null && (
                  <span className="rule-timed">
                    <Icon name="clock" />
                    {level.timeLimit}s
                  </span>
                )}
              </div>

              <div className="card-record">
                {!unlocked ? (
                  <span className="locked-hint">
                    {en ? 'Clear ' + prevId : '通过 ' + prevId + ' 解锁'}
                  </span>
                ) : rec ? (
                  <>
                    <b>
                      {rec.bestPoints.toFixed(2)} {en ? 'pts' : '分'}
                    </b>
                    {rec.minDiffCg !== null && (
                      <small>
                        {en ? 'Min ' : '最小差 '}
                        {formatGrams(rec.minDiffCg)} g
                      </small>
                    )}
                    {rec.perfects > 0 && <em className="perfect-tag">PERFECT</em>}
                  </>
                ) : (
                  <span className="play-hint">{en ? 'Tap to play' : '点击挑战'}</span>
                )}
              </div>
            </button>
          )
        })}
      </div>

      <footer className="levels-practice" role="group" aria-label={en ? 'Quick practice' : '自由练习'}>
        <span>{en ? 'Random seed practice:' : '随机种子自由练习：'}</span>
        <div className="practice-fruits">
          {kinds.map((kind) => (
            <button key={kind} className="fruit-chip" onClick={() => onPractice(kind)}>
              <FruitBadge kind={kind} />
              {items[kind].name[lang]}
            </button>
          ))}
        </div>
      </footer>
    </section>
  )
}
