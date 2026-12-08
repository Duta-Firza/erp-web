import { isIosDevice } from '@/modules/platform/notifications/push-device'
import type { HelpPlatform } from './content/types'

/** The platform tab "Pasang aplikasi" opens first: iPhone/iPad, Android, or a computer. */
export function detectPlatform(nav: Navigator = navigator): HelpPlatform {
  if (isIosDevice(nav)) return 'ios'
  if (/Android/i.test(nav.userAgent)) return 'android'
  return 'desktop'
}
