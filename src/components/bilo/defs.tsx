import { createContext, useContext } from 'react'
import { BILO_COLORS as C, SPROUT_GREEN } from './palette'

/*
 * The shared paints of one drawing (BRD-01). Every volume uses the same lighting model: a key
 * light from the top left, cool navy-tinted shadows on the lower right, a faint cyan bounce on the
 * lower-right edges, and glossy speculars on the upper left. Gradients use the shape's bounding box,
 * so one definition shades a helmet, a hand or a shoe alike.
 */

const gradientNames = [
  'plastic',
  'visor',
  'recess',
  'bevel',
  'rim',
  'cyanBall',
  'navyBall',
  'coral',
  'orange',
  'silver',
  'sprout',
  'shine',
  'shade',
  'ground',
  'glow',
  'glass',
] as const

export type BiloGradient = (typeof gradientNames)[number]
export type BiloFilter = 'soft' | 'glow'

/** `high` (md and larger) adds blurred shadows and glows; `low` (xs, sm) keeps gradients only. */
export type BiloDetail = 'high' | 'low'

interface BiloContextValue {
  prefix: string
  detail: BiloDetail
}

const BiloContext = createContext<BiloContextValue>({ prefix: 'bilo', detail: 'low' })

/** Wraps a drawing so its parts reference that drawing's own paints and level of detail. */
export const BiloProvider = BiloContext.Provider

/** `url(#…)` for one of the current drawing's gradients. */
export function useBiloPaint(): (gradient: BiloGradient) => string {
  const { prefix } = useContext(BiloContext)
  return (gradient) => `url(#${prefix}-${gradient})`
}

/** The current drawing's level of detail, and its filters (none at `low`). */
export function useBiloDetail(): {
  detail: BiloDetail
  filter: (name: BiloFilter) => string | undefined
  id: (name: string) => string
} {
  const { prefix, detail } = useContext(BiloContext)
  return {
    detail,
    filter: (name) => (detail === 'high' ? `url(#${prefix}-f-${name})` : undefined),
    id: (name) => `${prefix}-${name}`,
  }
}

/** Dark-theme-only stop colours (a class beats the attribute, and static files ignore it). */
const dark = (color: string) => `dark:[stop-color:${color}]`

/** The `<defs>` of one drawing. IDs are `<prefix>-<name>`, unique per instance. */
export function BiloDefs({ prefix, detail }: { prefix: string; detail: BiloDetail }) {
  const id = (name: string) => `${prefix}-${name}`
  return (
    <defs>
      {/* Glossy white plastic: lit on the upper left, a cool core shadow on the lower right. */}
      <radialGradient id={id('plastic')} cx="0.36" cy="0.3" r="0.8" fx="0.32" fy="0.24">
        <stop offset="0" stopColor={C.white} />
        <stop offset="0.45" stopColor="#F3F6FA" />
        <stop offset="0.8" stopColor="#D2DBE8" />
        <stop offset="1" stopColor="#A7B5CB" />
      </radialGradient>
      {/* The visor glass: deep at the top edge (it sits inside the helmet), lighter below. */}
      <linearGradient id={id('visor')} x1="0" y1="0" x2="0.18" y2="1">
        <stop offset="0" stopColor="#06163B" />
        <stop offset="0.4" stopColor={C.navy} />
        <stop offset="1" stopColor="#2A5299" />
      </linearGradient>
      {/* The recess around the visor: its top inner wall is in shadow, the bottom one lit. */}
      <linearGradient id={id('recess')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#8C9DB6" />
        <stop offset="1" stopColor="#E8EDF4" />
      </linearGradient>
      {/* A rim's lit bevel, brightest on the lower right. */}
      <linearGradient id={id('bevel')} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0.5" stopColor="#9FE3F7" stopOpacity="0" />
        <stop offset="1" stopColor="#B6EEFF" stopOpacity="0.95" />
      </linearGradient>
      {/* Bounce light on the lower-right edges: faintly cyan. */}
      <linearGradient id={id('rim')} x1="0.1" y1="0.1" x2="1" y2="1">
        <stop offset="0.55" stopColor={C.cyanLight} stopOpacity="0" />
        <stop offset="1" stopColor="#A6ECFF" stopOpacity="0.9" />
      </linearGradient>
      <radialGradient id={id('cyanBall')} cx="0.36" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#8FE4F9" />
        <stop offset="0.5" stopColor={C.cyan} />
        <stop offset="1" stopColor="#07709C" />
      </radialGradient>
      {/* Navy volumes. A little lighter in the dark theme, so they hold on dark surfaces. */}
      <radialGradient id={id('navyBall')} cx="0.34" cy="0.28" r="0.85">
        <stop offset="0" stopColor="#3C64B0" className={dark('#5479C2')} />
        <stop offset="0.55" stopColor={C.navy} className={dark('#244893')} />
        <stop offset="1" stopColor="#081A42" className={dark('#132B60')} />
      </radialGradient>
      <linearGradient id={id('coral')} x1="0" y1="0" x2="0.25" y2="1">
        <stop offset="0" stopColor="#FA8D85" />
        <stop offset="0.5" stopColor={C.coral} />
        <stop offset="1" stopColor="#D23F38" />
      </linearGradient>
      <radialGradient id={id('orange')} cx="0.36" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#FFE3A3" />
        <stop offset="0.45" stopColor={C.orange} />
        <stop offset="1" stopColor="#E7820B" />
      </radialGradient>
      <linearGradient id={id('silver')} x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0" stopColor="#FBFCFE" />
        <stop offset="0.55" stopColor="#D9E0EA" />
        <stop offset="1" stopColor="#9FADC2" />
      </linearGradient>
      <linearGradient id={id('sprout')} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={SPROUT_GREEN.light} />
        <stop offset="0.5" stopColor={SPROUT_GREEN.base} />
        <stop offset="1" stopColor={SPROUT_GREEN.deep} />
      </linearGradient>
      {/* A soft specular bloom. */}
      <radialGradient id={id('shine')}>
        <stop offset="0" stopColor={C.white} stopOpacity="0.95" />
        <stop offset="1" stopColor={C.white} stopOpacity="0" />
      </radialGradient>
      {/* Cool, soft shadow for occlusion and cast shadows: navy, never grey. */}
      <radialGradient id={id('shade')}>
        <stop offset="0" stopColor="#0A1E4A" stopOpacity="0.4" />
        <stop offset="1" stopColor="#0A1E4A" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id('ground')}>
        <stop offset="0" stopColor="#0A1E4A" stopOpacity="0.42" className={dark('#000000')} />
        <stop offset="1" stopColor="#0A1E4A" stopOpacity="0" className={dark('#000000')} />
      </radialGradient>
      <radialGradient id={id('glow')}>
        <stop offset="0" stopColor="#7FE3FF" stopOpacity="0.5" />
        <stop offset="1" stopColor="#7FE3FF" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id('glass')} cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#F2FCFF" stopOpacity="0.95" />
        <stop offset="1" stopColor="#8BDDF5" stopOpacity="0.55" />
      </radialGradient>
      {detail === 'high' && (
        <>
          <filter id={id('f-soft')} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.6" />
          </filter>
          <filter id={id('f-glow')} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="1.8" />
          </filter>
        </>
      )}
    </defs>
  )
}

export { gradientNames }
