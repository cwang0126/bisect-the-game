import { levelById } from './levels'
import { thresholds } from './model'
import { items, type Scenario } from './scenario'

export type Language = 'zh' | 'en'
export function language(saved: string | null): Language {
  if (saved === 'zh' || saved === 'en') return saved
  return /^zh/i.test(navigator.language) ? 'zh' : 'en'
}

export function labels(lang: Language, touch: boolean, scenario: Scenario) {
  const en = lang === 'en'
  const { kind, difficulty, chapter, practice, levelId } = scenario
  const curved = kind === 'banana'
  const isApple = kind === 'apple'
  const isCarrot = kind === 'carrot'
  const isAvocado = kind === 'avocado'
  const item = items[kind].name[lang].toLowerCase()
  const [one, two, three] = thresholds(difficulty, chapter)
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
          curved
            ? `Slice through the bend to split the banana in two. A swipe across both ends can leave scraps. Only the two heaviest pieces are weighed. Earn ${one}, ${two} or ${three} points for one, two or three stars.`
            : isApple
              ? `Rotate the apple and look at the stem. The core is denser than the flesh and can be off-center. Earn ${one}, ${two} or ${three} points for one, two or three stars.`
              : isCarrot
                ? `Inspect the taper and curve from different angles. The thicker shoulder holds much more weight than the narrow tip. Earn ${one}, ${two} or ${three} points for one, two or three stars.`
                : isAvocado
                  ? `Watch how the avocado tips and settles—its large dense pit can sit off-center inside the belly and pulls the balance heavily. Earn ${one}, ${two} or ${three} points for one, two or three stars.`
                  : `Cut the watermelon into two equal weights. The flesh is denser than the rind. Earn ${one}, ${two} or ${three} points for one, two or three stars.`,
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
          curved
            ? `从弧线中段下刀，试着平分香蕉。横切两端可能切出三块，最重的两块上秤，其余碎块按重量扣分。满分 ${100 * difficulty} 分，达到 ${one}、${two}、${three} 分分别获得一至三星。`
            : isApple
              ? `转动苹果，观察果柄和底部的位置。果核比果肉密度高，还可能偏向一侧。满分 ${100 * difficulty} 分，达到 ${one}、${two}、${three} 分分别获得一至三星。`
              : isCarrot
                ? `从不同角度观察胡萝卜的粗细和弯曲。粗端比尖端重得多，中点往往不是等重位置。满分 ${100 * difficulty} 分，达到 ${one}、${two}、${three} 分分别获得一至三星。`
                : isAvocado
                  ? `观察牛油果在菜板上的倾倒方向，也可抓起转动后再放下。大果核密度远高于果肉且可能偏心，会明显拉偏重心。满分 ${100 * difficulty} 分，达到 ${one}、${two}、${three} 分分别获得一至三星。`
                  : `将西瓜切成重量相等的两块。果肉比瓜皮密度高，两块越接近，得分越高。满分 ${100 * difficulty} 分，达到 ${one}、${two}、${three} 分分别获得一至三星。`,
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
