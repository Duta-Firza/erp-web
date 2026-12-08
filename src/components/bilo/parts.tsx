import type { ReactNode } from 'react'
import { useBiloPaint } from './defs'
import { BILO_COLORS as C, SPROUT_GREEN } from './palette'

/*
 * BILO's shared SVG parts (BRD-01, ADR 0014). Every pose is drawn on a 240 × 240 canvas from these
 * parts, so the proportions stay the same everywhere: the head is about 55% of BILO's height. The
 * figure stands centred on x = 120 with its feet on y ≈ 225.
 */

// ---------------------------------------------------------------------------------------------
// Head
// ---------------------------------------------------------------------------------------------

const HELMET =
  'M120 30C160.5 30 186.5 48.5 187.5 84C188.5 118.5 164 140 120 140C76 140 51.5 118.5 52.5 84C53.5 48.5 79.5 30 120 30Z'
const VISOR =
  'M120 52C151.5 52 170 60.5 171 86C172 111.5 152 124 120 124C88 124 68 111.5 69 86C70 60.5 88.5 52 120 52Z'

/** The two-leaf sprout. Its stem starts under the top of the helmet. */
function Sprout() {
  const paint = useBiloPaint()
  return (
    <g>
      <path
        d="M120 36C120 29 120.8 22.5 123 16.5"
        fill="none"
        stroke={SPROUT_GREEN.deep}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M121.5 22C116.5 13 106 10 96.5 13.5C100.5 23.5 112 27 121.5 22Z"
        fill={paint('sprout')}
      />
      <path d="M123 18C125 6 137.5-1 153.5 2.5C152 15 139.5 23.5 123 18Z" fill={paint('sprout')} />
      <path
        d="M126 15.5C132.5 10 140 6.5 148 5"
        fill="none"
        stroke={SPROUT_GREEN.light}
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.8"
      />
      <path
        d="M118.5 20C113.5 16.5 107.5 15 101.5 15.5"
        fill="none"
        stroke={SPROUT_GREEN.light}
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.7"
      />
    </g>
  )
}

/** A headphone-like ear disc: a navy rim around a cyan face. `side` is -1 (left) or 1 (right). */
function Ear({ side }: { side: -1 | 1 }) {
  const paint = useBiloPaint()
  const cx = 120 + side * 67
  return (
    <g>
      <ellipse cx={cx} cy="88" rx="14.5" ry="22.5" fill={paint('navy')} />
      <ellipse cx={cx + side * 3.2} cy="88" rx="9.2" ry="16.5" fill={paint('cyan')} />
      <ellipse cx={cx + side * 1.6} cy="79.5" rx="2.8" ry="6" fill={C.white} opacity="0.55" />
    </g>
  )
}

type EyeKind = 'ring' | 'ringUp' | 'happy' | 'closed' | 'droopy' | 'sleepy' | 'focused' | 'wide'
type MouthKind = 'grin' | 'smile' | 'softSmile' | 'o' | 'frown' | 'hmm' | 'flat'
type BrowKind = 'sad' | 'raised' | 'none'

export type BiloExpression =
  | 'wink'
  | 'happy'
  | 'curious'
  | 'thinking'
  | 'bright'
  | 'apologetic'
  | 'sleepy'
  | 'focused'
  | 'calm'
  | 'smile'

const expressions: Record<
  BiloExpression,
  { left: EyeKind; right: EyeKind; mouth: MouthKind; brows: BrowKind }
> = {
  wink: { left: 'ring', right: 'happy', mouth: 'grin', brows: 'none' },
  happy: { left: 'happy', right: 'happy', mouth: 'grin', brows: 'none' },
  curious: { left: 'ring', right: 'ring', mouth: 'o', brows: 'raised' },
  thinking: { left: 'ringUp', right: 'ringUp', mouth: 'hmm', brows: 'raised' },
  bright: { left: 'wide', right: 'wide', mouth: 'smile', brows: 'none' },
  apologetic: { left: 'droopy', right: 'droopy', mouth: 'frown', brows: 'sad' },
  sleepy: { left: 'sleepy', right: 'sleepy', mouth: 'o', brows: 'none' },
  focused: { left: 'focused', right: 'focused', mouth: 'softSmile', brows: 'none' },
  calm: { left: 'closed', right: 'closed', mouth: 'softSmile', brows: 'none' },
  smile: { left: 'happy', right: 'happy', mouth: 'smile', brows: 'none' },
}

