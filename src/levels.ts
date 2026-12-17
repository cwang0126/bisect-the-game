import type { Chapter } from './model'
import type { Kind } from './scenario'

export type ChapterInfo = {
  id: Chapter
  name: { zh: string; en: string }
  subtitle: { zh: string; en: string }
}

export type LevelConfig = {
  id: string
  index: number
  chapter: Chapter
  kind: Kind
  seed: number
  timeLimit: number | null
  toolLimit: number
  title: { zh: string; en: string }
  focus: { zh: string; en: string }
}

export const chapters: readonly ChapterInfo[] = [
  {
    id: 1,
    name: { zh: '第一章 · 初试锋芒', en: 'Chapter 1 · Fresh Start' },
    subtitle: { zh: '学会下刀与读秤', en: 'Learn the slice and the scale' },
  },
  {
    id: 2,
    name: { zh: '第二章 · 寻找平衡', en: 'Chapter 2 · Find the Balance' },
    subtitle: { zh: '借助工具判断偏心', en: 'Read hidden weight shifts' },
  },
  {
    id: 3,
    name: { zh: '第三章 · 精准一刀', en: 'Chapter 3 · Master the Slice' },
    subtitle: { zh: '限时下刀与极少辅助', en: 'Beat the clock under pressure' },
  },
]

const rawLevels: readonly Omit<LevelConfig, 'index'>[] = [
  {
    id: '1-1',
    chapter: 1,
    kind: 'watermelon',
    seed: 42,
    timeLimit: null,
    toolLimit: Infinity,
    title: { zh: '初试锋芒', en: 'First Slice' },
    focus: { zh: '俯视、空格或单指快划', en: 'Top view & steady swipe' },
  },
  {
    id: '1-2',
    chapter: 1,
    kind: 'apple',
    seed: 42,
    timeLimit: null,
    toolLimit: Infinity,
    title: { zh: '寻找果核', en: 'Find the Core' },
    focus: { zh: '旋转镜头、观察果核轴线', en: 'Orbit to inspect the core axis' },
  },
  {
    id: '1-3',
    chapter: 1,
    kind: 'carrot',
    seed: 42,
    timeLimit: null,
    toolLimit: Infinity,
    title: { zh: '粗细称心', en: 'Judge the Taper' },
    focus: { zh: '粗细差与平衡支点', en: 'Thick shoulder & fulcrum balance' },
  },
  {
    id: '1-4',
    chapter: 1,
    kind: 'avocado',
    seed: 42,
    timeLimit: null,
    toolLimit: Infinity,
    title: { zh: '倾倒寻核', en: 'Tip to Find the Pit' },
    focus: { zh: '用倾倒判断果核偏移', en: 'Read the roll to locate the pit' },
  },
  {
    id: '1-5',
    chapter: 1,
    kind: 'banana',
    seed: 42,
    timeLimit: null,
    toolLimit: Infinity,
    title: { zh: '弯中取平', en: 'Mind the Curve' },
    focus: { zh: '弯曲外形、额外碎块', en: 'Curved shape & scrap risk' },
  },
  {
    id: '2-1',
    chapter: 2,
    kind: 'watermelon',
    seed: 8481,
    timeLimit: null,
    toolLimit: 3,
    title: { zh: '厚皮长瓜', en: 'Oblong Rind' },
    focus: { zh: '椭圆外形、瓜皮厚度变化', en: 'Ellipsoid form & rind thickness' },
  },
  {
    id: '2-2',
    chapter: 2,
    kind: 'apple',
    seed: 10234,
    timeLimit: null,
    toolLimit: 3,
    title: { zh: '偏心果核', en: 'Off-Center Core' },
    focus: { zh: '偏心果核', en: 'Hidden off-center dense core' },
  },
  {
    id: '2-3',
    chapter: 2,
    kind: 'carrot',
    seed: 250,
    timeLimit: null,
    toolLimit: 2,
    title: { zh: '弯根厚肩', en: 'Curved Shoulder' },
    focus: { zh: '弯曲和粗端增重', en: 'Bend & heavy crown shoulder' },
  },
  {
    id: '2-4',
    chapter: 2,
    kind: 'avocado',
    seed: 5769,
    timeLimit: null,
    toolLimit: 2,
    title: { zh: '深藏大核', en: 'Deep Heavy Pit' },
    focus: { zh: '大型偏心果核', en: 'Large deep off-center pit' },
  },
  {
    id: '2-5',
    chapter: 2,
    kind: 'banana',
    seed: 9086,
    timeLimit: null,
    toolLimit: 1,
    title: { zh: '巧摆一刀', en: 'Clean Line' },
    focus: { zh: '摆放后选择单一贯穿位置', en: 'Place well for one clean cut' },
  },
  {
    id: '3-1',
    chapter: 3,
    kind: 'watermelon',
    seed: 22215,
    timeLimit: 30,
    toolLimit: 1,
    title: { zh: '限时判轴', en: 'Beat the Clock' },
    focus: { zh: '限时判断长轴', en: 'Read the long axis in 30 s' },
  },
  {
    id: '3-2',
    chapter: 3,
    kind: 'apple',
    seed: 21756,
    timeLimit: 30,
    toolLimit: 1,
    title: { zh: '歪果识重', en: 'Lopsided Fruit' },
    focus: { zh: '不对称外形', en: 'Asymmetric shape & shifted core' },
  },
  {
    id: '3-3',
    chapter: 3,
    kind: 'carrot',
    seed: 35993,
    timeLimit: 25,
    toolLimit: 0,
    title: { zh: '徒手估锥', en: 'Pure Instinct' },
    focus: { zh: '快速估计锥体', en: 'Estimate steep taper without tools' },
  },
  {
    id: '3-4',
    chapter: 3,
    kind: 'avocado',
    seed: 24134,
    timeLimit: 30,
    toolLimit: 1,
    title: { zh: '核肉悬殊', en: 'Dense Stone' },
    focus: { zh: '果核和果肉密度差', en: 'High pit-to-flesh density contrast' },
  },
  {
    id: '3-5',
    chapter: 3,
    kind: 'banana',
    seed: 25187,
    timeLimit: 20,
    toolLimit: 0,
    title: { zh: '极弯终考', en: 'Final Curve' },
    focus: { zh: '大曲率与高损耗风险', en: 'Extreme curve & high scrap risk' },
  },
]

export const campaign: readonly LevelConfig[] = rawLevels.map((entry, index) => ({ ...entry, index }))
export const maxCampaignStars = campaign.length * 3

const byId = new Map(campaign.map((level) => [level.id, level]))

export function levelById(id: string | null | undefined) {
  return id ? byId.get(id) ?? null : null
}

export function firstLevelOfKind(kind: Kind): LevelConfig | null {
  return campaign.find((level) => level.chapter === 1 && level.kind === kind) ?? null
}

export function nextLevel(id: string | null | undefined) {
  const current = levelById(id)
  if (!current) return null
  return campaign[current.index + 1] ?? null
}

export function levelsInChapter(chapter: Chapter) {
  return campaign.filter((level) => level.chapter === chapter)
}
