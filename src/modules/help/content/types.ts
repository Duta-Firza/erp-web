import type { ParseKeys } from 'i18next'
import type { LucideIcon } from 'lucide-react'
import type { BiloPose } from '@/components/bilo/poses'
import type { CoreNamespace } from '@/i18n/resources'

/*
 * The content model of "Bantuan" (OPS-06): typed data plus strings in the lazy `help` namespace,
 * with no Markdown and no parser. Article strings live under `articles.<id>.*`:
 * `title`, `summary`, `keywords` (comma-separated synonyms for search) and the block texts.
 */

/** Who an article is for. `everyone` articles show to every signed-in user. */
export type HelpAudience = 'employee' | 'manager' | 'hr' | 'group_admin' | 'everyone'

export const helpTopicIds = [
  'getting_started',
  'attendance',
  'leave',
  'approvals',
  'notifications',
  'account',
  'company_admin',
  'group_admin',
] as const
export type HelpTopicId = (typeof helpTopicIds)[number]

/** Every article, in display order within its topic. The ID is the URL slug: never rename one. */
export const helpArticleIds = [
  'getting-started',
  'install-app',
  'offline',
  'clock-in-out',
  'location-permission',
  'offline-clock',
  'my-attendance',
  'attendance-correction',
  'leave-request',
  'leave-balance',
  'leave-cancel',
  'approvals-inbox',
  'team-attendance',
  'team-leave',
  'notifications',
  'account-profile',
  'password',
  'two-factor',
  'sessions',
  'privacy',
  'feedback',
  'admin-employees',
  'admin-invitations',
  'admin-organization',
  'admin-schedules',
  'admin-attendance',
  'admin-approval-flows',
  'admin-leave',
  'admin-access',
  'group-companies',
  'group-users',
  'group-holidays',
  'group-operations',
] as const
export type HelpArticleId = (typeof helpArticleIds)[number]

export function isHelpArticleId(value: unknown): value is HelpArticleId {
  return typeof value === 'string' && (helpArticleIds as readonly string[]).includes(value)
}

/** A key of the `help` namespace, checked against `locales/id/help.json` at compile time. */
export type HelpKey = ParseKeys<'help'>

/**
 * A real UI string of another namespace, such as `attendance:today.clockIn`, so a guide follows a
 * renamed button. A unit test checks that every hint's key exists.
 */
export type UiHintKey = `${CoreNamespace}:${string}`

/** A look-alike of a real control in a step: the button, tab, menu item, field or switch to use. */
export interface UiHint {
  kind: 'button' | 'tab' | 'menu' | 'field' | 'toggle'
  label: UiHintKey
  icon?: LucideIcon
}

export interface HelpStep {
  text: HelpKey
  /** At most one BILO pose per step, `xs`, beside the step. */
  pose?: BiloPose
  hints?: readonly UiHint[]
}

export type HelpPlatform = 'android' | 'ios' | 'desktop'

/** In-app destinations a guide can link to (resolved in app-links.ts). */
export type AppLinkTarget =
  | 'home'
  | 'attendance'
  | 'leave'
  | 'requests'
  | 'approvals'
  | 'notifications'
  | 'account'
  | 'password'
  | 'sessions'
  | 'notificationSettings'
  | 'myFeedback'
  | 'groupCompanies'
  | 'groupUsers'
  | 'groupHolidays'

export type HelpBlock =
  | { kind: 'paragraph'; text: HelpKey }
  | { kind: 'steps'; items: readonly HelpStep[] }
  /** With BILO `tip` at `xs`. */
  | { kind: 'tip'; text: HelpKey }
  | { kind: 'note'; tone: 'info' | 'warning'; text: HelpKey }
  | {
      kind: 'platforms'
      tabs: readonly { platform: HelpPlatform; steps: readonly HelpStep[] }[]
    }
  | { kind: 'link'; to: AppLinkTarget; label: HelpKey }

export interface HelpArticle {
  id: HelpArticleId
  topic: HelpTopicId
  audiences: readonly HelpAudience[]
  /** The article's illustration, `sm`, beside the summary. */
  pose?: BiloPose
  blocks: readonly HelpBlock[]
  related?: readonly HelpArticleId[]
}

export interface HelpTopic {
  id: HelpTopicId
  icon: LucideIcon
}
