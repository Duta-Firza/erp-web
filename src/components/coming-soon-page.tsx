import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'

interface ComingSoonPageProps {
  title: string
  description: string
  message: string
  icon: LucideIcon
}

/** Placeholder for a section whose feature has not shipped yet. */
export function ComingSoonPage({ title, description, message, icon }: ComingSoonPageProps) {
  const { t } = useTranslation()
  return (
    <>
      <PageHeader title={title} description={description} />
      <EmptyState icon={icon} title={t('states.comingSoon')} description={message} />
    </>
  )
}
