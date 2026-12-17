import { useState } from 'react'
import { Icon } from './icons'
import type { Language } from './language'
import { FruitBadge } from './Menu'
import { itemCategories, items, kinds, type ItemCategory, type Kind } from './scenario'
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
    zh: '内藏高密度偏心大果核，明显改变倾倒姿态',
    en: 'Large dense off-center pit that shifts its resting tip',
  },
  banana: {
    zh: '弯曲弧形易切出多块碎屑，考究切角避免碎块扣分',
    en: 'Curved arc that splits into scraps if angled poorly',
  },
  'soccer-ball': {
    zh: '中空皮革球壳配偏心气嘴补丁，滚动与支点可探偏重',
    en: 'Hollow leather shell with a heavier off-center valve patch',
  },
  'drink-bottle': {
    zh: '上空下满的磨砂饮料瓶，用观察工具判断隐藏液位',
    en: 'Frosted bottle with hidden bottom liquid and hollow air top',
  },
  'coffee-mug': {
    zh: '中空厚瓷杯身配环形把手，防重心侧偏与碎柄扣分',
    en: 'Hollow ceramic mug with a heavy handle loop and scrap risk',
  },
  'plush-bear': {
    zh: '轻质蓬松棉配底部偏心豆袋，警惕四肢与耳朵碎块',
    en: 'Light cotton stuffing above a heavy weighted beanbag seat',
  },
  sunflower: {
    zh: '密实花盘与轻质长茎头重脚轻，切过花瓣易生碎块',
    en: 'Dense seed disk on a light stem with delicate rim petals',
  },
  donut: {
    zh: '环状面团配偏心爆浆果酱夹心，斜切擦边易分三块',
    en: 'Torus ring hiding an eccentric jam pocket inside',
  },
  'cake-slice': {
    zh: '三角楔形等重线远偏宽边，叠加饼干底与顶部草莓',
    en: 'Triangular wedge trap with biscuit crust and back berry',
  },
  burger: {
    zh: '蓬松面包夹偏心厚牛肉饼，横切与竖切截然不同',
    en: 'Airy buns sandwiching a dense off-center beef patty',
  },
  croissant: {
    zh: '弯月酥皮藏蓬松气孔与偏心内馅，尖角易切出碎屑',
    en: 'Curved flaky pastry with hollow pockets and eccentric filling',
  },
  'daruma-tumbler': {
    zh: '空心外壳藏底部极重铁芯，摇摆回正的高难平衡考题',
    en: 'Hollow roly-poly shell hiding ultra-dense bottom iron ballast',
  },
  'mystery-gift': {
    zh: '外观完全对称的盲盒礼盒，纯靠观察工具定位内部重物',
    en: 'Symmetric gift box hiding an eccentric treasure inside',
  },
  'toothpaste-tube': {
    zh: '扁尾圆盖软管配随机挤压空段，通过支点锁定膏体区',
    en: 'Squeezed tube with seed-varied hollow and dense paste zones',
  },
  'rubber-duck': {
    zh: '中空卡通小黄鸭配底舱压舱重条，晃动特征极其鲜明',
    en: 'Hollow rubber duck anchored by an anti-capsize keel weight',
  },
  'bowling-pin': {
    zh: '细颈厚腹枫木芯配加重底座，重心远低于瓶身中点',
    en: 'Slender-necked maple pin with a heavy weighted base plug',
  },
  'alarm-clock': {
    zh: '前空后藏偏心铜机芯，顶部双铃与双脚构成碎块雷区',
    en: 'Hollow dial hiding brass gears with twin bell scrap traps',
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
  const [category, setCategory] = useState<ItemCategory>('all')
  const visibleKinds =
    category === 'all'
      ? kinds
      : (itemCategories.find((c) => c.id === category)?.kinds ?? kinds)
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
            ? `Pick any of ${kinds.length} items to practice freely — fresh random specimen every run`
            : `任选 ${kinds.length} 种物品自由练习，不限时间与观察工具，每次随机生成全新样本`}
        </strong>
        <span>{en ? 'Tools ∞ · No timer' : '工具 ∞ · 不限时'}</span>
      </p>

      <div className="practice-cats" role="tablist" aria-label={en ? 'Item categories' : '物品分类'}>
        {itemCategories.map((cat) => (
          <button
            key={cat.id}
            role="tab"
            aria-selected={category === cat.id}
            className={'fruit-chip' + (category === cat.id ? ' active' : '')}
            onClick={() => setCategory(cat.id)}
          >
            {cat.label[lang]}
          </button>
        ))}
      </div>

      <div className="practice-grid">
        {visibleKinds.map((kind) => {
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
