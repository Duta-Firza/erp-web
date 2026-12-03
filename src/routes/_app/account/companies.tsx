import { createFileRoute } from '@tanstack/react-router'
import { MyCompaniesPage } from '@/modules/people/account/my-companies-page'

/** "Perusahaan saya" (PPL-02): the companies the user can open, and the default one. */
export const Route = createFileRoute('/_app/account/companies')({
  component: MyCompaniesPage,
})
