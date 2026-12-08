import { createContext, useContext } from 'react'
import { BILO_COLORS as C, SPROUT_GREEN } from './palette'

/** The gradients every pose shares. Each drawing gets its own copy with unique IDs. */
const gradientNames = [
  'helmet',
  'body',
  'white',
  'visor',
  'bezel',
  'cyan',
  'navy',
  'orange',
  'coral',
  'sprout',
  'silver',
  'shine',
  'glass',
] as const

export type BiloGradient = (typeof gradientNames)[number]

const BiloIdContext = createContext('bilo')

/** Wraps a drawing so its parts reference that drawing's own gradients. */
export const BiloIdProvider = BiloIdContext.Provider

/** `url(#…)` for one of the current drawing's gradients. */
export function useBiloPaint(): (gradient: BiloGradient) => string {
  const prefix = useContext(BiloIdContext)
  return (gradient) => `url(#${prefix}-${gradient})`
}

/** The `<defs>` of one drawing. IDs are `<prefix>-<gradient>`, unique per instance. */
export function BiloDefs({ prefix }: { prefix: string }) {
  const id = (gradient: BiloGradient) => `${prefix}-${gradient}`
  return (
    <defs>
      {/* White plastic with silver shading: lit from the upper left. */}
      <radialGradient id={id('helmet')} cx="0.36" cy="0.26" r="0.86">
        <stop offset="0" stopColor={C.white} />
        <stop offset="0.5" stopColor="#F5F8FB" />
        <stop offset="0.8" stopColor="#DCE3EC" />
        <stop offset="1" stopColor={C.silver} />
      </radialGradient>
      <radialGradient id={id('body')} cx="0.34" cy="0.22" r="0.95">
        <stop offset="0" stopColor={C.white} />
        <stop offset="0.55" stopColor="#F1F4F8" />
        <stop offset="1" stopColor={C.silver} />
      </radialGradient>
      <radialGradient id={id('white')} cx="0.34" cy="0.28" r="0.85">
        <stop offset="0" stopColor={C.white} />
        <stop offset="0.6" stopColor="#EDF1F6" />
        <stop offset="1" stopColor="#B4C0D1" />
      </radialGradient>
      {/* Navy with a deeper gradient towards the chin. */}
      <linearGradient id={id('visor')} x1="0" y1="0" x2="0.2" y2="1">
        <stop offset="0" stopColor="#21468F" />
        <stop offset="0.5" stopColor={C.navy} />
        <stop offset="1" stopColor="#06163A" />
      </linearGradient>
      <linearGradient id={id('bezel')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#E3E9F1" />
        <stop offset="1" stopColor="#A9B6C9" />
      </linearGradient>
      <linearGradient id={id('cyan')} x1="0" y1="0" x2="1" y2="0.35">
        <stop offset="0" stopColor={C.cyanLight} />
        <stop offset="0.45" stopColor={C.cyan} />
        <stop offset="1" stopColor={C.cyanDeep} />
      </linearGradient>
      {/*
        A slightly lighter navy in the dark theme only, so the legs and hips do not vanish on dark
        surfaces. The character's colours stay the same in the light theme and in the app icon.
      */}
      <linearGradient id={id('navy')} x1="0" y1="0" x2="1" y2="0.4">
        <stop offset="0" stopColor={C.navyLight} className="dark:[stop-color:#4469b3]" />
        <stop offset="0.5" stopColor={C.navy} className="dark:[stop-color:#26498f]" />
        <stop offset="1" stopColor={C.navyDeep} className="dark:[stop-color:#18346f]" />
      </linearGradient>
      <linearGradient id={id('orange')} x1="0" y1="0" x2="0.3" y2="1">
        <stop offset="0" stopColor={C.orangeLight} />
        <stop offset="0.5" stopColor={C.orange} />
        <stop offset="1" stopColor={C.orangeDeep} />
      </linearGradient>
      <linearGradient id={id('coral')} x1="0" y1="0" x2="0.2" y2="1">
        <stop offset="0" stopColor={C.coralLight} />
        <stop offset="0.5" stopColor={C.coral} />
        <stop offset="1" stopColor={C.coralDeep} />
      </linearGradient>
      <linearGradient id={id('sprout')} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={SPROUT_GREEN.light} />
        <stop offset="0.5" stopColor={SPROUT_GREEN.base} />
        <stop offset="1" stopColor={SPROUT_GREEN.deep} />
      </linearGradient>
      <linearGradient id={id('silver')} x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0" stopColor="#F2F5F9" />
        <stop offset="0.55" stopColor={C.silverLight} />
        <stop offset="1" stopColor={C.silver} />
      </linearGradient>
      {/* A soft specular highlight. */}
      <radialGradient id={id('shine')}>
        <stop offset="0" stopColor={C.white} stopOpacity="0.95" />
        <stop offset="1" stopColor={C.white} stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id('glass')} cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#E9F9FE" stopOpacity="0.95" />
        <stop offset="1" stopColor={C.cyanLight} stopOpacity="0.55" />
      </radialGradient>
    </defs>
  )
}

export { gradientNames }
