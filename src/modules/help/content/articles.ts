import {
  ArchiveIcon,
  BadgeCheckIcon,
  BanIcon,
  BellIcon,
  BellRingIcon,
  BriefcaseIcon,
  Building2Icon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CheckCheckIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronsUpDownIcon,
  CircleCheckIcon,
  ClipboardPenIcon,
  ClipboardPlusIcon,
  ClockIcon,
  DownloadIcon,
  FilePenLineIcon,
  FileUpIcon,
  FolderTreeIcon,
  GiftIcon,
  GitBranchIcon,
  HistoryIcon,
  HouseIcon,
  ImageUpIcon,
  KeyRoundIcon,
  LanguagesIcon,
  ListChecksIcon,
  ListIcon,
  LocateFixedIcon,
  LogInIcon,
  LogOutIcon,
  MailIcon,
  MapIcon,
  MapPinCheckIcon,
  MapPinIcon,
  MenuIcon,
  MonitorSmartphoneIcon,
  MoonIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  RotateCwIcon,
  SearchIcon,
  SendIcon,
  SettingsIcon,
  SlidersVerticalIcon,
  StarIcon,
  Trash2Icon,
  TreePalmIcon,
  UserMinusIcon,
  UserPlusIcon,
  UserRoundIcon,
  UsersIcon,
  UsersRoundIcon,
  XIcon,
} from 'lucide-react'
import type { HelpArticle, UiHint } from './types'

/*
 * The guides of "Bantuan" (OPS-06), in the order of `helpArticleIds`. Texts live in the `help`
 * namespace under `articles.<id>`. A hint names the key and the icon the real control renders, so a
 * renamed button fails the content test instead of leaving the guide behind. Screens that do not
 * exist in the app yet (2FA, the privacy page, the feedback form, the group feedback inbox and
 * "Status sistem") are described in text only.
 */

// The controls most guides point at: the bottom tabs (or sidebar items) and the account menu.
const homeTab: UiHint = { kind: 'tab', label: 'common:nav.items.home', icon: HouseIcon }
const attendanceTab: UiHint = {
  kind: 'tab',
  label: 'common:nav.items.attendance',
  icon: ClockIcon,
}
const leaveMenu: UiHint = { kind: 'menu', label: 'common:nav.items.leave', icon: TreePalmIcon }
const groupAreaMenu: UiHint = {
  kind: 'menu',
  label: 'common:nav.items.groupArea',
  icon: Building2Icon,
}
const clockInButton: UiHint = { kind: 'button', label: 'common:clockButton.in', icon: LogInIcon }
const saveButton: UiHint = { kind: 'button', label: 'common:actions.save' }
const peopleMenu: UiHint = { kind: 'menu', label: 'common:nav.items.people', icon: UsersIcon }
const attendancePolicyMenu: UiHint = {
  kind: 'menu',
  label: 'common:nav.items.attendancePolicy',
  icon: MapPinCheckIcon,
}