const EYE_Y = 86
const EYE_X = { left: 101, right: 139 } as const

/** `glow` widens every line (and outlines the filled shapes) for the soft screen glow layer. */
function Eye({ kind, x, glow }: { kind: EyeKind; x: number; glow: number }) {
  const y = EYE_Y
  const w = (base: number) => base + glow
  const filled = glow ? { strokeWidth: glow } : { stroke: 'none' }
  switch (kind) {
    case 'ring':
      return <ellipse cx={x} cy={y} rx="6.8" ry="8.6" fill="none" strokeWidth={w(4.6)} />
    case 'ringUp':
      return <ellipse cx={x} cy={y - 3} rx="6.6" ry="8.2" fill="none" strokeWidth={w(4.6)} />
    case 'wide':
      return (
        <g>
          <ellipse cx={x} cy={y} rx="7.2" ry="9" fill="none" strokeWidth={w(4.6)} />
          <circle cx={x + 1.8} cy={y - 2.2} r="2.2" {...filled} />
        </g>
      )
    case 'happy':
      return (
        <path
          d={`M${x - 8.5} ${y + 3.5}Q${x} ${y - 9.5} ${x + 8.5} ${y + 3.5}`}
          fill="none"
          strokeWidth={w(4.8)}
        />
      )
    case 'closed':
      return (
        <path
          d={`M${x - 8} ${y - 1}Q${x} ${y + 8} ${x + 8} ${y - 1}`}
          fill="none"
          strokeWidth={w(4.6)}
        />
      )
    case 'droopy':
      return (
        <path
          d={`M${x - 7.5} ${y + 1}Q${x} ${y + 7} ${x + 7.5} ${y + 1}`}
          fill="none"
          strokeWidth={w(4.4)}
        />
      )
    case 'sleepy':
      return (
        <path
          d={`M${x - 8} ${y + 2}Q${x} ${y + 5.5} ${x + 8} ${y + 2}`}
          fill="none"
          strokeWidth={w(4.2)}
        />
      )
    case 'focused':
      return (
        <path
          d={`M${x - 7.5} ${y - 3.5}H${x + 7.5}A7.5 8.5 0 0 1 ${x - 7.5} ${y - 3.5}Z`}
          {...filled}
        />
      )
  }
}

function Mouth({ kind, glow }: { kind: MouthKind; glow: number }) {
  const w = (base: number) => base + glow
  switch (kind) {
    case 'grin':
      return (
        <path
          d="M107 99H133C133 108 127.5 114.5 120 114.5C112.5 114.5 107 108 107 99Z"
          {...(glow ? { strokeWidth: glow } : { stroke: 'none' })}
        />
      )
    case 'smile':
      return <path d="M109 101Q120 111.5 131 101" fill="none" strokeWidth={w(4.6)} />
    case 'softSmile':
      return <path d="M112 103Q120 109 128 103" fill="none" strokeWidth={w(4.2)} />
    case 'o':
      return <ellipse cx="120" cy="106" rx="3.8" ry="4.4" fill="none" strokeWidth={w(3.8)} />
    case 'frown':
      return <path d="M112.5 109Q120 102.5 127.5 109" fill="none" strokeWidth={w(4.2)} />
    case 'hmm':
      return <path d="M112 106.5Q116.5 103.5 120.5 105.5T129 104" fill="none" strokeWidth={w(4)} />
    case 'flat':
      return <path d="M113 105H127" fill="none" strokeWidth={w(4)} />
  }
}

function Brows({ kind, glow }: { kind: BrowKind; glow: number }) {
  switch (kind) {
    case 'sad':
      return (
        <g fill="none" strokeWidth={3.6 + glow}>
          <path d="M92 76.5L107 71" />
          <path d="M133 71L148 76.5" />
        </g>
      )
    case 'raised':
      return <path d="M132 69.5Q139.5 64.5 147 69.5" fill="none" strokeWidth={3.6 + glow} />
    case 'none':
      return null
  }
}

