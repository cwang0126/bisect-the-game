import { type ReactNode } from 'react'

type IconName =
  | 'eye'
  | 'hand'
  | 'melon'
  | 'star'
  | 'sound'
  | 'mute'
  | 'help'
  | 'settings'
  | 'reset'
  | 'camera'
  | 'home'
  | 'full'
  | 'exit'
  | 'close'
  | 'retry'
  | 'skip'
  | 'move'
  | 'rotate'
  | 'lock'
  | 'clock'
  | 'next'
  | 'back'
  | 'levels'
  | 'trophy'
  | 'users'
  | 'shuffle'
  | 'download'
  | 'upload'
  | 'shield'
const ink = '#10194b'
const shine = '#fff'
const gold = '#ffb802'
const motifs: Record<IconName, ReactNode> = {
  eye: (
    <g transform="rotate(-11 33 34)">
      <path d="M3 34Q30 -6 61 32Q37 69 3 34Z" fill="#fff" />
      <circle cx="32" cy="33" r="18" fill="#188bff" strokeWidth="1.6" />
      <path d="M17 38Q33 54 48 36Q33 61 17 38" fill="#33f6ff" stroke="none" />
      <ellipse cx="32" cy="32" rx="8" ry="11" fill={ink} />
      <circle cx="34" cy="25" r="4.6" fill={shine} stroke="none" />
      <circle cx="24" cy="36" r="2.2" fill={shine} stroke="none" />
    </g>
  ),
  hand: (
    <g transform="rotate(10 32 32)">
      <path
        d="M17 49L5 37C0 31 8 25 15 31L20 35L11 15C8 8 17 4 20 11L27 25L25 8C24 1 35 1 35 8L36 25L41 10C43 3 53 7 51 14L46 29L53 21C58 16 65 23 60 30L51 45C46 64 24 64 17 49Z"
        fill="#ffb384"
      />
      <path d="M21 47Q32 63 47 46Q42 56 33 56Q25 56 21 47" fill="#f38961" stroke="none" />
      <path d="M19 35Q30 35 33 44" fill="none" stroke="#f47951" strokeWidth="2.4" />
      <path d="M15 13L17 17M29 9V14M45 12L44 16" stroke={shine} strokeWidth="2.7" />
    </g>
  ),
  melon: (
    <g transform="rotate(-29 32 33)">
      <path d="M2 21L62 21A30 30 0 0 1 2 21Z" fill="#66cf16" stroke={shine} strokeWidth="7" />
      <path d="M2 21L62 21A30 30 0 0 1 2 21Z" fill="#66cf16" />
      <path d="M6 22H58A26 26 0 0 1 6 22" fill="#fff3b1" stroke="none" />
      <path d="M9 22H55A23 23 0 0 1 9 22" fill="#ff384a" stroke="none" />
      <path d="M11 44L14 42M49 43L51 46M32 49V47" stroke="#1e7919" strokeWidth="3" />
      <path d="M15 25H29" stroke="#ffa09d" strokeWidth="2" />
      <path d="M20 30l2 2M32 34v3M44 30l-2 2" stroke="#400e1b" strokeWidth="3.4" />
    </g>
  ),
  star: (
    <g>
      <path
        d="M27 7Q32 -1 37 7L44 19L57 21Q65 23 59 30L49 40L51 54Q52 62 44 59L32 52L19 59Q11 62 12 53L15 40L5 30Q-1 23 7 21L21 19Z"
        fill={gold}
        stroke="#8b4908"
      />
      <path
        d="M32 7L41 23L57 25L45 37L46 52L32 45L17 52L20 36L7 25L24 22Z"
        stroke="none"
        fill="#ffdf26"
      />
      <path d="M11 26L24 24L31 11" stroke={shine} fill="none" strokeWidth="4" />
    </g>
  ),
  sound: (
    <>
      <path d="M6 23H16L29 11Q35 6 35 15V50Q35 57 29 53L16 41H6Q3 41 3 38V26Q3 23 6 23Z" fill={gold} />
      <path d="M8 28H18L29 18" stroke={shine} strokeWidth="3" fill="none" />
      <path d="M44 23Q52 32 44 41M51 15Q67 32 51 49" fill="none" strokeWidth="9" />
      <path d="M44 23Q52 32 44 41M51 15Q67 32 51 49" fill="none" stroke={gold} strokeWidth="3" />
    </>
  ),
  mute: (
    <>
      <path d="M5 23H15L32 9V55L15 41H5Z" fill="#ffc539" />
      <path d="M43 24L58 40M58 24L43 40" strokeWidth="10" />
      <path d="M43 24L58 40M58 24L43 40" stroke="#ff5765" strokeWidth="4" />
    </>
  ),
  help: (
    <>
      <path d="M17 20C20 0 54 2 49 23C47 32 32 31 32 39" fill="none" strokeWidth="17" />
      <path d="M17 20C20 0 54 2 49 23C47 32 32 31 32 39" fill="none" stroke="#0ab7ff" strokeWidth="10" />
      <circle cx="32" cy="55" r="6.5" fill="#00c5ff" />
      <path d="M17 17Q19 11 26 10" stroke={shine} fill="none" strokeWidth="3" />
    </>
  ),
  settings: (
    <g transform="rotate(12 32 32)">
      <path
        d="M26 5Q32 2 38 5L39 12L44 14L50 10Q56 13 57 19L52 24L54 28L61 30V39L53 40L50 45L53 51L45 57L39 52L34 54L32 61L22 59L22 52L16 48L10 50L5 41L11 37L10 31L3 27L7 18L14 19L19 14L17 8Z"
        fill="#ff566c"
      />
      <circle cx="32" cy="32" r="10" fill="#fff2c8" />
      <path d="M19 24Q23 17 32 17" stroke="#ffb6b4" strokeWidth="4" fill="none" />
    </g>
  ),
  reset: (
    <>
      {[0, 180].map((a) => (
        <g key={a} transform={'rotate(' + a + ' 32 32)'}>
          <path
            d="M6 23Q16 -2 46 12L51 7Q57 2 58 11V27Q58 30 54 30L37 27Q32 26 36 20Q23 15 16 27Q11 32 6 27Z"
            fill="#12dfcf"
          />
          <path d="M13 19Q18 12 27 12" fill="none" stroke={shine} strokeWidth="2.6" />
        </g>
      ))}
    </>
  ),
  camera: (
    <>
      <path
        d="M10 17H18L23 10H41L46 17H54Q61 17 61 24V46Q61 53 54 53H10Q3 53 3 46V24Q3 17 10 17Z"
        fill="#34aeff"
      />
      <path d="M9 44H55" stroke="#0983f3" strokeWidth="6" />
      <circle cx="32" cy="34" r="12" fill="#103cd3" stroke="white" strokeWidth="4" />
      <path d="M11 24H16M28 30L30 29" stroke={shine} />
    </>
  ),
  home: (
    <>
      <path d="M10 27L32 7L54 27V54Q54 59 49 59H15Q10 59 10 54Z" fill="#ffdf90" />
      <path d="M24 57V44A8 8 0 0 1 40 44V57" fill="#cb6217" stroke="none" />
      <path d="M4 27L28 6Q32 2 36 6L60 27Q64 34 55 37L32 18L9 37Q0 34 4 27Z" fill="#ff415a" />
      <path d="M12 25L28 11" stroke={shine} strokeWidth="3" />
    </>
  ),
  full: (
    <>
      {[0, 90, 180, 270].map((a) => (
        <path
          key={a}
          transform={'rotate(' + a + ' 32 32)'}
          d="M25 7H10Q7 7 7 10V25L13 19L22 28L28 22L19 13Z"
          fill="#2176f6"
          strokeWidth="2.8"
        />
      ))}
    </>
  ),
  exit: (
    <>
      {[0, 90, 180, 270].map((a) => (
        <path
          key={a}
          transform={'rotate(' + a + ' 32 32)'}
          d="M8 15L15 8L22 15L28 10V28H10L15 22Z"
          fill="#2176f6"
          strokeWidth="2.8"
        />
      ))}
    </>
  ),
  close: (
    <>
      <path d="M15 15L49 49M49 15L15 49" strokeWidth="17" />
      <path d="M15 15L49 49M49 15L15 49" strokeWidth="10" stroke="#ff5162" />
    </>
  ),
  retry: <path d="M14 13L6 6V30H29L22 22A15 15 0 1 1 18 40L7 43A26 26 0 1 0 14 13Z" fill="#54e7ef" />,
  skip: <path d="M5 13L30 29V13L59 32L30 51V35L5 51Z" fill={gold} />,
  move: (
    <path
      d="M32 2L45 15H37V27H49V19L62 32L49 45V37H37V49H45L32 62L19 49H27V37H15V45L2 32L15 19V27H27V15H19Z"
      fill="#40dfff"
    />
  ),
  rotate: (
    <>
      <circle cx="32" cy="32" r="18" fill="#34b3ff" />
      <path d="M11 25C-9 42 50 55 60 30L62 40M60 30L47 31" fill="none" strokeWidth="6" />
      <path d="M11 25C-9 42 50 55 60 30L62 40M60 30L47 31" fill="none" stroke={gold} strokeWidth="3" />
    </>
  ),
  lock: (
    <>
      <path d="M21 29V21A11 11 0 0 1 43 21V29" fill="none" strokeWidth="6.5" />
      <path d="M21 29V21A11 11 0 0 1 43 21V29" fill="none" stroke="#dce7f5" strokeWidth="2.8" />
      <rect x="13" y="28" width="38" height="28" rx="9" fill={gold} />
      <circle cx="32" cy="40" r="4" fill={ink} stroke="none" />
      <path d="M32 42V49" strokeWidth="4.2" />
    </>
  ),
  clock: (
    <>
      <circle cx="32" cy="35" r="22" fill="#fff7dc" />
      <circle cx="32" cy="35" r="17" fill="#46c8ff" stroke="none" opacity="0.28" />
      <path d="M25 8H39M32 8V13" strokeWidth="5" />
      <path d="M32 23V35L42 40" fill="none" stroke="#ff5630" strokeWidth="4.6" />
      <circle cx="32" cy="35" r="3" fill={ink} stroke="none" />
    </>
  ),
  next: (
    <path
      d="M12 32H48M35 17L51 32L35 47"
      fill="none"
      strokeWidth="8"
      stroke={shine}
    />
  ),
  back: (
    <path
      d="M50 32H15M28 17L13 32L28 47"
      fill="none"
      strokeWidth="7.5"
      stroke="#1978f0"
    />
  ),
  levels: (
    <>
      <rect x="9" y="10" width="19" height="19" rx="5" fill="#ffb802" />
      <rect x="36" y="10" width="19" height="19" rx="5" fill="#2cc8ff" />
      <rect x="9" y="36" width="19" height="19" rx="5" fill="#63d42a" />
      <rect x="36" y="36" width="19" height="19" rx="5" fill="#ff5f73" />
    </>
  ),
  trophy: (
    <>
      <path d="M18 11H46V26C46 35 40 41 32 41C24 41 18 35 18 26Z" fill={gold} />
      <path d="M18 16H9C9 26 13 31 19 31M46 16H55C55 26 51 31 45 31" fill="none" strokeWidth="4.2" />
      <path d="M32 41V51M21 53H43" strokeWidth="5" />
      <path d="M23 17V26" stroke={shine} strokeWidth="3" />
    </>
  ),
  users: (
    <>
      <circle cx="23" cy="23" r="9" fill="#34b3ff" />
      <path d="M8 50C8 39 14 34 23 34C32 34 38 39 38 50Z" fill="#34b3ff" />
      <circle cx="43" cy="25" r="8" fill="#ffb802" />
      <path d="M33 50C34 41 39 37 45 37C52 37 56 41 56 50Z" fill="#ffb802" />
    </>
  ),
  shuffle: (
    <>
      <path d="M10 20H21L40 44H53" fill="none" strokeWidth="6" stroke="#167df2" />
      <path d="M10 44H21L40 20H53" fill="none" strokeWidth="6" stroke="#ff7c0a" />
      <path d="M46 14L54 20L46 26M46 38L54 44L46 50" fill="none" strokeWidth="5" />
    </>
  ),
  download: (
    <>
      <path d="M32 10V39M20 28L32 41L44 28" fill="none" strokeWidth="6.5" stroke="#167df2" />
      <path d="M12 46V52H52V46" fill="none" strokeWidth="6" stroke="#ff8f00" />
    </>
  ),
  upload: (
    <>
      <path d="M32 41V12M20 24L32 11L44 24" fill="none" strokeWidth="6.5" stroke="#2e9e44" />
      <path d="M12 46V52H52V46" fill="none" strokeWidth="6" stroke="#ff8f00" />
    </>
  ),
  shield: (
    <>
      <path d="M32 7L52 15V31C52 44 43 52 32 57C21 52 12 44 12 31V15Z" fill="#2cc8ff" />
      <path d="M23 32L30 39L43 24" fill="none" stroke={shine} strokeWidth="6" />
    </>
  ),
}

export function Icon({ name, dim = false }: { name: IconName; dim?: boolean }) {
  return (
    <svg
      className={'sticker icon-' + name + (dim ? ' dim' : '')}
      viewBox="0 0 64 64"
      aria-hidden="true"
      stroke={ink}
      strokeWidth="3.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {motifs[name]}
      {['eye', 'hand', 'melon'].includes(name) && (
        <g
          transform="translate(44 -8)"
          stroke={name === 'melon' ? shine : ink}
          strokeWidth="2.3"
          fill={name === 'melon' ? '#ff5324' : '#ffb30c'}
        >
          <path d="M3 13L0 2Q1 -1 8 0L7 12Z" />
          <path d="M11 14L17 4Q20 3 23 10L13 17Z" />
        </g>
      )}
    </svg>
  )
}
