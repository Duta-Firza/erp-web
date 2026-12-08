/**
 * BILO's colours (BRD-01, "Palette — Balanced"). The artwork uses these fixed values, so BILO looks
 * the same in both themes. The UI never takes text colours from here: use the semantic tokens in
 * `src/index.css` (`--primary`, `--brand-*`) instead.
 */
export const BILO_COLORS = {
  navy: '#102D68',
  navyLight: '#2A4D94',
  navyDeep: '#091B44',
  cyan: '#12A9D6',
  cyanLight: '#62D3F3',
  cyanDeep: '#0A84B2',
  white: '#FFFFFF',
  silver: '#B9C4D4',
  silverLight: '#E4EAF2',
  silverDeep: '#8E9CB2',
  orange: '#FFAA28',
  orangeLight: '#FFCB6B',
  orangeDeep: '#F08A0C',
  coral: '#F15C54',
  coralLight: '#F8847D',
  coralDeep: '#D8433C',
} as const

/**
 * The sprout on BILO's head: the only colour outside the palette, kept because it says "growth".
 * Change it here and every pose, the brand mark and (after `pnpm gen:pwa-assets`) the app icon follow.
 */
export const SPROUT_GREEN = {
  light: '#63D995',
  base: '#2FBF71',
  deep: '#168A4B',
} as const