interface FaceShapesProps {
  expression: BiloExpression
  glow: number
  blink?: boolean
}

function FaceShapes({ expression, glow, blink }: FaceShapesProps) {
  const face = expressions[expression]
  return (
    <>
      <g
        className={
          blink
            ? 'origin-center motion-safe:animate-bilo-blink [transform-box:fill-box]'
            : undefined
        }
      >
        <Eye kind={face.left} x={EYE_X.left} glow={glow} />
        <Eye kind={face.right} x={EYE_X.right} glow={glow} />
      </g>
      <Brows kind={face.brows} glow={glow} />
      <Mouth kind={face.mouth} glow={glow} />
    </>
  )
}

/** The face on the visor: white shapes over a soft cyan screen glow. */
function Face({ expression, blink }: { expression: BiloExpression; blink?: boolean }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <g stroke={C.cyanLight} fill={C.cyanLight} opacity="0.32">
        <FaceShapes expression={expression} glow={3.4} blink={blink} />
      </g>
      <g stroke={C.white} fill={C.white}>
        <FaceShapes expression={expression} glow={0} blink={blink} />
      </g>
      {expressions[expression].mouth === 'grin' && (
        <path
          d="M113.5 110.5C116.5 107.8 123.5 107.8 126.5 110.5C124.5 113 122.5 114.5 120 114.5C117.5 114.5 115.5 113 113.5 110.5Z"
          fill={C.cyanLight}
        />
      )}
    </g>
  )
}

interface HeadProps {
  expression: BiloExpression
  /** Degrees, around the neck. */
  tilt?: number
  blink?: boolean
}

/** Helmet, visor with glare, face, ears and sprout. */
export function Head({ expression, tilt = 0, blink }: HeadProps) {
  const paint = useBiloPaint()
  return (
    <g transform={tilt ? `rotate(${tilt} 120 136)` : undefined}>
      <Sprout />
      <ellipse cx="120" cy="33" rx="7" ry="3.2" fill={C.silver} />
      <path d={HELMET} fill={paint('helmet')} />
      {/* Soft highlight on the dome. */}
      <ellipse cx="92" cy="46" rx="20" ry="9" transform="rotate(-24 92 46)" fill={paint('shine')} />
      <Ear side={-1} />
      <Ear side={1} />
      {/* The groove around the visor, deeper at the chin. */}
      <path
        d={VISOR}
        fill={paint('bezel')}
        transform="translate(120 90) scale(1.075) translate(-120 -87.5)"
      />
      <path d={VISOR} fill={paint('visor')} />
      {/* Glare. */}
      <path
        d="M80 76C82.5 66 91 59.5 104 58"
        fill="none"
        stroke={C.white}
        strokeWidth="4.2"
        strokeLinecap="round"
        opacity="0.42"
      />
      <circle cx="78.6" cy="83.5" r="2.1" fill={C.white} opacity="0.35" />
      <ellipse cx="128" cy="62" rx="26" ry="5" fill={C.white} opacity="0.06" />
      <Face expression={expression} blink={blink} />
    </g>
  )
}

// ---------------------------------------------------------------------------------------------
// Body
// ---------------------------------------------------------------------------------------------

/** A thin light edge on the navy hips and legs in the dark theme only (none in the light theme). */
const DARK_RIM = { className: 'stroke-none dark:stroke-white/25', strokeWidth: 1.5 }

const TORSO =
  'M96 130H144C151 130 154.5 134 155.5 140L158.5 176C159.5 185 154 190 145.5 190H94.5C86 190 80.5 185 81.5 176L84.5 140C85.5 134 89 130 96 130Z'

/** A bold, rounded "B", centred on (0, 0), 28 units tall. */
const LETTER_B =
  'M-11-14H1.5C8.5-14 12.5-10.6 12.5-5.6C12.5-2.6 10.9-.5 8.4.5C11.9 1.5 14.5 4.3 14.5 8C14.5 11.8 11.3 14 4 14H-11C-12.6 14-13.5 13-13.5 11.5V-11.5C-13.5-13-12.6-14-11-14ZM-5.5-8.5V-2.6H.8C3.9-2.6 5.6-3.8 5.6-5.6C5.6-7.4 3.9-8.5.8-8.5ZM-5.5 2.6V8.6H1.8C5.4 8.6 7.4 7.4 7.4 5.6C7.4 3.8 5.4 2.6 1.8 2.6Z'

