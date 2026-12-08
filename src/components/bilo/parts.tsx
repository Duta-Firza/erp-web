import type { ReactNode } from 'react'
import { useBiloDetail, useBiloPaint } from './defs'
import { type Point, type Tube, tube } from './geometry'
import { BILO_COLORS as C, SPROUT_GREEN } from './palette'

/*
 * BILO's shared SVG parts (BRD-01, ADR 0014), drawn as soft, glossy toy volumes under one light:
 * a key light from the top left, cool navy shadows on the lower right, a faint cyan bounce on the
 * lower-right edges and speculars on the upper left. Every pose sits on a 240 × 240 canvas; the
 * figure stands centred on x = 120 with its feet on y ≈ 226, and the head is about 55% of its height.
 */

const SHADOW = '#0A1E4A'
const BOUNCE = '#A6ECFF'

// ---------------------------------------------------------------------------------------------
// Head
// ---------------------------------------------------------------------------------------------

export const HELMET =
  'M120 28C158.5 28 186.5 46 188 82C189.5 116.5 166 141 120 141C74 141 50.5 116.5 52 82C53.5 46 81.5 28 120 28Z'
/** The visor sits a touch right of centre: BILO is turned very slightly towards the viewer's right. */
const VISOR =
  'M122 52C153.5 52 172 60.5 173 86C174 111.5 154 124 122 124C90 124 70 111.5 71 86C72 60.5 90.5 52 122 52Z'

function Sprout() {
  const paint = useBiloPaint()
  return (
    <g>
      <path
        d="M120 32C119.5 25.5 120.5 20 123.5 15"
        fill="none"
        stroke={SPROUT_GREEN.deep}
        strokeWidth="4.4"
        strokeLinecap="round"
      />
      <path
        d="M118.9 29C118.8 25 119.4 21 121.4 17.6"
        fill="none"
        stroke={SPROUT_GREEN.light}
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.8"
      />
      <path
        d="M121.5 22C116.5 13 106 10 96.5 13.5C100.5 23.5 112 27 121.5 22Z"
        fill={paint('sprout')}
      />
      <path
        d="M123.5 18C125.5 7 137 0.8 152 3.8C150.5 15 139 22.5 123.5 18Z"
        fill={paint('sprout')}
      />
      {/* The underside of the big leaf turns away from the light. */}
      <path
        d="M123.5 18C135 21.5 147 15 152 3.8C150 14.5 139.5 22 123.5 18Z"
        fill={SPROUT_GREEN.deep}
        opacity="0.55"
      />
      <path
        d="M126 15.6C132.5 10.6 140 7.4 147.5 5.8M118.5 20C113.5 16.5 107.5 15 101.5 15.5"
        fill="none"
        stroke={SPROUT_GREEN.light}
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.85"
      />
      <ellipse
        cx="134"
        cy="9.5"
        rx="5"
        ry="1.7"
        transform="rotate(-24 134 9.5)"
        fill={C.white}
        opacity="0.5"
      />
    </g>
  )
}

