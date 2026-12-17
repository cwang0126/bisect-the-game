import { Icon } from './icons'
import type { Language } from './language'
import { maxCampaignStars, type LevelConfig } from './levels'
import type { Kind } from './scenario'
import { highestUnlocked, totalStars, type SaveData } from './storage'
import { APP_VERSION } from './version'
import appleIcon from './items/apple/thumbnail.svg'
import carrotIcon from './items/carrot/thumbnail.svg'
import avocadoIcon from './items/avocado/thumbnail.svg'
import bananaIcon from './items/banana/thumbnail.svg'
import soccerBallIcon from './items/soccer-ball/thumbnail.svg'
import drinkBottleIcon from './items/drink-bottle/thumbnail.svg'
import coffeeMugIcon from './items/coffee-mug/thumbnail.svg'
import plushBearIcon from './items/plush-bear/thumbnail.svg'
import sunflowerIcon from './items/sunflower/thumbnail.svg'
import donutIcon from './items/donut/thumbnail.svg'
import cakeSliceIcon from './items/cake-slice/thumbnail.svg'
import burgerIcon from './items/burger/thumbnail.svg'
import croissantIcon from './items/croissant/thumbnail.svg'
import darumaTumblerIcon from './items/daruma-tumbler/thumbnail.svg'
import mysteryGiftIcon from './items/mystery-gift/thumbnail.svg'
import toothpasteTubeIcon from './items/toothpaste-tube/thumbnail.svg'
import rubberDuckIcon from './items/rubber-duck/thumbnail.svg'
import bowlingPinIcon from './items/bowling-pin/thumbnail.svg'
import alarmClockIcon from './items/alarm-clock/thumbnail.svg'

export const fruitIcons: Record<Kind, string | null> = {
  watermelon: null,
  apple: appleIcon,
  carrot: carrotIcon,
  avocado: avocadoIcon,
  banana: bananaIcon,
  'soccer-ball': soccerBallIcon,
  'drink-bottle': drinkBottleIcon,
  'coffee-mug': coffeeMugIcon,
  'plush-bear': plushBearIcon,
  sunflower: sunflowerIcon,
  donut: donutIcon,
  'cake-slice': cakeSliceIcon,
  burger: burgerIcon,
  croissant: croissantIcon,
  'daruma-tumbler': darumaTumblerIcon,
  'mystery-gift': mysteryGiftIcon,
  'toothpaste-tube': toothpasteTubeIcon,
  'rubber-duck': rubberDuckIcon,
  'bowling-pin': bowlingPinIcon,
  'alarm-clock': alarmClockIcon,
}

export function FruitBadge({ kind }: { kind: Kind }) {
  const src = fruitIcons[kind]
  return src ? <img src={src} alt="" className="sticker" /> : <Icon name="melon" />
}

type Props = {
  brand: string
  originLogo: boolean
  lang: Language
  save: SaveData
  muted: boolean
  storageWarning: boolean
  onMute: () => void
  onHelp: () => void
  onSettings: () => void
  onPlayLevel: (level: LevelConfig) => void
  onOpenLevels: () => void
  onOpenMatch: () => void
  onResumeMatch: () => void
  onOpenPractice: () => void
}

export function Menu({
  brand,
  originLogo,
  lang,
  save,
  muted,
  storageWarning,
  onMute,
  onHelp,
  onSettings,
  onPlayLevel,
  onOpenLevels,
  onOpenMatch,
  onResumeMatch,
  onOpenPractice,
}: Props) {
  const en = lang === 'en'
  const stars = totalStars(save)
  const current = highestUnlocked(save)
  const hasProgress = stars > 0
  const hasActiveMatch = Boolean(save.activeMatch && save.activeMatch.phase !== 'summary')
  return (
    <section className="menu-view" aria-label={en ? 'Main menu' : '主菜单'}>
      <div className="menu-top">
        <div className="cluster">
          <button
            className="circle"
            title={en ? (muted ? 'Unmute' : 'Mute') : muted ? '开启音效' : '关闭音效'}
            aria-label={en ? (muted ? 'Unmute' : 'Mute') : muted ? '开启音效' : '关闭音效'}
            onClick={onMute}
          >
            {muted ? <Icon name="mute" /> : <Icon name="sound" />}
          </button>
          <button
            className="circle"
            title={en ? 'How to play' : '操作说明'}
            aria-label={en ? 'How to play' : '操作说明'}
            onClick={onHelp}
          >
            <Icon name="help" />
          </button>
          <button
            className="circle"
            title={en ? 'Settings' : '设置'}
            aria-label={en ? 'Settings' : '设置'}
            onClick={onSettings}
          >
            <Icon name="settings" />
          </button>
        </div>
      </div>

      <div className="menu-shell">
        {storageWarning && (
          <div className="match-banner warn" role="status">
            {en
              ? 'Browser storage is unavailable — progress is temporary for this session.'
              : '浏览器存储不可用，当前进度仅临时保存。'}
          </div>
        )}
        <div className="menu-hero">
          <img
            className={originLogo ? 'menu-logo' : 'menu-logo citrus'}
            src={brand}
            alt="Bisect"
          />
        </div>

        <div className="menu-panel">
          <div className="menu-actions">
            <button className="active menu-primary" onClick={() => onPlayLevel(current)}>
              <Icon name="melon" />
              {hasProgress
                ? en
                  ? 'Continue ' + current.id
                  : '继续 第 ' + current.id + ' 关'
                : en
                  ? 'Solo · Level 1-1'
                  : '开始闯关 · 1-1'}
            </button>

            <button className="menu-secondary" onClick={onOpenLevels}>
              <Icon name="levels" />
              <span>{en ? 'Levels' : '关卡选择'}</span>
              <em className="star-pill">
                <Icon name="star" />
                {stars} / {maxCampaignStars}
              </em>
            </button>

            <button
              className="menu-secondary"
              onClick={hasActiveMatch ? onResumeMatch : onOpenMatch}
            >
              <Icon name="trophy" />
              <span>{en ? 'Local Match' : '本地多人'}</span>
              {hasActiveMatch && (
                <em className="resume-tag">{en ? 'Resume' : '继续'}</em>
              )}
            </button>

            <button className="menu-secondary" onClick={onOpenPractice}>
              <Icon name="retry" />
              <span>{en ? 'Quick Practice' : '自由练习'}</span>
            </button>
          </div>
        </div>
      </div>

      <span className="menu-version" aria-label={en ? `Version ${APP_VERSION}` : `当前版本 ${APP_VERSION}`}>
        {APP_VERSION}
      </span>
    </section>
  )
}