/** The white body with the coral B, and the navy hips. */
export function Torso() {
  const paint = useBiloPaint()
  return (
    <g>
      <path
        d="M86 182H154V194C154 200.5 149 205 142.5 205H97.5C91 205 86 200.5 86 194Z"
        fill={paint('navy')}
        {...DARK_RIM}
      />
      <path d={TORSO} fill={paint('body')} />
      {/* The head's soft shadow on the body. */}
      <ellipse cx="120" cy="139" rx="36" ry="7" fill={C.navy} opacity="0.12" />
      <ellipse cx="97" cy="153" rx="6" ry="12" fill={paint('shine')} opacity="0.8" />
      <g transform="translate(121 161) scale(0.9)">
        <path d={LETTER_B} fill={C.coralDeep} fillRule="evenodd" transform="translate(0 1.6)" />
        <path d={LETTER_B} fill={paint('coral')} fillRule="evenodd" />
      </g>
    </g>
  )
}

/** Navy legs and white shoes, standing. */
export function StandingLegs() {
  const paint = useBiloPaint()
  const leg = (side: -1 | 1) => {
    const cx = 120 + side * 17.5
    return (
      <g key={side}>
        <rect
          x={120 + side * 14 - 8.5}
          y="194"
          width="17"
          height="20"
          rx="8.5"
          fill={paint('navy')}
          {...DARK_RIM}
        />
        <path
          d={`M${cx - 16.5} 221C${cx - 16.5} 210 ${cx - 9.5} 203.5 ${cx} 203.5C${cx + 9.5} 203.5 ${cx + 16.5} 210 ${cx + 16.5} 221C${cx + 16.5} 223.6 ${cx + 15} 225 ${cx + 12.5} 225H${cx - 12.5}C${cx - 15} 225 ${cx - 16.5} 223.6 ${cx - 16.5} 221Z`}
          fill={paint('white')}
        />
        <path
          d={`M${cx - 15.6} 221.8H${cx + 15.6}`}
          stroke={C.silver}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <ellipse cx={cx - side * 4} cy="210" rx="5.5" ry="3" fill={paint('shine')} />
      </g>
    )
  }
  return (
    <g>
      {leg(-1)}
      {leg(1)}
    </g>
  )
}

/**
 * Legs pointing forwards with the soles towards the viewer: BILO sits on the ground. Drawn in
 * BILO's frame (the sitting figure is lowered by 12), in front of the hips.
 */
export function SittingLegs() {
  const paint = useBiloPaint()
  const leg = (side: -1 | 1) => {
    const x = (value: number) => 120 + side * value
    const cx = x(39)
    return (
      <g key={side}>
        <rect
          x={x(15) - 9}
          y="190"
          width="18"
          height="26"
          rx="9"
          transform={`rotate(${side * -56} ${x(15)} 192)`}
          fill={paint('navy')}
          {...DARK_RIM}
        />
        {/* The shoe seen from the front: a white rim around a navy sole with a heel and tread. */}
        <g transform={`rotate(${side * -14} ${cx} 207)`}>
          <rect x={cx - 14} y="190.5" width="28" height="32" rx="13" fill={paint('white')} />
          <path
            d={`M${cx} 195C${cx + 6} 195 ${cx + 9.5} 199 ${cx + 9.5} 204.5V209C${cx + 9.5} 214.5 ${cx + 6} 218.5 ${cx} 218.5C${cx - 6} 218.5 ${cx - 9.5} 214.5 ${cx - 9.5} 209V204.5C${cx - 9.5} 199 ${cx - 6} 195 ${cx} 195Z`}
            fill={paint('navy')}
          />
          <path
            d={`M${cx - 9.5} 209.5H${cx + 9.5}`}
            stroke={C.white}
            strokeWidth="1.6"
            opacity="0.55"
          />
          <g stroke={C.silver} strokeWidth="2" strokeLinecap="round">
            <path d={`M${cx - 4} 200.5H${cx + 4}`} />
            <path d={`M${cx - 5} 204.5H${cx + 5}`} />
            <path d={`M${cx - 3.5} 214H${cx + 3.5}`} />
          </g>
        </g>
      </g>
    )
  }
  return (
    <g>
      {leg(-1)}
      {leg(1)}
    </g>
  )
}