/** A headphone cup: a navy rim with a bevel, a cyan face, and the cup's depth towards the head. */
function Ear({ side }: { side: -1 | 1 }) {
  const paint = useBiloPaint()
  const cx = 120 + side * 67
  const face = cx + side * 2.5
  return (
    <g>
      <ellipse cx={cx - side * 3} cy="89.5" rx="13" ry="22" fill="#091A40" />
      <ellipse cx={cx + side * 1.2} cy="88" rx="13.2" ry="22.4" fill={paint('navyBall')} />
      <path
        d={`M${cx + side * 1.2 - 12.4} 82A13.2 22.4 0 0 1 ${cx + side * 1.2 - 3} 66.2`}
        fill="none"
        stroke="#7398DB"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.85"
      />
      <ellipse cx={face} cy="88" rx="8.6" ry="16" fill={paint('cyanBall')} />
      {side === 1 && <ellipse cx={face} cy="88" rx="8.6" ry="16" fill={SHADOW} opacity="0.22" />}
      <ellipse cx={face - 2.6} cy="80" rx="2.4" ry="5" fill={C.white} opacity="0.75" />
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

/** `glow` widens every line (and outlines the filled shapes) for the glow layer. */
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
      return <path d="M92 76.5L107 71M133 71L148 76.5" fill="none" strokeWidth={3.6 + glow} />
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

/** The face glows on the visor: crisp white shapes over a faint, tight cyan glow. */
function Face({ expression, blink }: { expression: BiloExpression; blink?: boolean }) {
  const { filter } = useBiloDetail()
  const soft = filter('glow')
  return (
    <g strokeLinecap="round" strokeLinejoin="round" transform="translate(2 0)">
      <g stroke={C.cyanLight} fill={C.cyanLight} opacity={soft ? 0.55 : 0.18} filter={soft}>
        <FaceShapes expression={expression} glow={soft ? 1.2 : 2.2} blink={blink} />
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
  /** The neck ring under the helmet; off for the head-only mark. */
  neck?: boolean
}

/** The helmet, visor, face, ears and sprout. */
export function Head({ expression, tilt = 0, blink, neck = true }: HeadProps) {
  const paint = useBiloPaint()
  const { id } = useBiloDetail()
  const clip = id('helmet-clip')
  return (
    <g transform={tilt ? `rotate(${tilt} 120 136)` : undefined}>
      {/* The neck ring where the helmet sits on the body. */}
      {neck && <ellipse cx="121" cy="139.5" rx="29" ry="7" fill={paint('silver')} />}
      <Sprout />
      <path d={HELMET} fill={paint('plastic')} />
      <clipPath id={clip}>
        <path d={HELMET} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {/* Core shadow on the lower right, and the cyan bounce along that edge. */}
        <ellipse cx="170" cy="126" rx="58" ry="38" fill={paint('shade')} />
        <path d={HELMET} fill="none" stroke={paint('rim')} strokeWidth="6" />
      </g>
      {/* The socket the sprout grows from. */}
      <ellipse cx="120" cy="31" rx="7.5" ry="3.6" fill={paint('plastic')} />
      <ellipse cx="120" cy="30.2" rx="3.4" ry="1.4" fill="#8395B0" />
      {/* Specular: a soft bloom and a crisp glint on the upper left. */}
      <ellipse
        cx="88"
        cy="50"
        rx="26"
        ry="14"
        transform="rotate(-32 88 50)"
        fill={paint('shine')}
      />
      <ellipse
        cx="82"
        cy="53"
        rx="7.5"
        ry="3.4"
        transform="rotate(-38 82 53)"
        fill={C.white}
        opacity="0.95"
      />
      <Ear side={-1} />
      <Ear side={1} />
      {/* The visor sits in a recess; its glass is deep at the top and glossy. */}
      <path
        d={VISOR}
        transform="translate(122 90) scale(1.075) translate(-122 -87.5)"
        fill={paint('recess')}
      />
      <path d={VISOR} fill={paint('visor')} />
      <ellipse cx="122" cy="94" rx="34" ry="19" fill={paint('glow')} opacity="0.3" />
      <Face expression={expression} blink={blink} />
      <path
        d="M79 76C86 61 104 55.5 128 55.5C110 59.5 94 65 84.5 79Z"
        fill={C.white}
        opacity="0.13"
      />
      <path
        d="M81 74C84.5 65 93.5 59.5 106 58.5"
        fill="none"
        stroke={C.white}
        strokeWidth="3.4"
        strokeLinecap="round"
        opacity="0.6"
      />
      <circle cx="78.4" cy="82" r="2.1" fill={C.white} opacity="0.55" />
      <path d={VISOR} fill="none" stroke={paint('bevel')} strokeWidth="2.6" />
    </g>
  )
}

// ---------------------------------------------------------------------------------------------
// Body
// ---------------------------------------------------------------------------------------------

/** A pebble-shaped body, a little wider at the bottom. */
const TORSO =
  'M98 127C110 124.5 130 124.5 142 127C152.5 130 157 139.5 158.5 151C160.5 165 161.5 177 155.5 185.5C149.5 193 136 195 120 195C104 195 90.5 193 84.5 185.5C78.5 177 79.5 165 81.5 151C83 139.5 87.5 130 98 127Z'

const SHORTS =
  'M85 180H155C157.5 190 154 204 141 205.5C133 206.5 127 203 120 203C113 203 107 206.5 99 205.5C86 204 82.5 190 85 180Z'

/** A bold, rounded "B", centred on (0, 0), 28 units tall. */
const LETTER_B =
  'M-11-14H1.5C8.5-14 12.5-10.6 12.5-5.6C12.5-2.6 10.9-.5 8.4.5C11.9 1.5 14.5 4.3 14.5 8C14.5 11.8 11.3 14 4 14H-11C-12.6 14-13.5 13-13.5 11.5V-11.5C-13.5-13-12.6-14-11-14ZM-5.5-8.5V-2.6H.8C3.9-2.6 5.6-3.8 5.6-5.6C5.6-7.4 3.9-8.5.8-8.5ZM-5.5 2.6V8.6H1.8C5.4 8.6 7.4 7.4 7.4 5.6C7.4 3.8 5.4 2.6 1.8 2.6Z'

/** The navy shorts, flowing into the body through soft occlusion under its hem. */
export function Shorts() {
  const paint = useBiloPaint()
  return (
    <g>
      <path d={SHORTS} fill={paint('navyBall')} />
      <path
        d="M155.4 184C156.6 193 153 203.5 141.5 205.4"
        fill="none"
        stroke={BOUNCE}
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M120 197V202.5"
        stroke="#06143A"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.45"
      />
      <ellipse cx="120" cy="196" rx="44" ry="9" fill={paint('shade')} />
    </g>
  )
}

interface TorsoProps {
  /** Cast shadows that fall on the body (an arm in front of it), clipped to the body. */
  shadows?: ReactNode
}

/** The white body with the embossed coral B. The head casts a soft shadow under the chin. */
export function Torso({ shadows }: TorsoProps) {
  const paint = useBiloPaint()
  const { detail, filter, id } = useBiloDetail()
  const clip = id('torso-clip')
  return (
    <g>
      <path d={TORSO} fill={paint('plastic')} />
      <clipPath id={clip}>
        <path d={TORSO} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {/* The lit top plane, the core shadow and the bounce on the lower right. */}
        <ellipse cx="116" cy="129" rx="44" ry="11" fill={paint('shine')} />
        <ellipse cx="162" cy="178" rx="34" ry="42" fill={paint('shade')} />
        <path d={TORSO} fill="none" stroke={paint('rim')} strokeWidth="5" />
        <ellipse cx="120" cy="198" rx="50" ry="13" fill={paint('shade')} />
        <g filter={filter('soft')}>
          {detail === 'high' ? (
            <path d={HELMET} transform="translate(3 13)" fill={SHADOW} opacity="0.3" />
          ) : (
            <ellipse cx="123" cy="141" rx="36" ry="9" fill={paint('shade')} />
          )}
          {shadows}
        </g>
      </g>
      <ellipse cx="97" cy="153" rx="6" ry="12" fill={paint('shine')} opacity="0.85" />
      {/* The B is raised print: a soft drop shadow, a dark lower-right edge, a lit upper-left edge. */}
      <g transform="translate(123 163) scale(0.9)">
        <path
          d={LETTER_B}
          fill={SHADOW}
          fillRule="evenodd"
          opacity="0.16"
          transform="translate(1.6 2.4)"
        />
        <path d={LETTER_B} fill="#B8342E" fillRule="evenodd" transform="translate(0.9 1.1)" />
        <path d={LETTER_B} fill="#FFC1BC" fillRule="evenodd" transform="translate(-0.7 -0.7)" />
        <path d={LETTER_B} fill={paint('coral')} fillRule="evenodd" />
        <path
          d="M-10.5-11V-3"
          stroke={C.white}
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.55"
        />
      </g>
    </g>
  )
}

/** A chunky rounded shoe, foreshortened towards the viewer, with a toe cap glint and a sole edge. */
function Shoe({ cx }: { cx: number }) {
  const paint = useBiloPaint()
  return (
    <g>
      <path
        d={`M${cx - 17} 221.5C${cx - 17} 210.5 ${cx - 10} 205 ${cx} 205C${cx + 10} 205 ${cx + 17} 210.5 ${cx + 17} 221.5C${cx + 17} 225 ${cx + 14} 226.6 ${cx + 10.5} 226.6H${cx - 10.5}C${cx - 14} 226.6 ${cx - 17} 225 ${cx - 17} 221.5Z`}
        fill={paint('plastic')}
      />
      <path
        d={`M${cx - 16.9} 220.8C${cx - 8} 223.8 ${cx + 8} 223.8 ${cx + 16.9} 220.8C${cx + 17} 224.6 ${cx + 14} 226.6 ${cx + 10.5} 226.6H${cx - 10.5}C${cx - 14} 226.6 ${cx - 17} 224.6 ${cx - 16.9} 220.8Z`}
        fill={paint('silver')}
      />
      <ellipse cx={cx - 4} cy="212" rx="7.5" ry="4" fill={paint('shine')} />
      <ellipse
        cx={cx - 6}
        cy="210.6"
        rx="3"
        ry="1.4"
        transform={`rotate(-18 ${cx - 6} 210.6)`}
        fill={C.white}
      />
      <path
        d={`M${cx + 15.4} 213C${cx + 16.6} 216 ${cx + 16.8} 218.5 ${cx + 16} 220.6`}
        fill="none"
        stroke={BOUNCE}
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.7"
      />
    </g>
  )
}

/** Short navy legs flowing into the shoes, standing. */
export function StandingLegs() {
  return (
    <g>
      {([-1, 1] as const).map((side) => {
        const leg = tube(
          [120 + side * 14, 196],
          [120 + side * 15, 204],
          [120 + side * 17, 212],
          16,
          14,
          5,
        )
        return (
          <g key={side}>
            <path d={leg.outline} fill="#143477" />
            <path
              d={leg.along(-0.22)}
              fill="none"
              stroke="#4F75BD"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.7"
            />
          </g>
        )
      })}
      <Shoe cx={102} />
      <Shoe cx={138} />
    </g>
  )
}

/** A shoe seen from the front while sitting: the rounded white upper and toe, a thin navy sole. */
function FrontShoe({ cx }: { cx: number }) {
  const paint = useBiloPaint()
  const x = (dx: number) => cx + dx
  return (
    <g>
      <path
        d={`M${x(-16)} 219.5C${x(-16)} 210.5 ${x(-9)} 206 ${cx} 206C${x(9)} 206 ${x(16)} 210.5 ${x(16)} 219.5C${x(16)} 221.6 ${x(14.8)} 222.8 ${x(13)} 222.8H${x(-13)}C${x(-14.8)} 222.8 ${x(-16)} 221.6 ${x(-16)} 219.5Z`}
        fill={paint('plastic')}
      />
      <path
        d={`M${x(-16)} 220C${x(-16)} 223.2 ${x(-13.6)} 225.6 ${x(-10.6)} 225.6H${x(10.6)}C${x(13.6)} 225.6 ${x(16)} 223.2 ${x(16)} 220C${x(10)} 222.8 ${x(-10)} 222.8 ${x(-16)} 220Z`}
        fill={paint('navyBall')}
      />
      <path
        d={`M${x(-14.4)} 220.9C${x(-9)} 223.2 ${x(9)} 223.2 ${x(14.4)} 220.9`}
        fill="none"
        stroke="#6F92D2"
        strokeWidth="1"
        opacity="0.75"
      />
      <ellipse cx={x(-4.5)} cy="212" rx="7.2" ry="3.8" fill={paint('shine')} />
      <ellipse
        cx={x(-6.4)}
        cy="210.8"
        rx="3"
        ry="1.3"
        transform={`rotate(-18 ${x(-6.4)} 210.8)`}
        fill={C.white}
      />
      <path
        d={`M${x(14.4)} 211.5C${x(15.6)} 214.5 ${x(15.9)} 217 ${x(15.2)} 219.4`}
        fill="none"
        stroke={BOUNCE}
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.7"
      />
    </g>
  )
}

/**
 * Sitting: the thighs come towards the viewer, so the knees read as round navy volumes either side;
 * short white lower legs drop to shoes seen from the front. Drawn in BILO's frame (the sitting
 * figure is lowered by 10), in front of the hips.
 */
export function SittingLegs() {
  const paint = useBiloPaint()
  return (
    <g>
      {([-1, 1] as const).map((side) => {
        const knee = 120 + side * 29
        const shin = tube(
          [knee, 196],
          [knee + side * 1.5, 203],
          [knee + side * 2.5, 210],
          15,
          14,
          4,
        )
        return (
          <g key={side}>
            <path d={shin.outline} fill={paint('plastic')} />
            <path
              d={shin.along(0.42)}
              fill="none"
              stroke={BOUNCE}
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.6"
            />
            <ellipse cx={knee} cy="190" rx="15.5" ry="13" fill={paint('navyBall')} />
            <ellipse cx={knee - 5.5} cy="184" rx="4.6" ry="2.5" fill={C.white} opacity="0.38" />
            <FrontShoe cx={knee + side * 2.5} />
          </g>
        )
      })}
    </g>
  )
}

/** The contact shadow: a tight core under the feet and a wide soft ellipse. */
export function GroundShadow({ cy = 227, rx = 58 }: { cy?: number; rx?: number }) {
  const paint = useBiloPaint()
  return (
    <g>
      <ellipse cx="120" cy={cy + 1} rx={rx} ry="8.5" fill={paint('ground')} opacity="0.75" />
      <ellipse cx="120" cy={cy} rx={rx * 0.6} ry="3.6" fill={paint('ground')} />
    </g>
  )
}

// ---------------------------------------------------------------------------------------------
// Arms and hands
// ---------------------------------------------------------------------------------------------

export type HandKind = 'mitten' | 'fist' | 'open' | 'grip' | 'none'

/** Rotates a point given in the hand's frame (+y along the arm) into the canvas. */
function placer(origin: Point, angle: number) {
  const radians = (angle * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  return (x: number, y: number): Point => [
    origin[0] + x * cos - y * sin,
    origin[1] + x * sin + y * cos,
  ]
}

interface HandProps {
  /** The wrist. */
  at: Point
  /** Degrees; 0 means the hand points down. */
  angle: number
  kind: HandKind
  /** Which side of the body the arm belongs to (puts the thumb on the inside). */
  side: -1 | 1
  /** Drawn between the palm and the fingers: the prop the hand holds. */
  children?: ReactNode
}

/**
 * A rounded mitten with a visible thumb. Shapes are placed with the arm's angle but shaded in canvas
 * space, so the light stays on the upper left whatever the pose.
 */
export function Hand({ at, angle, kind, side, children }: HandProps) {
  const paint = useBiloPaint()
  const p = placer(at, angle)
  const thumb = -side
  if (kind === 'none') return <>{children}</>
  const path = (points: Point[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('')
  const thumbShape = (x: number, y: number, rx: number, ry: number, turn: number) => {
    const [cx, cy] = p(x, y)
    return (
      <ellipse
        cx={cx}
        cy={cy}
        rx={rx}
        ry={ry}
        transform={`rotate(${angle + turn} ${cx} ${cy})`}
        fill={paint('plastic')}
        stroke="#B3C1D4"
        strokeWidth="0.8"
      />
    )
  }
  const glint = ([cx, cy]: Point, radius: number) => (
    <ellipse
      cx={cx - radius * 0.38}
      cy={cy - radius * 0.42}
      rx={radius * 0.3}
      ry={radius * 0.19}
      fill={C.white}
    />
  )
  if (kind === 'open') {
    const palm = p(0, 11)
    return (
      <g>
        <circle cx={palm[0]} cy={palm[1]} r="12.8" fill={paint('plastic')} />
        {thumbShape(thumb * 11.6, 5.6, 5, 7.6, thumb * -38)}
        <path
          d={`${path([p(-5, 17), p(-5, 22)])}${path([p(0, 18), p(0, 23.4)])}${path([p(5, 17), p(5, 22)])}`}
          stroke="#A3B3C9"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {glint(palm, 12.8)}
      </g>
    )
  }
  if (kind === 'grip') {
    const palm = p(0, 8)
    const fingers = p(0, 10.5)
    return (
      <g>
        <circle cx={palm[0]} cy={palm[1]} r="11" fill={paint('plastic')} />
        {children}
        {/* The fingers wrap around the prop, in front of it; the thumb closes over them. */}
        <rect
          x={fingers[0] - 11}
          y={fingers[1] - 5.8}
          width="22"
          height="11.6"
          rx="5.8"
          transform={`rotate(${angle} ${fingers[0]} ${fingers[1]})`}
          fill={paint('plastic')}
        />
        <path
          d={`${path([p(-3.8, 6.4), p(-3.8, 14.6)])}${path([p(1.2, 6.2), p(1.2, 14.8)])}`}
          stroke="#A3B3C9"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        {thumbShape(thumb * 8.6, 5.4, 4.6, 6.6, thumb * -18)}
        {glint(fingers, 11)}
      </g>
    )
  }
  const palm = p(0, 9)
  return (
    <g>
      <circle cx={palm[0]} cy={palm[1]} r="11.2" fill={paint('plastic')} />
      {kind === 'fist' && (
        <path
          d={`${path([p(-5, 15.5), p(-4, 19)])}${path([p(0, 16.5), p(0, 20)])}${path([p(5, 15.5), p(4, 19)])}`}
          stroke="#A3B3C9"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      )}
      {thumbShape(thumb * 9.4, 4.8, 4.8, 6.8, thumb * -24)}
      {glint(palm, 11.2)}
    </g>
  )
}

interface ArmProps {
  /** The shoulder joint. */
  from: Point
  /** Pulls a straight-ish arm into a gentle bend. */
  via?: Point
  /** A real elbow: the arm bends here, the forearm in front of the upper arm. */
  elbow?: Point
  /** The wrist. */
  to: Point
  side: -1 | 1
  hand?: HandKind
  /** The prop the hand holds, drawn between the palm and the fingers (with `hand="grip"`). */
  children?: ReactNode
}

const midpoint = (a: Point, b: Point, bulge: Point = [0, 0]): Point => [
  (a[0] + b[0]) / 2 + bulge[0],
  (a[1] + b[1]) / 2 + bulge[1],
]

/** The sleeve segments of an arm: one soft bend, or an upper arm and a forearm. */
function segments({
  from,
  via,
  elbow,
  to,
}: Pick<ArmProps, 'from' | 'via' | 'elbow' | 'to'>): Tube[] {
  if (elbow) {
    return [
      tube(from, midpoint(from, elbow, [1.5, 0]), elbow, 17, 15.5, 7),
      tube(elbow, midpoint(elbow, to), to, 15.5, 14, 7),
    ]
  }
  return [tube(from, via ?? midpoint(from, to), to, 17, 14)]
}

/** One cyan sleeve segment, shaded as a cylinder: core shadow, lit side, glint and bounce. */
function Sleeve({ shape }: { shape: Tube }) {
  return (
    <g>
      <path d={shape.outline} fill="#14A4D1" />
      <path
        d={shape.along(0.21)}
        fill="none"
        stroke="#0874A2"
        strokeWidth="7"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d={shape.along(-0.2, 0.06, 0.94)}
        fill="none"
        stroke="#8AE2F9"
        strokeWidth="5.2"
        strokeLinecap="round"
        opacity="0.6"
      />
      <path
        d={shape.along(-0.26, 0.16, 0.46)}
        fill="none"
        stroke={C.white}
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d={shape.along(0.43)}
        fill="none"
        stroke={BOUNCE}
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.75"
      />
    </g>
  )
}

/** A soft cyan sleeve under a rounded shoulder volume, with a cuff and a mitten. */
export function Arm({ from, via, elbow, to, side, hand = 'mitten', children }: ArmProps) {
  const paint = useBiloPaint()
  const parts = segments({ from, via, elbow, to })
  const last = parts[parts.length - 1] as Tube
  return (
    <g>
      <Sleeve shape={parts[0] as Tube} />
      {elbow && (
        <>
          <circle cx={elbow[0]} cy={elbow[1]} r="8" fill={paint('cyanBall')} />
          <Sleeve shape={last} />
        </>
      )}
      {/* The shoulder: a round volume over the top of the sleeve, tucked against the body. */}
      <ellipse
        cx={from[0] + side * 1.5}
        cy={from[1] + 0.5}
        rx="11.2"
        ry="11.8"
        fill={paint('cyanBall')}
      />
      <ellipse cx={from[0] - side * 5} cy={from[1] + 5} rx="6" ry="11" fill={paint('shade')} />
      <ellipse
        cx={to[0]}
        cy={to[1]}
        rx="8.4"
        ry="3.2"
        transform={`rotate(${last.endAngle} ${to[0]} ${to[1]})`}
        fill="#0A80AE"
      />
      <Hand at={to} angle={last.endAngle} kind={hand} side={side}>
        {children}
      </Hand>
    </g>
  )
}

/** The soft shadow an arm in front of the body casts on it (for Torso's `shadows`). */
export function ArmShadow(props: Pick<ArmProps, 'from' | 'via' | 'elbow' | 'to'>) {
  const { detail } = useBiloDetail()
  return (
    <g transform="translate(3 4)" fill={SHADOW} opacity={detail === 'high' ? 0.3 : 0.14}>
      {segments(props).map((part) => (
        <path key={part.outline} d={part.outline} />
      ))}
    </g>
  )
}

// ---------------------------------------------------------------------------------------------
// Props: the same light, some thickness, and soft shadows
// ---------------------------------------------------------------------------------------------

/** Three short orange strokes: a "hello" burst. */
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
    <g
      transform={`translate(${x} ${y}) rotate(${rotate}) scale(${size})`}
      stroke={C.orange}
      strokeWidth="5"
      strokeLinecap="round"
    >
      <path d="M0-14V-24M-12-8L-19.5-14.5M12-8L19.5-14.5" />
    </g>
  )
}

/** A four-pointed sparkle. */
export function Star({ x, y, size = 1 }: { x: number; y: number; size?: number }) {
  const paint = useBiloPaint()
  return (
    <path
      transform={`translate(${x} ${y}) scale(${size})`}
      d="M0-9C1.2-3 3-1.2 9 0C3 1.2 1.2 3 0 9C-1.2 3-3 1.2-9 0C-3-1.2-1.2-3 0-9Z"
      fill={paint('orange')}
    />
  )
}

/** Confetti in orange and cyan (never every brand colour at once). */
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
        d="M196 86C202 80 208 88 214 82M26 82C32 76 38 84 44 78"
        fill="none"
        stroke={C.orange}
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
      <circle cx="0" cy="-19" r="4.2" fill={paint('orange')} />
      <path
        d="M-16 7C-16-7-11.5-17 0-17C11.5-17 16-7 16 7L20.5 12.5C22 14.5 20.8 17 18.3 17H-18.3C-20.8 17-22 14.5-20.5 12.5Z"
        fill={paint('orange')}
      />
      {/* The open mouth shows the bell's thickness and its darker inside. */}
      <ellipse cx="0" cy="16.4" rx="19.8" ry="3.6" fill="#E3860F" />
      <ellipse cx="0" cy="16.8" rx="15.4" ry="2.2" fill="#A85A08" />
      <circle cx="0" cy="20" r="4.8" fill="#D9770B" />
      <ellipse
        cx="-7.5"
        cy="-5"
        rx="3.8"
        ry="8"
        transform="rotate(18 -7.5 -5)"
        fill={paint('shine')}
      />
      <ellipse cx="-8.5" cy="-8" rx="1.5" ry="3.2" transform="rotate(18 -8.5 -8)" fill={C.white} />
      <circle cx="14" cy="-13" r="7" fill={paint('cyanBall')} stroke={C.white} strokeWidth="3" />
      <circle cx="12" cy="-15" r="1.8" fill={C.white} opacity="0.9" />
    </g>
  )
}

/** An empty clipboard with a little thickness, centred on (0, 0). */
export function Clipboard() {
  const paint = useBiloPaint()
  return (
    <g>
      <rect x="-19.2" y="-24.6" width="42" height="54" rx="7" fill="#06143A" />
      <rect x="-21" y="-27" width="42" height="54" rx="7" fill={paint('navyBall')} />
      <rect x="-16.5" y="-20.5" width="33" height="43" rx="4" fill={paint('plastic')} />
      <path
        d="M-10-9H10M-10 0H10M-10 9H3"
        stroke="#CBD5E3"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <rect x="-9" y="-31" width="18" height="10" rx="4" fill={paint('silver')} />
      <path d="M-6-28.6H5" stroke={C.white} strokeWidth="1.6" strokeLinecap="round" />
    </g>
  )
}

/** A speech bubble in white plastic with a navy question mark. Reads in both themes. */
export function QuestionBubble({ x, y }: { x: number; y: number }) {
  const paint = useBiloPaint()
  const bubble =
    'M-15-17H15C19.4-17 23-13.4 23-9V9C23 13.4 19.4 17 15 17H-4L-13 25V17H-15C-19.4 17-23 13.4-23 9V-9C-23-13.4-19.4-17-15-17Z'
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={bubble} transform="translate(1.6 2.2)" fill="#94A3BA" />
      <path d={bubble} fill={paint('plastic')} stroke="#C3CDDC" strokeWidth="1.2" />
      <path
        d="M-6-4.5C-6-9-3-11.5 0.5-11.5C4.5-11.5 7-9 7-5.5C7-1.5 2.5-0.5 1 2.5V4"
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
      <path
        d="M0-30V-36M-21-21L-25.5-25.5M21-21L25.5-25.5M-29-2H-35M29-2H35"
        stroke={C.orange}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <circle cx="0" cy="-4" r="24" fill={C.orange} opacity="0.16" />
      <path
        d="M0-21C9.4-21 16-14.2 16-5.5C16 0.5 12.8 4.6 9.5 8C8 9.6 7.5 11.2 7.5 13H-7.5C-7.5 11.2-8 9.6-9.5 8C-12.8 4.6-16 0.5-16-5.5C-16-14.2-9.4-21 0-21Z"
        fill={paint('orange')}
      />
      <ellipse cx="-1" cy="-6" rx="8" ry="9" fill={paint('shine')} opacity="0.7" />
      <path
        d="M-4 8V2L-1.5-2L1.5 2V8"
        fill="none"
        stroke="#FFF4D9"
        strokeWidth="1.5"
        strokeLinejoin="round"
        opacity="0.9"
      />
      <path
        d="M-8.5-9C-7.5-13.5-4.5-16-1-16.5"
        fill="none"
        stroke={C.white}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect x="-8.5" y="13" width="17" height="11" rx="3.5" fill={paint('silver')} />
      <path d="M-8 17.5H8M-7 21H7" stroke="#8C9BB1" strokeWidth="1.6" />
      <path d="M-4.5 24H4.5L2.5 27.5H-2.5Z" fill="#7F8FA7" />
    </g>
  )
}

/** A navy mug with a cyan band and silver steam, centred on (0, 0). */
export function Mug() {
  const paint = useBiloPaint()
  return (
    <g>
      <path
        d="M-5-17C-9-21-1-25-5-30M5-17C1-21 9-25 5-30"
        fill="none"
        stroke={C.silver}
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.9"
      />
      <path
        d="M13-4H16.5C21.5-4 24.5-0.5 24.5 4C24.5 8.5 21.5 12 16.5 12H13"
        fill="none"
        stroke={C.navy}
        strokeWidth="4.6"
      />
      <path
        d="M-14-12H14V10C14 15 10.5 18 6 18H-6C-10.5 18-14 15-14 10Z"
        fill={paint('navyBall')}
      />
      <rect x="-14" y="0" width="28" height="5" fill={paint('cyanBall')} />
      <ellipse cx="0" cy="-12" rx="14" ry="3.6" fill="#2D5299" />
      <ellipse cx="0" cy="-11.6" rx="11.4" ry="2.3" fill="#061533" />
      <path
        d="M-9.5-7V12"
        stroke={C.white}
        strokeWidth="2.6"
        strokeLinecap="round"
        opacity="0.32"
      />
    </g>
  )
}

/** A coral alert badge with an exclamation mark. Used only in the `error` pose. */
export function AlertBadge({ x, y }: { x: number; y: number }) {
  const paint = useBiloPaint()
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="1.4" cy="2" r="16" fill="#A82D27" />
      <circle r="16" fill={paint('coral')} stroke={C.white} strokeWidth="3" />
      <ellipse
        cx="-6"
        cy="-7"
        rx="4.5"
        ry="2.6"
        transform="rotate(-35 -6 -7)"
        fill={C.white}
        opacity="0.55"
      />
      <rect x="-2.6" y="-9.5" width="5.2" height="12" rx="2.6" fill={C.white} />
      <circle cx="0" cy="7.5" r="2.9" fill={C.white} />
    </g>
  )
}

