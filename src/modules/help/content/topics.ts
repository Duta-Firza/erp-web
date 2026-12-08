import {
  BellIcon,
  Building2Icon,
  ClockIcon,
  ListChecksIcon,
  RocketIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  TreePalmIcon,
} from 'lucide-react'
import type { HelpTopic } from './types'

/** The eight topics, in display order. Strings: `topics.<id>.title` and `.description`. */
export const helpTopics: readonly HelpTopic[] = [
  { id: 'getting_started', icon: RocketIcon },
  { id: 'attendance', icon: ClockIcon },
  { id: 'leave', icon: TreePalmIcon },
  { id: 'approvals', icon: ListChecksIcon },
  { id: 'notifications', icon: BellIcon },
  { id: 'account', icon: ShieldCheckIcon },
  { id: 'company_admin', icon: SlidersHorizontalIcon },
  { id: 'group_admin', icon: Building2Icon },
]