/** The soft ground shadow. Darker in the dark theme, so it still reads on a dark surface. */
export function GroundShadow({ cy = 227, rx = 46 }: { cy?: number; rx?: number }) {
  return (
    <ellipse cx="120" cy={cy} rx={rx} ry="5.5" className="fill-[#0a1d47]/14 dark:fill-black/45" />
  )
}

// ---------------------------------------------------------------------------------------------
// Arms and hands
// ---------------------------------------------------------------------------------------------

export type HandKind = 'mitten' | 'open' | 'grip' | 'none'

interface ArmProps {
  /** The shoulder. */
  x: number
  y: number
  /** Degrees. 0 points straight down; positive turns towards the viewer's left. */
  angle: number
  /** Extra degrees at the elbow. */
  bend?: number
  upper?: number
  fore?: number
  hand?: HandKind
  /** Which side of the body the arm belongs to (puts the thumb on the inside). */
  side: -1 | 1
  /** Drawn in the hand's frame (for props the hand holds). */
  children?: ReactNode
}

/** A cyan sleeve in two segments and a white mitten hand. */
export function Arm({
  x,
  y,
  angle,
  bend = 0,
  upper = 24,
  fore = 24,
  hand = 'mitten',
  side,
  children,
}: ArmProps) {
  const paint = useBiloPaint()
  const thumb = -side
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <rect x="-8.5" y="-8.5" width="17" height={upper + 17} rx="8.5" fill={paint('cyan')} />
      <g transform={`translate(0 ${upper}) rotate(${bend})`}>
        <rect x="-8.5" y="-8.5" width="17" height={fore + 12} rx="8.5" fill={paint('cyan')} />
        <rect x="-8.9" y={fore - 1.5} width="17.8" height="5" rx="2.5" fill={C.cyanDeep} />
        <g transform={`translate(0 ${fore + 8.5})`}>
          {children}
          <Hand kind={hand} thumb={thumb} />
        </g>
      </g>
    </g>
  )
}

/** A hand on its own, for a grip drawn in front of a prop. */
export function HandAt({
  x,
  y,
  rotate = 0,
  kind = 'grip',
  side,
}: {
  x: number
  y: number
  rotate?: number
  kind?: HandKind
  side: -1 | 1
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <Hand kind={kind} thumb={-side} />
    </g>
  )
}

function Hand({ kind, thumb }: { kind: HandKind; thumb: number }) {
  const paint = useBiloPaint()
  switch (kind) {
    case 'none':
      return null
    case 'open':
      return (
        <g>
          <ellipse
            cx={thumb * 9.5}
            cy="-1"
            rx="4.4"
            ry="7"
            transform={`rotate(${thumb * -38} ${thumb * 9.5} -1)`}
            fill={paint('white')}
          />
          <ellipse cx="0" cy="3" rx="11.5" ry="13" fill={paint('white')} />
          <path
            d="M-4.5 11.5V7M0.5 12.8V7.8M5 11.5V7.5"
            stroke={C.silver}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
      )
    case 'grip':
      return (
        <g>
          <circle cx="0" cy="0" r="10.5" fill={paint('white')} />
          <path
            d={`M${thumb * -6.5} 3Q0 7 ${thumb * 6.5} 3`}
            fill="none"
            stroke={C.silver}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
      )
    case 'mitten':
      return (
        <g>
          <ellipse
            cx={thumb * 8.2}
            cy="-3"
            rx="4.2"
            ry="6"
            transform={`rotate(${thumb * -25} ${thumb * 8.2} -3)`}
            fill={paint('white')}
          />
          <circle cx="0" cy="0" r="10.5" fill={paint('white')} />
        </g>
      )
  }
}

// ---------------------------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------------------------

