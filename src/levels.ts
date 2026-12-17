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
    name: { zh: '第一章 · 几何初探', en: 'Ch.1 · Fresh Geometry' },
    subtitle: { zh: '学会下刀、读秤与基础几何直觉', en: 'Master the slice, scale & core shapes' },
  },
  {
    id: 2,
    name: { zh: '第二章 · 夹心与空腔', en: 'Ch.2 · Layers & Cavities' },
    subtitle: { zh: '透视隐藏分层、液面与环状镂空', en: 'Read hidden layers, rings & liquid levels' },
  },
  {
    id: 3,
    name: { zh: '第三章 · 偏心与异形', en: 'Ch.3 · Off-Center Forms' },
    subtitle: { zh: '应对弯弧、头重脚轻与环状把手', en: 'Tame curves, top-heavy stems & handles' },
  },
  {
    id: 4,
    name: { zh: '第四章 · 盲测与雷区', en: 'Ch.4 · Blind & Tricky' },
    subtitle: { zh: '巧用工具识破暗藏配重与碎块雷区', en: 'Uncover hidden weights & avoid scrap traps' },
  },
  {
    id: 5,
    name: { zh: '第五章 · 限时大师', en: 'Ch.5 · Master Gauntlet' },
    subtitle: { zh: '高压倒计时与极少辅助的终极考验', en: 'Beat the clock with minimal tools' },
  },
]

