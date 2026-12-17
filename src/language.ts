import { levelById } from './levels'
import { MAX_SCORE, thresholds } from './model'
import { items, type Kind, type Scenario } from './scenario'

const helpSummary: Record<Kind, { zh: string; en: string }> = {
  watermelon: {
    zh: '将西瓜切成重量相等的两块。果肉比瓜皮密度高，两块越接近，得分越高。',
    en: 'Cut the watermelon into two equal weights. The flesh is denser than the rind.',
  },
  apple: {
    zh: '转动苹果，观察果柄和底部的位置。果核比果肉密度高，还可能偏向一侧。',
    en: 'Rotate the apple and look at the stem. The core is denser than the flesh and can be off-center.',
  },
  carrot: {
    zh: '从不同角度观察胡萝卜的粗细和弯曲。粗端比尖端重得多，中点往往不是等重位置。',
    en: 'Inspect the taper and curve from different angles. The thicker shoulder holds much more weight than the narrow tip.',
  },
  avocado: {
    zh: '观察牛油果在菜板上的倾倒方向，也可抓起转动后再放下。大果核密度远高于果肉且可能偏心，会明显拉偏重心。',
    en: 'Watch how the avocado tips and settles—its large dense pit can sit off-center inside the belly and pulls the balance heavily.',
  },
  banana: {
    zh: '从弧线中段下刀，试着平分香蕉。横切两端可能切出三块，最重的两块上秤，其余碎块按重量扣分。',
    en: 'Slice through the bend to split the banana in two. A swipe across both ends can leave scraps. Only the two heaviest pieces are weighed.',
  },
  'soccer-ball': {
    zh: '足球内部是中空的，气嘴与内胆补丁区域更厚更重。轻滚或用支点找出偏重一侧再下刀。',
    en: 'The soccer ball is hollow inside, with a denser valve patch on one side. Roll or balance it on the fulcrum to spot the heavier side.',
  },
  'drink-bottle': {
    zh: '饮料瓶上半部分中空、下半部分装有液体。用支点或倾斜菜板判断隐藏液位高度。',
    en: 'The bottle holds liquid below an empty air chamber. Use the fulcrum or tilting board to judge the hidden liquid level.',
  },
  'coffee-mug': {
    zh: '厚陶瓷杯身中空且带侧面环形把手，把手会拉偏重心；斜切把手容易切出第三块碎柄扣分。',
    en: 'The hollow ceramic mug has a heavy side handle that shifts balance—slicing across the handle loop can leave scrap pieces.',
  },
  'plush-bear': {
    zh: '毛绒熊体内填充极轻蓬松棉，重量主要藏在底部的偏心豆袋里；避开四肢和耳朵以免切出碎块。',
    en: 'The plush bear is stuffed with light cotton above a heavy bottom beanbag pouch. Watch out for ears and limbs creating extra scraps.',
  },
  sunflower: {
    zh: '向日葵重心高度集中在密实花盘里，花茎很轻；下刀时注意不要把花瓣切成多余碎块。',
    en: 'Most of the sunflower weight sits in its dense seed disk rather than the light stem. Aim cleanly to avoid clipping extra petal scraps.',
  },
  donut: {
    zh: '甜甜圈中间镂空且藏有偏心果酱夹心。观察哪一侧偏重，并避免擦边把圆环切成三块。',
    en: 'The torus donut has a hollow center and an eccentric jam pocket. Find the heavy side and avoid grazing into three pieces.',
  },
  'cake-slice': {
    zh: '三角蛋糕角的等重线远比中点更靠近宽边，加上厚饼干底与后部草莓，切前多观察平衡点。',
    en: 'A triangular wedge balances far closer to its wide back than the midpoint—made even heavier by its biscuit crust and strawberry.',
  },
  burger: {
    zh: '汉堡面包蓬松轻盈，主要重量在偏心厚牛肉饼上。竖切找偏心，横切需估准上下密度差。',
    en: 'The airy buns weigh far less than the dense off-center beef patty. Check how it tilts before choosing a vertical or horizontal cut.',
  },
  croissant: {
    zh: '弯月牛角包内部有蓬松气孔与偏心内馅，尖角容易切出第三块碎屑，摆好角度再一刀贯通。',
    en: 'The curved croissant hides airy pockets and an eccentric filling. Position it carefully so one clean cut avoids corner scraps.',
  },
  'daruma-tumbler': {
    zh: '达摩不倒翁上半身中空、底部藏有极重铁芯，会自动摇摆回正。仔细观察支点平衡再决定切法。',
    en: 'The hollow Daruma tumbler hides an ultra-dense iron ballast at its base and rocks upright. Test carefully on the fulcrum before slicing.',
  },
  'mystery-gift': {
    zh: '礼盒外观完全对称，内部偏心藏着重物与空腔。必须借助抓放倾倒、支点或斜板反推重心位置。',
    en: 'The gift box looks perfectly symmetric outside, hiding a dense off-center treasure inside. Use the balance tools to locate it.',
  },
  'toothpaste-tube': {
    zh: '牙膏管内不同部位被挤空或积满膏体，前端还有较重硬盖。通过支点迅速锁定膏体集中区。',
    en: 'Squeezed sections of the tube are hollow while dense paste pools elsewhere. Balance it on the fulcrum to locate the paste.',
  },
  'rubber-duck': {
    zh: '橡胶小黄鸭身体中空、底舱藏有防翻配重，头部与鸭嘴呈不规则轮廓，观察晃动判断重心。',
    en: 'The hollow rubber duck carries a heavy keel weight along its underside. Watch its wobble to gauge balance before slicing.',
  },
  'bowling-pin': {
    zh: '保龄球瓶细颈厚腹且底部内置加重块，横放滚动会呈弧线，重心远低于瓶身中点。',
    en: 'The bowling pin has a slender neck, maple core, and heavy base plug—its balance sits much closer to the bottom than it looks.',
  },
  'alarm-clock': {
    zh: '复古闹钟前腔中空、背部藏有偏心铜机芯，顶部双铃和底部双脚易切出碎块，注意避开。',
    en: 'The alarm clock hides eccentric brass gears behind a hollow dial. Watch the twin bells and feet so your cut stays in two clean pieces.',
  },
}