/** Three short orange strokes and a small star: a "hello" burst. */
export function Sparkles({
  x,
  y,
  rotate = 0,
  size = 1,
}: {
  x: number
  y: number
  rotate?: number
  size?: number
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${size})`}>
      <g stroke={C.orange} strokeWidth="5" strokeLinecap="round">
        <path d="M0-14V-24" />
        <path d="M-12-8L-19.5-14.5" />
        <path d="M12-8L19.5-14.5" />
      </g>
    </g>
  )
}

/** A four-pointed sparkle. */
export function Star({
  x,
  y,
  size = 1,
  color = C.orange,
}: {
  x: number
  y: number
  size?: number
  color?: string
}) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${size})`}
      d="M0-9C1.2-3 3-1.2 9 0C3 1.2 1.2 3 0 9C-1.2 3-3 1.2-9 0C-3-1.2-1.2-3 0-9Z"
      fill={color}
    />
  )
}

/** Confetti in orange, cyan and navy (never every brand colour at once). */
export function Confetti() {
  const pieces: Array<[number, number, number, string, 'rect' | 'dot']> = [
    [34, 58, 25, C.orange, 'rect'],
    [56, 30, -20, C.cyan, 'rect'],
    [186, 26, 30, C.orange, 'rect'],
    [212, 60, -15, C.cyan, 'rect'],
    [24, 104, 0, C.cyan, 'dot'],
    [218, 108, 0, C.orange, 'dot'],
    [78, 14, 0, C.orange, 'dot'],
    [168, 10, 0, C.cyan, 'dot'],
    [204, 150, 40, C.orange, 'rect'],
    [34, 152, -35, C.cyan, 'rect'],
  ]
  return (
    <g>
      {pieces.map(([x, y, rotate, color, shape]) =>
        shape === 'rect' ? (
          <rect
            key={`${x}-${y}`}
            x={x - 3}
            y={y - 6}
            width="6"
            height="12"
            rx="2"
            fill={color}
            transform={`rotate(${rotate} ${x} ${y})`}
          />
        ) : (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="3.6" fill={color} />
        ),
      )}
      <path
        d="M196 86C202 80 208 88 214 82"
        fill="none"
        stroke={C.orange}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M26 82C32 76 38 84 44 78"
        fill="none"
        stroke={C.cyan}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
    </g>
  )
}

/** An orange bell with a notification dot, centred on (0, 0). */
export function Bell() {
  const paint = useBiloPaint()
  return (
    <g>
      <circle cx="0" cy="-19" r="4" fill={C.orangeDeep} />
      <circle cx="0" cy="19" r="5.5" fill={C.orangeDeep} />
      <path
        d="M-16 7C-16-7-11.5-17 0-17C11.5-17 16-7 16 7L20.5 12.5C22 14.5 20.8 17 18.3 17H-18.3C-20.8 17-22 14.5-20.5 12.5Z"
        fill={paint('orange')}
      />
      <path
        d="M-9.5 4C-9.5-4-7-10 -1.5-11.5"
        fill="none"
        stroke={C.white}
        strokeWidth="3.4"
        strokeLinecap="round"
        opacity="0.6"
      />
      <circle cx="14" cy="-13" r="7" fill={C.cyan} stroke={C.white} strokeWidth="3" />
    </g>
  )
}

/** Short arcs either side of something that rings or shines. */
export function RingLines({ x, y, color = C.orange }: { x: number; y: number; color?: string }) {
  return (
    <g
      transform={`translate(${x} ${y})`}
      fill="none"
      stroke={color}
      strokeWidth="3.6"
      strokeLinecap="round"
    >
      <path d="M-30-12Q-35-2-30 8" />
      <path d="M30-12Q35-2 30 8" />
    </g>
  )
}

/** An empty clipboard, centred on (0, 0). */
export function Clipboard() {
  const paint = useBiloPaint()
  return (
    <g>
      <rect x="-21" y="-27" width="42" height="54" rx="7" fill={paint('navy')} />
      <rect x="-16.5" y="-20.5" width="33" height="43" rx="4" fill={C.white} />
      <rect x="-9" y="-31" width="18" height="10" rx="4" fill={paint('silver')} />
      <g stroke={C.silverLight} strokeWidth="3.2" strokeLinecap="round">
        <path d="M-10-9H10" />
        <path d="M-10 0H10" />
        <path d="M-10 9H3" />
      </g>
    </g>
  )
}