/** A cyan sweat drop. */
export function SweatDrop({ x, y }: { x: number; y: number }) {
  const paint = useBiloPaint()
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M0-11C4 -5 7-1.5 7 3C7 7 3.9 10 0 10C-3.9 10-7 7-7 3C-7-1.5-4-5 0-11Z"
        fill={paint('cyanBall')}
      />
      <ellipse cx="-2.4" cy="3" rx="1.6" ry="2.8" fill={C.white} opacity="0.75" />
    </g>
  )
}

/** A white sign with a navy "no wifi" symbol, with a little thickness. Reads in both themes. */
export function WifiOffSign({ x, y }: { x: number; y: number }) {
  const paint = useBiloPaint()
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="1.6" cy="2.2" r="21" fill="#94A3BA" />
      <circle r="21" fill={paint('plastic')} stroke="#C3CDDC" strokeWidth="1.2" />
      <path
        d="M-12.5-2.5C-5.5-9 5.5-9 12.5-2.5M-7 3C-3-0.5 3-0.5 7 3"
        fill="none"
        stroke={C.navy}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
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

/** A navy shield with a bevel and a white lock, centred on (0, 0). */
export function Shield() {
  const paint = useBiloPaint()
  const outline = 'M0-28L23-19.5V-2C23 12.5 13.5 23.5 0 29C-13.5 23.5-23 12.5-23-2V-19.5Z'
  return (
    <g>
      <path d={outline} transform="translate(2.4 3)" fill="#06143A" />
      <path
        d={outline}
        fill={paint('navyBall')}
        stroke={C.white}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M0-21.5L17-15V-2C17 9 10 17.5 0 22C-10 17.5-17 9-17-2V-15Z"
        fill="none"
        stroke={C.cyan}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <ellipse
        cx="-8"
        cy="-12"
        rx="7"
        ry="3.6"
        transform="rotate(-32 -8 -12)"
        fill={C.white}
        opacity="0.2"
      />
      <path
        d="M-5.5-4V-7.5C-5.5-11-3-13.5 0-13.5C3-13.5 5.5-11 5.5-7.5V-4"
        fill="none"
        stroke="#E4EAF2"
        strokeWidth="3.2"
      />
      <rect x="-9" y="-4.5" width="18" height="14.5" rx="3" fill={paint('plastic')} />
      <path d="M0 0V6" stroke={C.navy} strokeWidth="2.6" strokeLinecap="round" />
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
        fill={paint('navyBall')}
        stroke="#E4EAF2"
        strokeWidth="2"
      />
      <rect x="-6.5" y="18" width="13" height="8" rx="3" fill={paint('silver')} />
      <circle r="21" fill={lens ? paint('visor') : paint('glass')} />
      {lens}
      <path d="M-15-8C-12-15-6-18.5 2-19C-5-16-10-11-12.5-4Z" fill={C.white} opacity="0.32" />
      <circle r="21" fill="none" stroke={paint('silver')} strokeWidth="6.5" />
      <circle r="17.8" fill="none" stroke={SHADOW} strokeWidth="1.2" opacity="0.3" />
      <path
        d="M-19-6A20 20 0 0 1-6-19.2"
        fill="none"
        stroke={C.white}
        strokeWidth="1.8"
        strokeLinecap="round"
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

/** A soft shadow blob a prop casts on BILO or a hand. */
export function CastShadow({ cx, cy, rx, ry }: { cx: number; cy: number; rx: number; ry: number }) {
  const paint = useBiloPaint()
  return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={paint('shade')} />
}
