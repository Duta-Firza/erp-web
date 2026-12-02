import { useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { problemFieldErrors } from '@/api/field-errors'
import {
  getGetGroupCompanyQueryKey,
  getListCompaniesQueryKey,
  useArchiveCompany,
} from '@/api/generated/endpoints/group/group'
import { getGetMeQueryKey } from '@/api/generated/endpoints/me/me'
import type { Company } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface ArchiveCompanyDialogProps {
  company: Company
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Archive confirmation (ORG-02): the user types the company code first. A bottom sheet on mobile,
 * an alert dialog from 768px.
 */
export function ArchiveCompanyDialog({ company, open, onOpenChange }: ArchiveCompanyDialogProps) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const formId = useId()
  const [confirmCode, setConfirmCode] = useState('')
  const [error, setError] = useState<string>()
  const archive = useArchiveCompany()
  const matches = confirmCode.trim().toUpperCase() === company.code

  const close = (next: boolean) => {
    if (!next) {
      setConfirmCode('')
      setError(undefined)
    }
    onOpenChange(next)
  }

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!matches) {
      setError(tc('errors.COMPANY_CONFIRM_CODE_MISMATCH'))
      return
    }
    try {
      const archived = await archive.mutateAsync({
        id: company.id,
        data: { confirmCode: confirmCode.trim().toUpperCase() },
      })
      queryClient.setQueryData(getGetGroupCompanyQueryKey(company.id), archived)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListCompaniesQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }),
      ])
      toast.success(t('companies.archive.done', { name: company.displayName }))
      close(false)
    } catch (caught) {
      if (problemFieldErrors(caught).confirmCode) {
        setError(tc('errors.COMPANY_CONFIRM_CODE_MISMATCH'))
        return
      }
      toast.error(problemMessage(tc, caught))
      close(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={close}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('companies.archive.title', { name: company.displayName })}
          </AlertDialogTitle>
          <AlertDialogDescription>{t('companies.archive.description')}</AlertDialogDescription>
        </AlertDialogHeader>
        <form id={formId} noValidate onSubmit={onSubmit}>
          <FormField
            label={t('companies.archive.confirmLabel', { code: company.code })}
            error={error}
          >
            <Input
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="font-mono uppercase"
              value={confirmCode}
              onChange={(event) => {
                setConfirmCode(event.target.value)
                setError(undefined)
              }}
            />
          </FormField>
        </form>
        <AlertDialogFooter>
          <AlertDialogCancel>{tc('actions.cancel')}</AlertDialogCancel>
          <Button
            type="submit"
            form={formId}
            variant="destructive"
            disabled={!matches || archive.isPending}
          >
            {t('companies.archive.action')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