const rawLevels: readonly Omit<LevelConfig, 'index'>[] = [
  // Chapter 1 · Fresh Geometry (difficulty 1.0 -> 1.5, unlimited tools, 1★ = 35%)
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
    kind: 'soccer-ball',
    seed: 42,
    timeLimit: null,
    toolLimit: Infinity,
    title: { zh: '空心球壳', en: 'Hollow Shell' },
    focus: { zh: '首个空心薄壳与偏心气嘴', en: 'First hollow shell & off-center valve' },
  },
  {
    id: '1-4',
    chapter: 1,
    kind: 'cake-slice',
    seed: 42,
    timeLimit: null,
    toolLimit: Infinity,
    title: { zh: '三角陷阱', en: 'Wedge Trap' },
    focus: { zh: '楔形等重线偏宽端与草莓配重', en: 'Wedge median shift & top berry weight' },
  },
  {
    id: '1-5',
    chapter: 1,
    kind: 'carrot',
    seed: 42,
    timeLimit: null,
    toolLimit: Infinity,
    title: { zh: '粗细称心', en: 'Judge the Taper' },
    focus: { zh: '粗细锥体与平衡支点', en: 'Thick shoulder & fulcrum balance' },
  },

  // Chapter 2 · Layers & Cavities (difficulty 1.5 -> 1.6, 3->2 tools, 1★ = 45%)
  {
    id: '2-1',
    chapter: 2,
    kind: 'donut',
    seed: 42,
    timeLimit: null,
    toolLimit: 3,
    title: { zh: '环中偏心', en: 'Glazed Ring' },
    focus: { zh: '中空圆环、糖霜偏重与防碎', en: 'Hollow ring, heavy glaze & scrap risk' },
  },
  {
    id: '2-2',
    chapter: 2,
    kind: 'toothpaste-tube',
    seed: 42,
    timeLimit: null,
    toolLimit: 3,
    title: { zh: '软管藏膏', en: 'Hidden Paste' },
    focus: { zh: '扁尾硬盖与内部膏体分布', en: 'Flat tail, cap & hidden paste distribution' },
  },
  {
    id: '2-3',
    chapter: 2,
    kind: 'burger',
    seed: 42,
    timeLimit: null,
    toolLimit: 3,
    title: { zh: '厚饼夹层', en: 'Stacked Patty' },
    focus: { zh: '蓬松面包与偏心高密肉饼', en: 'Airy bun vs. dense off-center patty' },
  },
  {
    id: '2-4',
    chapter: 2,
    kind: 'drink-bottle',
    seed: 42,
    timeLimit: null,
    toolLimit: 2,
    title: { zh: '暗猜液位', en: 'Hidden Fill' },
    focus: { zh: '半满液面与底部偏重空腔', en: 'Half-full liquid & low center of mass' },
  },
  {
    id: '2-5',
    chapter: 2,
    kind: 'bowling-pin',
    seed: 42,
    timeLimit: null,
    toolLimit: 2,
    title: { zh: '细颈厚腹', en: 'Weighted Belly' },
    focus: { zh: '细颈弧滚与底部加重木芯', en: 'Curved roll & bottom-weighted maple core' },
  },

  // Chapter 3 · Off-Center Forms (difficulty 1.7 -> 1.9, 2->1 tools, 1★ = 55%)
  {
    id: '3-1',
    chapter: 3,
    kind: 'croissant',
    seed: 42,
    timeLimit: null,
    toolLimit: 2,
    title: { zh: '弯月酥皮', en: 'Flaky Crescent' },
    focus: { zh: '弯月轮廓、气孔与偏心黄油', en: 'Crescent curve & eccentric butter core' },
  },
  {
    id: '3-2',
    chapter: 3,
    kind: 'sunflower',
    seed: 42,
    timeLimit: null,
    toolLimit: 2,
    title: { zh: '重盘轻茎', en: 'Heavy Bloom' },
    focus: { zh: '强烈头重脚轻与多瓣防碎', en: 'Top-heavy seed head & fragile petals' },
  },
  {
    id: '3-3',
    chapter: 3,
    kind: 'avocado',
    seed: 42,
    timeLimit: null,
    toolLimit: 2,
    title: { zh: '倾倒寻核', en: 'Tip for the Pit' },
    focus: { zh: '用倾倒判断深藏偏心大核', en: 'Read the roll to locate the dense pit' },
  },
  {
    id: '3-4',
    chapter: 3,
    kind: 'coffee-mug',
    seed: 42,
    timeLimit: null,
    toolLimit: 1,
    title: { zh: '避柄均分', en: 'Mind the Handle' },
    focus: { zh: '侧柄拉偏重心且易切出三块', en: 'Side handle shifts weight & risks 3 pieces' },
  },
  {
    id: '3-5',
    chapter: 3,
    kind: 'rubber-duck',
    seed: 42,
    timeLimit: null,
    toolLimit: 1,
    title: { zh: '压舱小鸭', en: 'Ballast Duck' },
    focus: { zh: '异形中空壳体与底部压舱块', en: 'Asymmetric hollow body & bottom ballast' },
  },

  // Chapter 4 · Blind & Tricky (difficulty 2.0 -> 2.2, 2->1 tools, 1★ = 65%)
  {
    id: '4-1',
    chapter: 4,
    kind: 'banana',
    seed: 42,
    timeLimit: null,
    toolLimit: 2,
    title: { zh: '弯中取平', en: 'Mind the Curve' },
    focus: { zh: '大曲率外形与额外碎块风险', en: 'Curved shape & extra-piece penalty' },
  },
  {
    id: '4-2',
    chapter: 4,
    kind: 'plush-bear',
    seed: 42,
    timeLimit: null,
    toolLimit: 2,
    title: { zh: '暗藏豆袋', en: 'Beanbag Bear' },
    focus: { zh: '轻棉四肢防碎与下身隐藏豆袋', en: 'Light cotton limbs & hidden heavy beanbag' },
  },
  {
    id: '4-3',
    chapter: 4,
    kind: 'alarm-clock',
    seed: 42,
    timeLimit: null,
    toolLimit: 1,
    title: { zh: '双铃机芯', en: 'Twin-Bell Minefield' },
    focus: { zh: '顶铃底脚碎块雷区与偏心机芯', en: 'Twin-bell scrap trap & off-center gears' },
  },
  {
    id: '4-4',
    chapter: 4,
    kind: 'mystery-gift',
    seed: 42,
    timeLimit: null,
    toolLimit: 2,
    title: { zh: '盲盒猜重', en: 'Mystery Box' },
    focus: { zh: '对称外壳下全靠工具探知重芯', en: 'Symmetric box — deduce hidden metal weight' },
  },
  {
    id: '4-5',
    chapter: 4,
    kind: 'daruma-tumbler',
    seed: 42,
    timeLimit: null,
    toolLimit: 1,
    title: { zh: '不倒铁芯', en: 'Self-Righting Boss' },
    focus: { zh: '自动回正空腔与底部超高密铅芯', en: 'Self-righting hollow shell & lead base' },
  },

  // Chapter 5 · Master Gauntlet (timed 30->20s, 1->0 tools, 1★ = 70%, fresh variant seeds)
  {
    id: '5-1',
    chapter: 5,
    kind: 'drink-bottle',
    seed: 21407,
    timeLimit: 30,
    toolLimit: 1,
    title: { zh: '速判液位', en: 'Rapid Fill Read' },
    focus: { zh: '30 秒速判变种液面重心', en: 'Read shifted liquid level in 30 s' },
  },
  {
    id: '5-2',
    chapter: 5,
    kind: 'coffee-mug',
    seed: 24819,
    timeLimit: 30,
    toolLimit: 1,
    title: { zh: '限时避柄', en: 'Timed Handle' },
    focus: { zh: '限时权衡陶瓷侧柄与咖啡底', en: 'Balance side handle & coffee in 30 s' },
  },
  {
    id: '5-3',
    chapter: 5,
    kind: 'alarm-clock',
    seed: 31907,
    timeLimit: 25,
    toolLimit: 1,
    title: { zh: '读秒拆铃', en: 'Beat the Bells' },
    focus: { zh: '25 秒躲避双铃与偏心机芯', en: 'Dodge bells & shifted gears in 25 s' },
  },
  {
    id: '5-4',
    chapter: 5,
    kind: 'mystery-gift',
    seed: 28411,
    timeLimit: 25,
    toolLimit: 1,
    title: { zh: '一探定音', en: 'One-Shot Box' },
    focus: { zh: '仅一次工具在 25 秒内锁定重芯', en: '1 tool & 25 s to pinpoint hidden block' },
  },
  {
    id: '5-5',
    chapter: 5,
    kind: 'daruma-tumbler',
    seed: 35117,
    timeLimit: 20,
    toolLimit: 0,
    title: { zh: '无助终考', en: 'Final Balance' },
    focus: { zh: '无工具 20 秒直面终极不倒翁', en: 'No tools, 20 s — ultimate tumbler test' },
  },
]

export const campaign: readonly LevelConfig[] = rawLevels.map((entry, index) => ({ ...entry, index }))
export const maxCampaignStars = campaign.length * 3

const byId = new Map(campaign.map((level) => [level.id, level]))

export function levelById(id: string | null | undefined) {
  return id ? byId.get(id) ?? null : null
}

export function firstLevelOfKind(kind: Kind): LevelConfig | null {
  return campaign.find((level) => level.kind === kind) ?? null
}

export function nextLevel(id: string | null | undefined) {
  const current = levelById(id)
  if (!current) return null
  return campaign[current.index + 1] ?? null
}

export function levelsInChapter(chapter: Chapter) {
  return campaign.filter((level) => level.chapter === chapter)
}