/** A white speech bubble with a navy question mark. Reads in both themes. */
export function QuestionBubble({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M-15-17H15C19.4-17 23-13.4 23-9V9C23 13.4 19.4 17 15 17H-4L-13 25V17H-15C-19.4 17-23 13.4-23 9V-9C-23-13.4-19.4-17-15-17Z"
        fill={C.white}
        stroke={C.silver}
        strokeWidth="2"
      />
      <path
        d="M-6-4.5C-6-9 -3-11.5 0.5-11.5C4.5-11.5 7-9 7-5.5C7-1.5 2.5-0.5 1 2.5V4"
        fill="none"
        stroke={C.navy}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="1" cy="10.5" r="2.7" fill={C.navy} />
    </g>
  )
}

/** A glowing orange lightbulb with rays, centred on (0, 0). */
export function Lightbulb({ x, y }: { x: number; y: number }) {
  const paint = useBiloPaint()
  return (
    <g transform={`translate(${x} ${y})`}>
      <g stroke={C.orange} strokeWidth="3.6" strokeLinecap="round">
        <path d="M0-30V-36" />
        <path d="M-21-21L-25.5-25.5" />
        <path d="M21-21L25.5-25.5" />
        <path d="M-29-2H-35" />
        <path d="M29-2H35" />
      </g>
      <circle cx="0" cy="-4" r="22" fill={C.orange} opacity="0.18" />
      <path
        d="M0-21C9.4-21 16-14.2 16-5.5C16 0.5 12.8 4.6 9.5 8C8 9.6 7.5 11.2 7.5 13H-7.5C-7.5 11.2-8 9.6-9.5 8C-12.8 4.6-16 0.5-16-5.5C-16-14.2-9.4-21 0-21Z"
        fill={paint('orange')}
      />
      <path
        d="M-8-9C-7-13.5-4-16-0.5-16.5"
        fill="none"
        stroke={C.white}
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.75"
      />
      <rect x="-8.5" y="13" width="17" height="11" rx="3.5" fill={paint('silver')} />
      <path d="M-8 17.5H8M-7 21H7" stroke={C.silverDeep} strokeWidth="1.6" />
    </g>
  )
}

/** A navy mug with a cyan band and silver steam, centred on (0, 0). */
export function Mug() {
  const paint = useBiloPaint()
  return (
    <g>
      <g fill="none" stroke={C.silver} strokeWidth="3.2" strokeLinecap="round" opacity="0.9">
        <path d="M-5-17C-9-21-1-25-5-30" />
        <path d="M5-17C1-21 9-25 5-30" />
      </g>
      <path
        d="M13-4H16.5C21.5-4 24.5-0.5 24.5 4C24.5 8.5 21.5 12 16.5 12H13"
        fill="none"
        stroke={C.navy}
        strokeWidth="4.5"
      />
      <path d="M-14-12H14V10C14 15 10.5 18 6 18H-6C-10.5 18-14 15-14 10Z" fill={paint('navy')} />
      <ellipse cx="0" cy="-12" rx="14" ry="3.5" fill="#0B2152" />
      <rect x="-14" y="0" width="28" height="5" fill={C.cyan} />
      <path d="M-9-6V8" stroke={C.white} strokeWidth="2.6" strokeLinecap="round" opacity="0.3" />
    </g>
  )
}

/** A coral alert badge with an exclamation mark. Used only in the `error` pose. */
export function AlertBadge({ x, y }: { x: number; y: number }) {
  const paint = useBiloPaint()
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="16" fill={paint('coral')} stroke={C.white} strokeWidth="3" />
      <rect x="-2.6" y="-9.5" width="5.2" height="12" rx="2.6" fill={C.white} />
      <circle cx="0" cy="7.5" r="2.9" fill={C.white} />
    </g>
  )
}