export type Language = 'zh' | 'en'
export function language(saved: string | null): Language {
  if (saved === 'zh' || saved === 'en') return saved
  return /^zh/i.test(navigator.language) ? 'zh' : 'en'
}

export function labels(lang: Language, touch: boolean, scenario: Scenario) {
  const en = lang === 'en'
  const { kind, difficulty, chapter, practice, levelId } = scenario
  const item = items[kind].name[lang].toLowerCase()
  const [one, two, three] = thresholds(chapter)
  const level = levelById(levelId)
  const levelHeading = level
    ? en
      ? level.title.en + ' · ' + items[kind].name.en
      : level.title.zh + ' · ' + items[kind].name.zh
    : en
      ? items[kind].name.en + ' practice'
      : items[kind].name.zh + '练习'
  return en
    ? {
        title: practice ? 'Practice' : 'Level ' + (levelId ?? '1-1'),
        modes: { observe: 'View', place: 'Place', slice: 'Slice' },
        observe: touch ? 'Drag to orbit, pinch to zoom' : 'Drag to orbit, scroll to zoom',
        notices: {
          slow: 'Swipe a little faster',
          short: 'Try a longer swipe',
          miss: 'Missed! Swipe across the ' + item,
          curve: 'Try a straight swipe',
          wait: 'Let the ' + item + ' settle first',
          ready: 'Swipe across the ' + item,
          drop: 'Back on the board',
          error: 'Slice failed. Try again.',
        },
        help: [
          `${helpSummary[kind].en} Max ${MAX_SCORE} pts (difficulty ${difficulty}). Earn ${one}, ${two} or ${three} points for one, two or three stars.`,
          touch
            ? 'Drag with two fingers to orbit. Pinch to zoom.'
            : 'Drag the background to orbit. Scroll to zoom. R resets, T looks down.',
          'Choose Move or Rotate, then drag the ' +
            item +
            '. ' +
            (touch ? 'Use a second finger to turn it while holding it.' : 'Or right-drag to turn it.') +
            ' Let it settle.',
          (touch
            ? 'Swipe straight across with one finger.'
            : 'Hold Space and move the pointer straight across, then release Space.') +
            ' A steady swipe works. Slow swipes are free.',
        ],
        home: practice ? items[kind].name.en + ' practice' : levelHeading,
        focus: level?.focus.en ?? '',
        item,
      }
    : {
        title: practice ? item + '练习' : '第 ' + (levelId ?? '1-1') + ' 关',
        modes: { observe: '观察', place: '摆放', slice: '切割' },
        observe: touch ? '拖动旋转视角，双指捏合缩放' : '拖动旋转视角，滚轮缩放',
        notices: {
          slow: '再快一点，连续划过' + item,
          short: '再划长一点',
          miss: '挥空了，划过' + item + '试试',
          curve: '试着沿直线挥刀',
          wait: '等' + item + '放稳再切',
          ready: '连续划过' + item,
          drop: item + '已放回菜板',
          error: '切割失败，已保留原物品，请重试',
        },
        help: [
          `${helpSummary[kind].zh}满分 ${MAX_SCORE} 分（难度系数 ${difficulty}），达到 ${one}、${two}、${three} 分分别获得一至三星。`,
          touch ? '双指拖动旋转，捏合缩放。' : '拖动空白处环绕，滚轮缩放。R 复位，T 俯视。',
          '选择「移动」或「旋转」后拖动' +
            item +
            '。' +
            (touch ? '抓起后也可以用第二指滑动旋转。' : '也可以直接右键拖动旋转。') +
            '松手等' +
            item +
            '放稳。',
          (touch ? '用一根手指连续划过' + item + '。' : '按住空格，沿直线划过' + item + '，松开空格。') +
            '中速即可，过慢不消耗机会。',
        ],
        home: practice ? items[kind].name.zh + '练习' : levelHeading,
        focus: level?.focus.zh ?? '',
        item,
      }
}
