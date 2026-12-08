import type { ParseKeys } from 'i18next'

/*
 * "Kebijakan privasi" (OPS-05) as typed data: the structure lives here, the text in the lazy
 * `privacy` namespace (`src/i18n/locales/<lang>/privacy.json`), so no Markdown parser is needed.
 * The content follows the UU PDP notes of the superproject's `docs/04-engineering/privacy.md`;
 * change both together, and bump the version and date.
 */

/** Shown at the top of the page. Bump both with every change to the content. */
export const PRIVACY_NOTICE_VERSION = '2026-12'
export const PRIVACY_NOTICE_DATE = '2026-12-08'

export type PrivacyKey = ParseKeys<'privacy'>

export interface PrivacyTerm {
  term: PrivacyKey
  text: PrivacyKey
}

export type PrivacyBlock =
  | { kind: 'paragraph'; text: PrivacyKey }
  | { kind: 'list'; items: readonly PrivacyKey[] }
  | { kind: 'terms'; items: readonly PrivacyTerm[] }

export interface PrivacySection {
  /** The anchor (`/privacy#retention`): stable and language-neutral. */
  id: string
  title: PrivacyKey
  blocks: readonly PrivacyBlock[]
}

/** `{ term, text }` pairs under `<prefix>.<key>.term` and `.text`. */
function terms<const P extends string, const K extends string>(
  prefix: P,
  keys: readonly K[],
): { term: `${P}.${K}.term`; text: `${P}.${K}.text` }[] {
  return keys.map((key) => ({
    term: `${prefix}.${key}.term` as const,
    text: `${prefix}.${key}.text` as const,
  }))
}

/** `<prefix>.<key>` for each key. */
function keysOf<const P extends string, const K extends string>(
  prefix: P,
  keys: readonly K[],
): `${P}.${K}`[] {
  return keys.map((key) => `${prefix}.${key}` as const)
}

export const privacySections: readonly PrivacySection[] = [
  {
    id: 'who-we-are',
    title: 'sections.whoWeAre.title',
    blocks: keysOf('sections.whoWeAre', ['intro', 'controller', 'law']).map((text) => ({
      kind: 'paragraph',
      text,
    })),
  },
  {
    id: 'data',
    title: 'sections.data.title',
    blocks: [
      {
        kind: 'terms',
        items: terms('sections.data', [
          'account',
          'authentication',
          'employment',
          'attendance',
          'leave',
          'notifications',
          'feedback',
          'technical',
        ]),
      },
    ],
  },
  {
    id: 'purposes',
    title: 'sections.purposes.title',
    blocks: [
      { kind: 'paragraph', text: 'sections.purposes.intro' },
      {
        kind: 'list',
        items: keysOf('sections.purposes', [
          'signIn',
          'attendance',
          'administration',
          'inform',
          'security',
          'improve',
        ]),
      },
    ],
  },
  {
    id: 'legal-basis',
    title: 'sections.legalBasis.title',
    blocks: [
      { kind: 'paragraph', text: 'sections.legalBasis.intro' },
      {
        kind: 'terms',
        items: terms('sections.legalBasis', [
          'contract',
          'legalObligation',
          'legitimateInterest',
          'consent',
        ]),
      },
      { kind: 'paragraph', text: 'sections.legalBasis.health' },
    ],
  },
  {
    id: 'retention',
    title: 'sections.retention.title',
    blocks: [
      {
        kind: 'terms',
        items: terms('sections.retention', [
          'account',
          'sessions',
          'twoFactor',
          'location',
          'employment',
          'notifications',
          'feedback',
          'files',
          'logs',
          'audit',
          'backups',
        ]),
      },
    ],
  },
  {
    id: 'access',
    title: 'sections.access.title',
    blocks: [
      {
        kind: 'terms',
        items: terms('sections.access', [
          'you',
          'colleagues',
          'managers',
          'hr',
          'groupAdmins',
          'operator',
        ]),
      },
    ],
  },
  {
    id: 'third-parties',
    title: 'sections.thirdParties.title',
    blocks: [
      { kind: 'paragraph', text: 'sections.thirdParties.intro' },
      {
        kind: 'terms',
        items: terms('sections.thirdParties', [
          'sentry',
          'geoapify',
          'email',
          'push',
          'maps',
          'hosting',
        ]),
      },
      { kind: 'paragraph', text: 'sections.thirdParties.transfers' },
    ],
  },
  {
    id: 'rights',
    title: 'sections.rights.title',
    blocks: [
      { kind: 'paragraph', text: 'sections.rights.intro' },
      {
        kind: 'terms',
        items: terms('sections.rights', [
          'information',
          'copy',
          'rectification',
          'withdrawConsent',
          'deletion',
          'objection',
        ]),
      },
      { kind: 'paragraph', text: 'sections.rights.howTo' },
    ],
  },
  {
    id: 'security',
    title: 'sections.security.title',
    blocks: [
      {
        kind: 'list',
        items: keysOf('sections.security', [
          'passwords',
          'twoFactor',
          'isolation',
          'audit',
          'scrubbing',
        ]),
      },
      { kind: 'paragraph', text: 'sections.security.breach' },
    ],
  },
  {
    id: 'contact',
    title: 'sections.contact.title',
    blocks: [{ kind: 'paragraph', text: 'sections.contact.text' }],
  },
  {
    id: 'changes',
    title: 'sections.changes.title',
    blocks: [{ kind: 'paragraph', text: 'sections.changes.text' }],
  },
]