/** A cyan sweat drop. */
export function SweatDrop({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M0-11C4 -5 7-1.5 7 3C7 7 3.9 10 0 10C-3.9 10-7 7-7 3C-7-1.5-4-5 0-11Z"
        fill={C.cyan}
      />
      <ellipse cx="-2.4" cy="3" rx="1.6" ry="2.8" fill={C.white} opacity="0.65" />
    </g>
  )
}

/** A white sign with a navy "no wifi" symbol. Reads in both themes. */
export function WifiOffSign({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="21" fill={C.white} stroke={C.silver} strokeWidth="2" />
      <g fill="none" stroke={C.navy} strokeWidth="3.6" strokeLinecap="round">
        <path d="M-12.5-2.5C-5.5-9 5.5-9 12.5-2.5" />
        <path d="M-7 3C-3 -0.5 3-0.5 7 3" />
      </g>
      <circle cx="0" cy="9" r="2.8" fill={C.navy} />
      <path d="M-11-12L11 12" stroke={C.white} strokeWidth="7" strokeLinecap="round" />
      <path d="M-11-12L11 12" stroke={C.cyanDeep} strokeWidth="3.6" strokeLinecap="round" />
    </g>
  )
}

/** "z z": BILO is asleep. */
export function Zzz({ x, y }: { x: number; y: number }) {
  return (
    <g
      transform={`translate(${x} ${y})`}
      fill="none"
      stroke={C.cyan}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M0 0H10L0 11H10" strokeWidth="3.6" />
      <path d="M16-16H23L16-8H23" strokeWidth="3" />
    </g>
  )
}

/** A navy shield with a white lock, centred on (0, 0). */
export function Shield() {
  const paint = useBiloPaint()
  return (
    <g>
      <path
        d="M0-28L23-19.5V-2C23 12.5 13.5 23.5 0 29C-13.5 23.5-23 12.5-23-2V-19.5Z"
        fill={paint('navy')}
        stroke={C.white}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M0-21.5L17-15V-2C17 9 10 17.5 0 22C-10 17.5-17 9-17-2V-15Z"
        fill="none"
        stroke={C.cyan}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M-5.5-4V-7.5C-5.5-11 -3-13.5 0-13.5C3-13.5 5.5-11 5.5-7.5V-4"
        fill="none"
        stroke={C.white}
        strokeWidth="3.2"
      />
      <rect x="-9" y="-4.5" width="18" height="14.5" rx="3" fill={C.white} />
      <circle cx="0" cy="1.5" r="2.3" fill={C.navy} />
      <path d="M0 2.5V6" stroke={C.navy} strokeWidth="2.2" strokeLinecap="round" />
    </g>
  )
}

/**
 * A magnifying glass with its handle pointing down, the lens centred on (0, 0). `lens` is drawn
 * inside the glass (for example a magnified eye).
 */
export function MagnifyingGlass({ lens }: { lens?: ReactNode }) {
  const paint = useBiloPaint()
  return (
    <g>
      <rect
        x="-5.5"
        y="20"
        width="11"
        height="28"
        rx="5.5"
        fill={paint('navy')}
        stroke={C.silverLight}
        strokeWidth="2"
      />
      <rect x="-6.5" y="18" width="13" height="8" rx="3" fill={paint('silver')} />
      <circle r="21" fill={lens ? paint('visor') : paint('glass')} />
      {lens}
      <circle r="21" fill={C.cyanLight} opacity="0.16" />
      <circle r="21" fill="none" stroke={paint('silver')} strokeWidth="6.5" />
      <circle r="24.2" fill="none" stroke={C.silverDeep} strokeWidth="1" opacity="0.5" />
      <path
        d="M-12-4C-11-10.5-5.5-14.5 0.5-14.5"
        fill="none"
        stroke={C.white}
        strokeWidth="3.6"
        strokeLinecap="round"
        opacity="0.85"
      />
    </g>
  )
}

/** A magnified ring eye, for inside the magnifying glass. */
export function BigEye() {
  return (
    <g strokeLinecap="round">
      <ellipse rx="9.5" ry="12" fill="none" stroke={C.cyanLight} strokeWidth="10" opacity="0.32" />
      <ellipse rx="9.5" ry="12" fill="none" stroke={C.white} strokeWidth="6.4" />
    </g>
  )
}
