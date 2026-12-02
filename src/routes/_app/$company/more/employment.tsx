import { createFileRoute } from '@tanstack/react-router'
import { MyEmploymentPage } from '@/modules/people/my-employment-page'

export const Route = createFileRoute('/_app/$company/more/employment')({
  component: MyEmploymentPage,
})
