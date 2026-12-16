import { Icon } from './icons'
import type { Language } from './language'
import { FruitBadge } from './Menu'
import { items, kinds, type Kind } from './scenario'
import type { SaveData } from './storage'

const traits: Record<Kind, { zh: string; en: string }> = {
  watermelon: {
    zh: '椭球瓜身配偏心高密瓜心，先观察滚动再下刀',
    en: 'Ellipsoidal body with an off-center dense core',
  },
  apple: {
    zh: '带微倾果轴与致密果核，适合练习多视角判重心',
    en: 'Slight stem tilt and denser core for angle practice',
  },
  carrot: {
    zh: '圆锥长身重心偏向粗端，落刀点远比中点靠上',
    en: 'Tapered cone with weight shifted toward the thick end',
  },
  avocado: {
    zh: '内藏不可切穿的偏心大果核，需避核或斜切平衡',
    en: 'Large off-center pit you cannot slice straight through',
  },
  banana: {
    zh: '弯曲弧形易切出多块碎屑，考究切角避免碎块扣分',
    en: 'Curved arc that splits into scraps if angled poorly',
  },
}

type Props = {
  lang: Language
  save: SaveData
  onBack: () => void
  onPractice: (kind: Kind) => void
  onSettings: () => void
}

function bestPracticeForKind(save: SaveData, kind: Kind) {
  let best = 0
  const prefix = kind + ':'
  for (const [key, pts] of Object.entries(save.practice)) {
    if (key.startsWith(prefix) && pts > best) best = pts
  }
  return best
}

export function PracticeSelect({ lang, save, onBack, onPractice, onSettings }: Props) {
  const en = lang === 'en'
  return (
    <section className="levels-view practice-view" aria-label={en ? 'Quick practice' : '自由练习'}>
      <header className="levels-header">
        <button className="back-btn" onClick={onBack}>
          <Icon name="back" />
          {en ? 'Menu' : '主菜单'}
        </button>
        <h1>{en ? 'Quick Practice' : '自由练习'}</h1>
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

      <p className="chapter-summary">
        <strong>
          {en
            ? 'Pick any item to practice freely — fresh random specimen every run'
            : '任选食材自由练习，不限时间与观察工具，每次随机生成全新样本'}
        </strong>
        <span>{en ? 'Tools ∞ · No timer' : '工具 ∞ · 不限时'}</span>
      </p>

      <div className="practice-grid">
        {kinds.map((kind) => {
          const best = bestPracticeForKind(save, kind)
          return (
            <button
              key={kind}
              className="level-card practice-card"
              data-practice-kind={kind}
              onClick={() => onPractice(kind)}
            >
              <div className="card-top">
                <span className="card-id">×{items[kind].difficulty.toFixed(1)}</span>
                <span className="card-fruit">
                  <FruitBadge kind={kind} />
                </span>
              </div>
              <div className="card-body">
                <strong>{items[kind].name[lang]}</strong>
                <p>{traits[kind][lang]}</p>
              </div>
              <div className="card-record">
                {best > 0 ? (
                  <b>
                    {en ? 'Best ' : '练习最佳 '}
                    {best.toFixed(2)} {en ? 'pts' : '分'}
                  </b>
                ) : (
                  <span className="play-hint">{en ? 'Tap to practice' : '点击开始练习'}</span>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
