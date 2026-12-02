import { createFileRoute } from '@tanstack/react-router'
import { AccountPage } from '@/modules/people/account/account-page'

/** "Akun saya" (PPL-05): photo, name, phone, language and the directory setting, plus the links. */
export const Route = createFileRoute('/_app/account/')({
  component: AccountPage,
})