export const helpArticles: readonly HelpArticle[] = [
  // Memulai
  {
    id: 'getting-started',
    topic: 'getting_started',
    audiences: ['everyone'],
    pose: 'welcome',
    blocks: [
      { kind: 'paragraph', text: 'articles.getting-started.body.intro' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.getting-started.body.s1' },
          {
            text: 'articles.getting-started.body.s2',
            hints: [{ kind: 'button', label: 'iam:login.submit' }],
          },
          { text: 'articles.getting-started.body.s3', hints: [homeTab] },
          {
            text: 'articles.getting-started.body.s4',
            hints: [{ kind: 'button', label: 'org:switcher.label', icon: ChevronsUpDownIcon }],
          },
          {
            text: 'articles.getting-started.body.s5',
            hints: [{ kind: 'tab', label: 'common:nav.items.more', icon: MenuIcon }],
          },
          {
            text: 'articles.getting-started.body.search',
            hints: [
              { kind: 'field', label: 'common:globalSearch.placeholder', icon: SearchIcon },
              { kind: 'button', label: 'common:globalSearch.open', icon: SearchIcon },
            ],
          },
          {
            text: 'articles.getting-started.body.s6',
            hints: [
              { kind: 'button', label: 'common:language.label', icon: LanguagesIcon },
              { kind: 'button', label: 'common:theme.switchToDark', icon: MoonIcon },
              { kind: 'menu', label: 'common:theme.darkMode', icon: MoonIcon },
              { kind: 'menu', label: 'common:accountArea.title', icon: UserRoundIcon },
              { kind: 'field', label: 'common:theme.label' },
            ],
          },
        ],
      },
      { kind: 'tip', text: 'articles.getting-started.body.tip' },
    ],
    related: ['install-app', 'account-profile', 'offline'],
  },
  {
    id: 'install-app',
    topic: 'getting_started',
    audiences: ['everyone'],
    pose: 'tip',
    blocks: [
      { kind: 'paragraph', text: 'articles.install-app.body.intro' },
      {
        kind: 'platforms',
        tabs: [
          {
            platform: 'android',
            steps: [
              { text: 'articles.install-app.body.android1' },
              { text: 'articles.install-app.body.android2' },
              { text: 'articles.install-app.body.android3' },
              { text: 'articles.install-app.body.android4' },
            ],
          },
          {
            // PLT-04's install sheet renders these steps: keep them in step with its iOS guide.
            platform: 'ios',
            steps: [
              { text: 'articles.install-app.body.ios1' },
              { text: 'articles.install-app.body.ios2' },
              { text: 'articles.install-app.body.ios3' },
              {
                text: 'articles.install-app.body.ios4',
                hints: [
                  {
                    kind: 'menu',
                    label: 'common:accountArea.items.notifications',
                    icon: BellIcon,
                  },
                  {
                    kind: 'button',
                    label: 'platform:notifications.push.enable',
                    icon: BellRingIcon,
                  },
                ],
              },
            ],
          },
          {
            platform: 'desktop',
            steps: [
              { text: 'articles.install-app.body.desktop1' },
              { text: 'articles.install-app.body.desktop2' },
              { text: 'articles.install-app.body.desktop3' },
            ],
          },
        ],
      },
      { kind: 'note', tone: 'info', text: 'articles.install-app.body.note' },
      { kind: 'tip', text: 'articles.install-app.body.tip' },
      {
        kind: 'link',
        to: 'notificationSettings',
        label: 'articles.install-app.body.link',
      },
    ],
    related: ['notifications', 'offline'],
  },
  {
    id: 'offline',
    topic: 'getting_started',
    audiences: ['everyone'],
    pose: 'offline',
    blocks: [
      { kind: 'paragraph', text: 'articles.offline.body.intro' },
      { kind: 'paragraph', text: 'articles.offline.body.works' },
      { kind: 'paragraph', text: 'articles.offline.body.waits' },
      { kind: 'tip', text: 'articles.offline.body.tip' },
      { kind: 'note', tone: 'warning', text: 'articles.offline.body.note' },
    ],
    related: ['offline-clock', 'install-app'],
  },

  // Absensi
  {
    id: 'clock-in-out',
    topic: 'attendance',
    audiences: ['employee'],
    blocks: [
      { kind: 'paragraph', text: 'articles.clock-in-out.body.intro' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.clock-in-out.body.s1', hints: [homeTab] },
          {
            text: 'articles.clock-in-out.body.s2',
            hints: [{ kind: 'button', label: 'attendance:consent.accept' }],
          },
          { text: 'articles.clock-in-out.body.s3', hints: [clockInButton] },
          { text: 'articles.clock-in-out.body.s4' },
          {
            text: 'articles.clock-in-out.body.s5',
            hints: [{ kind: 'button', label: 'common:clockButton.out', icon: LogOutIcon }],
          },
        ],
      },
      { kind: 'paragraph', text: 'articles.clock-in-out.body.accuracy' },
      { kind: 'tip', text: 'articles.clock-in-out.body.tip' },
      { kind: 'note', tone: 'info', text: 'articles.clock-in-out.body.note' },
    ],
    related: ['location-permission', 'offline-clock', 'my-attendance'],
  },
  {
    id: 'location-permission',
    topic: 'attendance',
    audiences: ['employee'],
    blocks: [
      { kind: 'paragraph', text: 'articles.location-permission.body.intro' },
      {
        kind: 'platforms',
        tabs: [
          {
            platform: 'android',
            steps: [
              { text: 'articles.location-permission.body.android1' },
              { text: 'articles.location-permission.body.android2' },
              { text: 'articles.location-permission.body.android3' },
              { text: 'articles.location-permission.body.android4', hints: [clockInButton] },
            ],
          },
          {
            platform: 'ios',
            steps: [
              { text: 'articles.location-permission.body.ios1' },
              { text: 'articles.location-permission.body.ios2' },
              { text: 'articles.location-permission.body.ios3' },
              { text: 'articles.location-permission.body.ios4', hints: [clockInButton] },
            ],
          },
        ],
      },
      { kind: 'paragraph', text: 'articles.location-permission.body.accuracy' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.location-permission.body.a1' },
          { text: 'articles.location-permission.body.a2' },
          {
            text: 'articles.location-permission.body.a3',
            hints: [{ kind: 'button', label: 'attendance:lowAccuracy.retry', icon: RefreshCwIcon }],
          },
        ],
      },
      { kind: 'note', tone: 'info', text: 'articles.location-permission.body.note' },
    ],
    related: ['clock-in-out'],
  },
  {
    id: 'offline-clock',
    topic: 'attendance',
    audiences: ['employee'],
    blocks: [
      { kind: 'paragraph', text: 'articles.offline-clock.body.intro' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.offline-clock.body.s1', hints: [clockInButton] },
          { text: 'articles.offline-clock.body.s2' },
          { text: 'articles.offline-clock.body.s3' },
        ],
      },
      { kind: 'paragraph', text: 'articles.offline-clock.body.rejected' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.offline-clock.body.r1',
            hints: [{ kind: 'button', label: 'attendance:offline.correct' }],
          },
          {
            text: 'articles.offline-clock.body.r2',
            hints: [{ kind: 'button', label: 'attendance:offline.dismiss' }],
          },
        ],
      },
      { kind: 'note', tone: 'warning', text: 'articles.offline-clock.body.note' },
      { kind: 'tip', text: 'articles.offline-clock.body.tip' },
    ],
    related: ['offline', 'attendance-correction'],
  },
  {
    id: 'my-attendance',
    topic: 'attendance',
    audiences: ['employee'],
    blocks: [
      { kind: 'paragraph', text: 'articles.my-attendance.body.intro' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.my-attendance.body.s1', hints: [attendanceTab] },
          {
            text: 'articles.my-attendance.body.s2',
            hints: [
              { kind: 'button', label: 'common:monthSwitcher.previous', icon: ChevronLeftIcon },
            ],
          },
          {
            text: 'articles.my-attendance.body.s3',
            hints: [
              { kind: 'tab', label: 'attendance:days.calendar', icon: CalendarDaysIcon },
              { kind: 'tab', label: 'attendance:days.list', icon: ListIcon },
            ],
          },
          { text: 'articles.my-attendance.body.s4' },
        ],
      },
      { kind: 'paragraph', text: 'articles.my-attendance.body.statuses' },
      { kind: 'paragraph', text: 'articles.my-attendance.body.totals' },
      { kind: 'tip', text: 'articles.my-attendance.body.tip' },
      { kind: 'link', to: 'attendance', label: 'articles.my-attendance.body.link' },
    ],
    related: ['attendance-correction', 'clock-in-out'],
  },
  {
    id: 'attendance-correction',
    topic: 'attendance',
    audiences: ['employee'],
    blocks: [
      { kind: 'paragraph', text: 'articles.attendance-correction.body.intro' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.attendance-correction.body.s1', hints: [attendanceTab] },
          {
            text: 'articles.attendance-correction.body.s2',
            hints: [
              {
                kind: 'button',
                label: 'attendance:days.correction.request',
                icon: ClipboardPenIcon,
              },
            ],
          },
          {
            text: 'articles.attendance-correction.body.s3',
            hints: [
              { kind: 'button', label: 'attendance:corrections.changeTime', icon: PencilIcon },
            ],
          },
          {
            text: 'articles.attendance-correction.body.s4',
            hints: [{ kind: 'button', label: 'attendance:corrections.remove', icon: Trash2Icon }],
          },
          {
            text: 'articles.attendance-correction.body.s5',
            hints: [
              { kind: 'button', label: 'attendance:corrections.addIn', icon: PlusIcon },
              { kind: 'button', label: 'attendance:corrections.addOut', icon: PlusIcon },
            ],
          },
          { text: 'articles.attendance-correction.body.s6' },
          {
            text: 'articles.attendance-correction.body.s7',
            hints: [{ kind: 'button', label: 'attendance:corrections.submit' }],
          },
        ],
      },
      { kind: 'paragraph', text: 'articles.attendance-correction.body.after' },
      { kind: 'note', tone: 'info', text: 'articles.attendance-correction.body.note' },
      { kind: 'tip', text: 'articles.attendance-correction.body.tip' },
      { kind: 'link', to: 'requests', label: 'articles.attendance-correction.body.link' },
    ],
    related: ['my-attendance', 'offline-clock'],
  },

  // Cuti
  {
    id: 'leave-request',
    topic: 'leave',
    audiences: ['employee'],
    blocks: [
      { kind: 'paragraph', text: 'articles.leave-request.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.leave-request.body.s1',
            hints: [leaveMenu, { kind: 'button', label: 'leave:my.newRequest' }],
          },
          {
            text: 'articles.leave-request.body.s2',
            hints: [{ kind: 'button', label: 'leave:request.typeChoose' }],
          },
          {
            text: 'articles.leave-request.body.s3',
            hints: [
              { kind: 'field', label: 'leave:request.start' },
              { kind: 'toggle', label: 'leave:request.halfDay' },
            ],
          },
          { text: 'articles.leave-request.body.s4' },
          {
            text: 'articles.leave-request.body.s5',
            hints: [{ kind: 'field', label: 'leave:request.reason' }],
          },
          {
            text: 'articles.leave-request.body.s6',
            hints: [{ kind: 'button', label: 'leave:request.attachmentChoose' }],
          },
          {
            text: 'articles.leave-request.body.s7',
            hints: [{ kind: 'field', label: 'leave:request.handover' }],
          },
          {
            text: 'articles.leave-request.body.s8',
            hints: [{ kind: 'button', label: 'leave:request.submit' }],
          },
        ],
      },
      { kind: 'paragraph', text: 'articles.leave-request.body.after' },
      { kind: 'tip', text: 'articles.leave-request.body.tip' },
      { kind: 'link', to: 'leave', label: 'articles.leave-request.body.link' },
    ],
    related: ['leave-balance', 'leave-cancel'],
  },
  {
    id: 'leave-balance',
    topic: 'leave',
    audiences: ['employee'],
    blocks: [
      { kind: 'paragraph', text: 'articles.leave-balance.body.intro' },
      { kind: 'paragraph', text: 'articles.leave-balance.body.terms' },
      { kind: 'paragraph', text: 'articles.leave-balance.body.accrual' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.leave-balance.body.s1', hints: [leaveMenu] },
          { text: 'articles.leave-balance.body.s2' },
          { text: 'articles.leave-balance.body.s3' },
        ],
      },
      { kind: 'note', tone: 'warning', text: 'articles.leave-balance.body.note' },
      { kind: 'tip', text: 'articles.leave-balance.body.tip' },
    ],
    related: ['leave-request', 'leave-cancel'],
  },
  {
    id: 'leave-cancel',
    topic: 'leave',
    audiences: ['employee'],
    blocks: [
      { kind: 'paragraph', text: 'articles.leave-cancel.body.pending' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.leave-cancel.body.p1', hints: [leaveMenu] },
          {
            text: 'articles.leave-cancel.body.p2',
            hints: [{ kind: 'button', label: 'leave:detail.withdraw' }],
          },
        ],
      },
      { kind: 'paragraph', text: 'articles.leave-cancel.body.approved' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.leave-cancel.body.a1' },
          {
            text: 'articles.leave-cancel.body.a2',
            hints: [{ kind: 'button', label: 'leave:detail.requestCancellation' }],
          },
          {
            text: 'articles.leave-cancel.body.a3',
            hints: [{ kind: 'button', label: 'leave:detail.cancelSubmit' }],
          },
        ],
      },
      { kind: 'note', tone: 'info', text: 'articles.leave-cancel.body.note' },
    ],
    related: ['leave-request', 'leave-balance'],
  },

  // Persetujuan
  {
    id: 'approvals-inbox',
    topic: 'approvals',
    audiences: ['manager'],
    blocks: [
      { kind: 'paragraph', text: 'articles.approvals-inbox.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.approvals-inbox.body.s1',
            hints: [{ kind: 'tab', label: 'common:nav.items.approvals', icon: ListChecksIcon }],
          },
          {
            text: 'articles.approvals-inbox.body.s2',
            hints: [{ kind: 'tab', label: 'approvals:inbox.views.pending' }],
          },
          {
            text: 'articles.approvals-inbox.body.s3',
            hints: [{ kind: 'button', label: 'approvals:decision.approve', icon: CheckIcon }],
          },
          {
            text: 'articles.approvals-inbox.body.s4',
            hints: [{ kind: 'button', label: 'approvals:decision.reject', icon: XIcon }],
          },
        ],
      },
      { kind: 'paragraph', text: 'articles.approvals-inbox.body.steps' },
      { kind: 'tip', text: 'articles.approvals-inbox.body.tip' },
      { kind: 'note', tone: 'info', text: 'articles.approvals-inbox.body.note' },
      { kind: 'link', to: 'approvals', label: 'articles.approvals-inbox.body.link' },
    ],
    related: ['team-attendance', 'team-leave', 'notifications'],
  },
  {
    id: 'team-attendance',
    topic: 'approvals',
    audiences: ['manager'],
    blocks: [
      { kind: 'paragraph', text: 'articles.team-attendance.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.team-attendance.body.s1',
            hints: [attendanceTab, { kind: 'tab', label: 'attendance:sections.team' }],
          },
          {
            text: 'articles.team-attendance.body.s2',
            hints: [{ kind: 'button', label: 'common:daySwitcher.today' }],
          },
          {
            text: 'articles.team-attendance.body.s3',
            hints: [
              { kind: 'tab', label: 'attendance:team.scopes.direct' },
              { kind: 'tab', label: 'attendance:team.scopes.all' },
            ],
          },
          {
            text: 'articles.team-attendance.body.s4',
            hints: [{ kind: 'button', label: 'attendance:team.filters.late' }],
          },
          {
            text: 'articles.team-attendance.body.s5',
            hints: [{ kind: 'tab', label: 'attendance:team.mapView', icon: MapIcon }],
          },
          { text: 'articles.team-attendance.body.s6' },
        ],
      },
      { kind: 'note', tone: 'info', text: 'articles.team-attendance.body.note' },
      { kind: 'link', to: 'attendance', label: 'articles.team-attendance.body.link' },
    ],
    related: ['approvals-inbox', 'team-leave'],
  },
  {
    id: 'team-leave',
    topic: 'approvals',
    audiences: ['manager'],
    blocks: [
      { kind: 'paragraph', text: 'articles.team-leave.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.team-leave.body.s1',
            hints: [leaveMenu, { kind: 'tab', label: 'leave:area.sections.team' }],
          },
          {
            text: 'articles.team-leave.body.s2',
            hints: [
              { kind: 'tab', label: 'leave:team.week' },
              { kind: 'tab', label: 'leave:team.month' },
            ],
          },
          {
            text: 'articles.team-leave.body.s3',
            hints: [
              { kind: 'tab', label: 'leave:team.scopes.direct' },
              { kind: 'tab', label: 'leave:team.scopes.all' },
            ],
          },
          { text: 'articles.team-leave.body.s4' },
          {
            text: 'articles.team-leave.body.s5',
            hints: [{ kind: 'toggle', label: 'leave:team.includePending' }],
          },
          { text: 'articles.team-leave.body.s6' },
        ],
      },
      { kind: 'note', tone: 'info', text: 'articles.team-leave.body.note' },
      { kind: 'tip', text: 'articles.team-leave.body.tip' },
    ],
    related: ['approvals-inbox', 'team-attendance'],
  },

  // Notifikasi
  {
    id: 'notifications',
    topic: 'notifications',
    audiences: ['everyone'],
    pose: 'notification',
    blocks: [
      { kind: 'paragraph', text: 'articles.notifications.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.notifications.body.s1',
            hints: [{ kind: 'button', label: 'platform:notifications.bell.label', icon: BellIcon }],
          },
          {
            text: 'articles.notifications.body.s2',
            hints: [{ kind: 'tab', label: 'platform:notifications.filters.unread' }],
          },
          { text: 'articles.notifications.body.s3' },
          {
            text: 'articles.notifications.body.s4',
            hints: [
              { kind: 'button', label: 'platform:notifications.markAllRead', icon: CheckCheckIcon },
            ],
          },
        ],
      },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.notifications.body.set1',
            hints: [
              { kind: 'menu', label: 'common:accountArea.items.notifications', icon: BellIcon },
              {
                kind: 'button',
                label: 'platform:notifications.settings.title',
                icon: SettingsIcon,
              },
            ],
          },
          {
            text: 'articles.notifications.body.set2',
            hints: [
              { kind: 'toggle', label: 'platform:notifications.settings.email' },
              { kind: 'toggle', label: 'platform:notifications.settings.push' },
            ],
          },
          {
            text: 'articles.notifications.body.set3',
            hints: [
              { kind: 'button', label: 'platform:notifications.push.enable', icon: BellRingIcon },
            ],
          },
          {
            text: 'articles.notifications.body.set4',
            hints: [{ kind: 'button', label: 'platform:notifications.push.test', icon: SendIcon }],
          },
        ],
      },
      { kind: 'note', tone: 'info', text: 'articles.notifications.body.note' },
      { kind: 'paragraph', text: 'articles.notifications.body.privacy' },
      {
        kind: 'link',
        to: 'notificationSettings',
        label: 'articles.notifications.body.link',
      },
    ],
    related: ['install-app', 'approvals-inbox'],
  },

  // Akun dan keamanan
  {
    id: 'account-profile',
    topic: 'account',
    audiences: ['everyone'],
    blocks: [
      { kind: 'paragraph', text: 'articles.account-profile.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.account-profile.body.s1',
            hints: [{ kind: 'menu', label: 'common:accountArea.title', icon: UserRoundIcon }],
          },
          {
            text: 'articles.account-profile.body.s2',
            hints: [{ kind: 'button', label: 'people:account.photo.add', icon: ImageUpIcon }],
          },
          { text: 'articles.account-profile.body.s3', hints: [saveButton] },
          {
            text: 'articles.account-profile.body.s4',
            hints: [{ kind: 'toggle', label: 'people:account.showPhone' }],
          },
          {
            text: 'articles.account-profile.body.s5',
            hints: [
              { kind: 'field', label: 'people:account.language' },
              { kind: 'button', label: 'common:language.label', icon: LanguagesIcon },
            ],
          },
          {
            text: 'articles.account-profile.body.s6',
            hints: [
              { kind: 'field', label: 'common:theme.label' },
              { kind: 'menu', label: 'common:theme.darkMode', icon: MoonIcon },
              { kind: 'button', label: 'common:theme.switchToDark', icon: MoonIcon },
            ],
          },
        ],
      },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.account-profile.body.c1',
            hints: [
              { kind: 'menu', label: 'common:accountArea.items.companies', icon: Building2Icon },
            ],
          },
          {
            text: 'articles.account-profile.body.c2',
            hints: [{ kind: 'menu', label: 'people:myCompanies.makeDefault', icon: StarIcon }],
          },
        ],
      },
      { kind: 'note', tone: 'info', text: 'articles.account-profile.body.note' },
      { kind: 'link', to: 'account', label: 'articles.account-profile.body.link' },
    ],
    related: ['password', 'sessions', 'privacy'],
  },
  {
    id: 'password',
    topic: 'account',
    audiences: ['everyone'],
    pose: 'security',
    blocks: [
      { kind: 'paragraph', text: 'articles.password.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.password.body.s1',
            hints: [
              { kind: 'menu', label: 'common:accountArea.items.password', icon: KeyRoundIcon },
            ],
          },
          {
            text: 'articles.password.body.s2',
            hints: [{ kind: 'field', label: 'iam:changePassword.current' }],
          },
          {
            text: 'articles.password.body.s3',
            hints: [{ kind: 'field', label: 'iam:newPassword.password' }],
          },
          { text: 'articles.password.body.s4', hints: [saveButton] },
        ],
      },
      { kind: 'paragraph', text: 'articles.password.body.forgot' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.password.body.f1',
            hints: [{ kind: 'button', label: 'iam:login.forgotPassword' }],
          },
          {
            text: 'articles.password.body.f2',
            hints: [{ kind: 'button', label: 'iam:forgotPassword.submit' }],
          },
          { text: 'articles.password.body.f3' },
          { text: 'articles.password.body.f4' },
        ],
      },
      { kind: 'tip', text: 'articles.password.body.tip' },
      { kind: 'note', tone: 'info', text: 'articles.password.body.note' },
      { kind: 'link', to: 'password', label: 'articles.password.body.link' },
    ],
    related: ['two-factor', 'sessions'],
  },
  {
    // The 2FA screens (OPS-05) are described in text only: no hints for UI that may still change.
    id: 'two-factor',
    topic: 'account',
    audiences: ['everyone'],
    pose: 'security',
    blocks: [
      { kind: 'paragraph', text: 'articles.two-factor.body.intro' },
      { kind: 'note', tone: 'info', text: 'articles.two-factor.body.who' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.two-factor.body.s1' },
          { text: 'articles.two-factor.body.s2' },
          { text: 'articles.two-factor.body.s3' },
          { text: 'articles.two-factor.body.s4' },
          { text: 'articles.two-factor.body.s5' },
        ],
      },
      { kind: 'paragraph', text: 'articles.two-factor.body.signin' },
      { kind: 'note', tone: 'warning', text: 'articles.two-factor.body.lost' },
      { kind: 'tip', text: 'articles.two-factor.body.tip' },
    ],
    related: ['password', 'sessions', 'group-users'],
  },
  {
    id: 'sessions',
    topic: 'account',
    audiences: ['everyone'],
    blocks: [
      { kind: 'paragraph', text: 'articles.sessions.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.sessions.body.s1',
            hints: [
              {
                kind: 'menu',
                label: 'common:accountArea.items.sessions',
                icon: MonitorSmartphoneIcon,
              },
            ],
          },
          { text: 'articles.sessions.body.s2' },
          {
            text: 'articles.sessions.body.s3',
            hints: [{ kind: 'button', label: 'iam:sessions.revoke' }],
          },
          {
            text: 'articles.sessions.body.s4',
            hints: [{ kind: 'button', label: 'iam:sessions.revokeOthers', icon: LogOutIcon }],
          },
        ],
      },
      { kind: 'note', tone: 'warning', text: 'articles.sessions.body.note' },
      { kind: 'paragraph', text: 'articles.sessions.body.expiry' },
      { kind: 'link', to: 'sessions', label: 'articles.sessions.body.link' },
    ],
    related: ['password', 'two-factor'],
  },
  {
    // The privacy page (OPS-05) is public and outside the app's links: described in text only.
    id: 'privacy',
    topic: 'account',
    audiences: ['everyone'],
    blocks: [
      { kind: 'paragraph', text: 'articles.privacy.body.intro' },
      { kind: 'paragraph', text: 'articles.privacy.body.location' },
      { kind: 'paragraph', text: 'articles.privacy.body.who' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.privacy.body.s1' },
          { text: 'articles.privacy.body.s2' },
          { text: 'articles.privacy.body.s3' },
        ],
      },
      { kind: 'note', tone: 'info', text: 'articles.privacy.body.note' },
    ],
    related: ['account-profile', 'feedback'],
  },
  {
    // The feedback form lives in the help namespace, which hints cannot name: text only.
    id: 'feedback',
    topic: 'account',
    audiences: ['everyone'],
    blocks: [
      { kind: 'paragraph', text: 'articles.feedback.body.intro' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.feedback.body.s1' },
          { text: 'articles.feedback.body.s2' },
          { text: 'articles.feedback.body.s3' },
          { text: 'articles.feedback.body.s4' },
          { text: 'articles.feedback.body.s5' },
        ],
      },
      { kind: 'paragraph', text: 'articles.feedback.body.context' },
      { kind: 'note', tone: 'warning', text: 'articles.feedback.body.note' },
      { kind: 'tip', text: 'articles.feedback.body.tip' },
      { kind: 'link', to: 'myFeedback', label: 'articles.feedback.body.link' },
    ],
    related: ['privacy'],
  },

  // Admin perusahaan
  {
    id: 'admin-employees',
    topic: 'company_admin',
    audiences: ['hr'],
    blocks: [
      { kind: 'paragraph', text: 'articles.admin-employees.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-employees.body.s1',
            hints: [peopleMenu, { kind: 'button', label: 'people:list.add', icon: UserPlusIcon }],
          },
          { text: 'articles.admin-employees.body.s2' },
          { text: 'articles.admin-employees.body.s3' },
          { text: 'articles.admin-employees.body.s4', hints: [saveButton] },
        ],
      },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-employees.body.e1',
            hints: [{ kind: 'button', label: 'people:detail.edit', icon: PencilIcon }],
          },
          {
            text: 'articles.admin-employees.body.e2',
            hints: [{ kind: 'button', label: 'people:detail.end', icon: UserMinusIcon }],
          },
        ],
      },
      { kind: 'note', tone: 'info', text: 'articles.admin-employees.body.ended' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-employees.body.i1',
            hints: [{ kind: 'button', label: 'people:import.open', icon: FileUpIcon }],
          },
          { text: 'articles.admin-employees.body.i2' },
          {
            text: 'articles.admin-employees.body.i3',
            hints: [{ kind: 'toggle', label: 'people:import.sendInvitations' }],
          },
        ],
      },
      { kind: 'tip', text: 'articles.admin-employees.body.tip' },
    ],
    related: ['admin-invitations', 'admin-organization'],
  },
  {
    id: 'admin-invitations',
    topic: 'company_admin',
    audiences: ['hr'],
    blocks: [
      { kind: 'paragraph', text: 'articles.admin-invitations.body.intro' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.admin-invitations.body.s1', hints: [peopleMenu] },
          {
            text: 'articles.admin-invitations.body.s2',
            hints: [{ kind: 'button', label: 'iam:invitations.send', icon: MailIcon }],
          },
          {
            text: 'articles.admin-invitations.body.s3',
            hints: [{ kind: 'button', label: 'iam:invitations.invite', icon: MailIcon }],
          },
        ],
      },
      { kind: 'paragraph', text: 'articles.admin-invitations.body.statuses' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-invitations.body.r1',
            hints: [{ kind: 'button', label: 'iam:invitations.resend', icon: RotateCwIcon }],
          },
          {
            text: 'articles.admin-invitations.body.r2',
            hints: [{ kind: 'button', label: 'iam:invitations.revoke', icon: XIcon }],
          },
        ],
      },
      { kind: 'note', tone: 'info', text: 'articles.admin-invitations.body.note' },
    ],
    related: ['admin-employees', 'getting-started'],
  },
  {
    id: 'admin-organization',
    topic: 'company_admin',
    audiences: ['hr'],
    blocks: [
      { kind: 'paragraph', text: 'articles.admin-organization.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-organization.body.s1',
            hints: [
              { kind: 'menu', label: 'common:nav.items.workLocations', icon: MapPinIcon },
              { kind: 'button', label: 'org:locations.add', icon: PlusIcon },
            ],
          },
          {
            text: 'articles.admin-organization.body.s2',
            hints: [
              {
                kind: 'button',
                label: 'org:locations.form.useCurrentLocation',
                icon: LocateFixedIcon,
              },
            ],
          },
          {
            text: 'articles.admin-organization.body.s3',
            hints: [
              { kind: 'menu', label: 'common:nav.items.departments', icon: FolderTreeIcon },
              { kind: 'button', label: 'org:departments.add', icon: PlusIcon },
            ],
          },
          {
            text: 'articles.admin-organization.body.s4',
            hints: [
              { kind: 'menu', label: 'common:nav.items.positions', icon: BriefcaseIcon },
              { kind: 'button', label: 'org:positions.add', icon: PlusIcon },
            ],
          },
        ],
      },
      { kind: 'paragraph', text: 'articles.admin-organization.body.locations' },
      { kind: 'note', tone: 'info', text: 'articles.admin-organization.body.note' },
      { kind: 'tip', text: 'articles.admin-organization.body.tip' },
    ],
    related: ['admin-employees', 'admin-schedules'],
  },
  {
    id: 'admin-schedules',
    topic: 'company_admin',
    audiences: ['hr'],
    blocks: [
      { kind: 'paragraph', text: 'articles.admin-schedules.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-schedules.body.s1',
            hints: [
              { kind: 'menu', label: 'common:nav.items.schedules', icon: CalendarClockIcon },
              { kind: 'button', label: 'attendance:schedules.add', icon: PlusIcon },
            ],
          },
          {
            text: 'articles.admin-schedules.body.s2',
            hints: [{ kind: 'field', label: 'attendance:schedules.form.type' }],
          },
          {
            text: 'articles.admin-schedules.body.s3',
            hints: [
              { kind: 'button', label: 'attendance:schedules.assignAction', icon: UserPlusIcon },
            ],
          },
        ],
      },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-schedules.body.h1',
            hints: [{ kind: 'menu', label: 'common:nav.items.holidays', icon: CalendarDaysIcon }],
          },
          {
            text: 'articles.admin-schedules.body.h2',
            hints: [{ kind: 'button', label: 'attendance:holidays.addCompany', icon: PlusIcon }],
          },
          {
            text: 'articles.admin-schedules.body.h3',
            hints: [
              { kind: 'toggle', label: 'attendance:holidays.columns.observed' },
              { kind: 'button', label: 'attendance:holidays.observance.save' },
            ],
          },
        ],
      },
      {
        kind: 'steps',
        items: [
          { text: 'articles.admin-schedules.body.p1', hints: [attendancePolicyMenu] },
          { text: 'articles.admin-schedules.body.p2', hints: [saveButton] },
        ],
      },
      { kind: 'tip', text: 'articles.admin-schedules.body.tip' },
      { kind: 'note', tone: 'warning', text: 'articles.admin-schedules.body.note' },
    ],
    related: ['admin-attendance', 'admin-organization', 'group-holidays'],
  },
  {
    id: 'admin-attendance',
    topic: 'company_admin',
    audiences: ['hr'],
    blocks: [
      { kind: 'paragraph', text: 'articles.admin-attendance.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-attendance.body.s1',
            hints: [attendanceTab, { kind: 'tab', label: 'attendance:sections.reports' }],
          },
          {
            text: 'articles.admin-attendance.body.s2',
            hints: [
              { kind: 'tab', label: 'attendance:reports.views.recap' },
              { kind: 'tab', label: 'attendance:reports.views.daily' },
              { kind: 'tab', label: 'attendance:reports.views.events' },
            ],
          },
          { text: 'articles.admin-attendance.body.s3' },
          {
            text: 'articles.admin-attendance.body.s4',
            hints: [
              { kind: 'button', label: 'attendance:reports.export.button', icon: DownloadIcon },
            ],
          },
        ],
      },
      { kind: 'note', tone: 'info', text: 'articles.admin-attendance.body.limits' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.admin-attendance.body.f1' },
          {
            text: 'articles.admin-attendance.body.f2',
            hints: [
              { kind: 'button', label: 'attendance:hrClockOut.open', icon: ClipboardPenIcon },
            ],
          },
          {
            text: 'articles.admin-attendance.body.f3',
            hints: [
              {
                kind: 'button',
                label: 'attendance:days.correction.hrOpen',
                icon: FilePenLineIcon,
              },
            ],
          },
          {
            text: 'articles.admin-attendance.body.f4',
            hints: [{ kind: 'tab', label: 'attendance:sections.corrections' }],
          },
        ],
      },
      { kind: 'paragraph', text: 'articles.admin-attendance.body.hr' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-attendance.body.r1',
            hints: [
              attendancePolicyMenu,
              { kind: 'button', label: 'attendance:policy.recompute', icon: RefreshCwIcon },
            ],
          },
          {
            text: 'articles.admin-attendance.body.r2',
            hints: [{ kind: 'button', label: 'attendance:recompute.submit' }],
          },
        ],
      },
    ],
    related: ['admin-schedules', 'attendance-correction', 'team-attendance'],
  },
  {
    id: 'admin-approval-flows',
    topic: 'company_admin',
    audiences: ['hr'],
    blocks: [
      { kind: 'paragraph', text: 'articles.admin-approval-flows.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-approval-flows.body.s1',
            hints: [{ kind: 'menu', label: 'common:nav.items.approvalFlows', icon: GitBranchIcon }],
          },
          {
            text: 'articles.admin-approval-flows.body.s2',
            hints: [{ kind: 'button', label: 'approvals:editor.add', icon: PlusIcon }],
          },
          { text: 'articles.admin-approval-flows.body.s3' },
          {
            text: 'articles.admin-approval-flows.body.s4',
            hints: [{ kind: 'field', label: 'approvals:preview.employee' }],
          },
          { text: 'articles.admin-approval-flows.body.s5', hints: [saveButton] },
        ],
      },
      { kind: 'paragraph', text: 'articles.admin-approval-flows.body.rules' },
      { kind: 'note', tone: 'info', text: 'articles.admin-approval-flows.body.note' },
      { kind: 'tip', text: 'articles.admin-approval-flows.body.tip' },
    ],
    related: ['approvals-inbox', 'admin-access'],
  },
  {
    id: 'admin-leave',
    topic: 'company_admin',
    audiences: ['hr'],
    blocks: [
      { kind: 'paragraph', text: 'articles.admin-leave.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-leave.body.s1',
            hints: [
              { kind: 'menu', label: 'common:nav.items.leaveSettings', icon: SlidersVerticalIcon },
            ],
          },
          {
            text: 'articles.admin-leave.body.s2',
            hints: [{ kind: 'button', label: 'leave:types.add', icon: PlusIcon }],
          },
          { text: 'articles.admin-leave.body.s3' },
          {
            text: 'articles.admin-leave.body.s4',
            hints: [{ kind: 'button', label: 'leave:type.markReviewed', icon: BadgeCheckIcon }],
          },
        ],
      },
      { kind: 'note', tone: 'warning', text: 'articles.admin-leave.body.note' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-leave.body.m1',
            hints: [leaveMenu, { kind: 'tab', label: 'leave:area.sections.manage' }],
          },
          {
            text: 'articles.admin-leave.body.m2',
            hints: [{ kind: 'button', label: 'leave:manage.actions.import', icon: FileUpIcon }],
          },
          {
            text: 'articles.admin-leave.body.m3',
            hints: [{ kind: 'button', label: 'leave:manage.actions.bulkGrant', icon: GiftIcon }],
          },
          {
            text: 'articles.admin-leave.body.m4',
            hints: [{ kind: 'button', label: 'leave:manage.employee.adjust', icon: PencilIcon }],
          },
          {
            text: 'articles.admin-leave.body.m5',
            hints: [
              { kind: 'button', label: 'leave:manage.actions.record', icon: ClipboardPlusIcon },
            ],
          },
        ],
      },
      { kind: 'paragraph', text: 'articles.admin-leave.body.ledger' },
      { kind: 'tip', text: 'articles.admin-leave.body.tip' },
    ],
    related: ['leave-balance', 'admin-approval-flows'],
  },
  {
    id: 'admin-access',
    topic: 'company_admin',
    audiences: ['hr'],
    blocks: [
      { kind: 'paragraph', text: 'articles.admin-access.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-access.body.s1',
            hints: [
              { kind: 'menu', label: 'common:nav.items.companyAccess', icon: KeyRoundIcon },
              { kind: 'button', label: 'iam:companyAccess.add', icon: UserPlusIcon },
            ],
          },
          { text: 'articles.admin-access.body.s2' },
          {
            text: 'articles.admin-access.body.s3',
            hints: [{ kind: 'button', label: 'iam:companyAccess.grant' }],
          },
          {
            text: 'articles.admin-access.body.s4',
            hints: [{ kind: 'button', label: 'iam:companyAccess.revoke' }],
          },
        ],
      },
      { kind: 'note', tone: 'info', text: 'articles.admin-access.body.note' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.admin-access.body.a1',
            hints: [{ kind: 'menu', label: 'common:nav.items.companyAudit', icon: HistoryIcon }],
          },
          { text: 'articles.admin-access.body.a2' },
        ],
      },
      { kind: 'note', tone: 'warning', text: 'articles.admin-access.body.mfa' },
    ],
    related: ['two-factor', 'admin-approval-flows'],
  },

  // Admin grup
  {
    id: 'group-companies',
    topic: 'group_admin',
    audiences: ['group_admin'],
    blocks: [
      { kind: 'paragraph', text: 'articles.group-companies.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.group-companies.body.s1',
            hints: [
              groupAreaMenu,
              { kind: 'tab', label: 'common:nav.items.groupCompanies', icon: Building2Icon },
            ],
          },
          {
            text: 'articles.group-companies.body.s2',
            hints: [{ kind: 'button', label: 'org:companies.add', icon: PlusIcon }],
          },
          { text: 'articles.group-companies.body.s3', hints: [saveButton] },
          {
            text: 'articles.group-companies.body.s4',
            hints: [
              { kind: 'tab', label: 'org:companies.detail.admins' },
              { kind: 'button', label: 'org:companies.admins.assign', icon: UserPlusIcon },
            ],
          },
        ],
      },
      { kind: 'note', tone: 'warning', text: 'articles.group-companies.body.code' },
      { kind: 'paragraph', text: 'articles.group-companies.body.archive' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.group-companies.body.a1',
            hints: [{ kind: 'button', label: 'org:companies.archive.action', icon: ArchiveIcon }],
          },
          { text: 'articles.group-companies.body.a2' },
        ],
      },
      { kind: 'tip', text: 'articles.group-companies.body.tip' },
    ],
    related: ['group-users', 'admin-access'],
  },
  {
    id: 'group-users',
    topic: 'group_admin',
    audiences: ['group_admin'],
    blocks: [
      { kind: 'paragraph', text: 'articles.group-users.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.group-users.body.s1',
            hints: [
              groupAreaMenu,
              { kind: 'tab', label: 'common:nav.items.groupUsers', icon: UsersRoundIcon },
            ],
          },
          {
            text: 'articles.group-users.body.s2',
            hints: [{ kind: 'field', label: 'iam:groupUsers.search' }],
          },
          {
            text: 'articles.group-users.body.s3',
            hints: [{ kind: 'button', label: 'iam:groupUsers.revokeAll', icon: LogOutIcon }],
          },
          {
            text: 'articles.group-users.body.s4',
            hints: [{ kind: 'button', label: 'iam:groupUsers.disable', icon: BanIcon }],
          },
          {
            text: 'articles.group-users.body.s5',
            hints: [{ kind: 'button', label: 'iam:groupUsers.enable', icon: CircleCheckIcon }],
          },
        ],
      },
      { kind: 'paragraph', text: 'articles.group-users.body.mfa' },
      { kind: 'note', tone: 'warning', text: 'articles.group-users.body.note' },
    ],
    related: ['group-companies', 'two-factor'],
  },
  {
    id: 'group-holidays',
    topic: 'group_admin',
    audiences: ['group_admin'],
    blocks: [
      { kind: 'paragraph', text: 'articles.group-holidays.body.intro' },
      {
        kind: 'steps',
        items: [
          {
            text: 'articles.group-holidays.body.s1',
            hints: [
              groupAreaMenu,
              { kind: 'tab', label: 'common:nav.items.groupHolidays', icon: CalendarDaysIcon },
            ],
          },
          {
            text: 'articles.group-holidays.body.s2',
            hints: [{ kind: 'field', label: 'attendance:holidays.year' }],
          },
          {
            text: 'articles.group-holidays.body.s3',
            hints: [{ kind: 'button', label: 'attendance:holidays.addGroup', icon: PlusIcon }],
          },
          { text: 'articles.group-holidays.body.s4' },
          { text: 'articles.group-holidays.body.s5', hints: [saveButton] },
        ],
      },
      { kind: 'paragraph', text: 'articles.group-holidays.body.effect' },
      { kind: 'note', tone: 'info', text: 'articles.group-holidays.body.note' },
      { kind: 'tip', text: 'articles.group-holidays.body.tip' },
    ],
    related: ['admin-schedules'],
  },
  {
    // "Masukan" and "Status sistem" (OPS-04, OPS-06) are described in text only.
    id: 'group-operations',
    topic: 'group_admin',
    audiences: ['group_admin'],
    blocks: [
      { kind: 'paragraph', text: 'articles.group-operations.body.intro' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.group-operations.body.f1', hints: [groupAreaMenu] },
          { text: 'articles.group-operations.body.f2' },
          { text: 'articles.group-operations.body.f3' },
          { text: 'articles.group-operations.body.f4' },
          { text: 'articles.group-operations.body.f5' },
        ],
      },
      { kind: 'note', tone: 'info', text: 'articles.group-operations.body.note' },
      {
        kind: 'steps',
        items: [
          { text: 'articles.group-operations.body.st1', hints: [groupAreaMenu] },
          { text: 'articles.group-operations.body.st2' },
          { text: 'articles.group-operations.body.st3' },
        ],
      },
      { kind: 'paragraph', text: 'articles.group-operations.body.states' },
    ],
    related: ['feedback'],
  },
]
