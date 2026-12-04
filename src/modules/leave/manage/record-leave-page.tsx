import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useGetEmployee } from '@/api/generated/endpoints/employees/employees'
import { recordEmployeeLeave, useListLeaveTypes } from '@/api/generated/endpoints/leave/leave'
import type { LeaveType } from '@/api/generated/model'
import { useActiveCompany } from '@/app/navigation'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { invalidateApprovals } from '@/modules/approvals/use-approvals-summary'
import { useCan } from '@/modules/iam/permissions'
import { EmployeePickerField, type PickedEmployee } from '@/modules/people/employee-picker'
import { LeaveRequestForm } from '../requests/leave-request-form'
import type { RequestableType } from '../requests/pickers'
import { invalidateLeave, NOTE_MAX, NOTE_MIN } from './adjust-sheet'
import { ManageBackLink } from './employee-leave-page'

/** A company leave type as the request form lists it: HR may record any active type. */
export function requestableOf(type: LeaveType): RequestableType {
  const { policy } = type
  return {
    id: type.id,
    code: type.code,
    name: type.name,
    color: type.color,
    category: type.category,
    description: type.description,
    paid: type.paid,
    ruleLine: type.ruleLine,
    eligible: true,
    eligibleFrom: '1900-01-01',
    rules: {
      tracksBalance: policy.tracksBalance,
      counting: policy.counting,
      allowHalfDay: policy.allowHalfDay,
      minNoticeDays: policy.minNoticeDays,
      maxBackdateDays: policy.maxBackdateDays,
      maxDaysPerRequest: policy.maxDaysPerRequest,
      periodLimitDays: policy.periodLimitDays,
      periodLimitUnit: policy.periodLimitUnit,
      attachmentMode: policy.attachmentMode,
      attachmentRequiredFromDays: policy.attachmentRequiredFromDays,
      eligibleGender: policy.eligibleGender,
    },
  }
}

/**
 * "Catat cuti pegawai" (`/$company/leave/manage/record`, LEV-08, `leave.request.manage`): the
 * LEV-04 form with the employee first and a required "Catatan HR". The leave is approved at once,
 * without the approval flow, and the notice, backdating and attachment rules are skipped.
 */
export function RecordLeavePage({ employeeId }: { employeeId?: string }) {
  const { t } = useTranslation('leave')
  const company = useActiveCompany()
  const can = useCan()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const allowed = Boolean(company && can('leave.request.manage', company.id))
  const types = useListLeaveTypes(undefined, { query: { enabled: allowed } })
  const given = useGetEmployee(employeeId ?? '', { query: { enabled: Boolean(employeeId) } })
  const [picked, setPicked] = useState<PickedEmployee | null>(null)
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState<string>()
  const employee: PickedEmployee | null =
    picked ??
    (given.data
      ? {
          id: given.data.id,
          fullName: given.data.person.fullName,
          employeeNo: given.data.employeeNo,
        }
      : null)

  if (!allowed) {
    return (
      <>
        <ManageBackLink />
        <PageHeader title={t('manage.record.title')} />
        <NoAccessState />
      </>
    )
  }
  return (
    <QueryStates
      query={types}
      loading={<Skeleton className="h-96 w-full rounded-xl" aria-busy="true" />}
    >
      {types.data && (
        <LeaveRequestForm
          title={t('manage.record.title')}
          description={t('manage.record.description')}
          backTo={<ManageBackLink />}
          types={types.data.filter((type) => !type.archived).map(requestableOf)}
          before={
            <EmployeePickerField
              label={t('manage.record.employee')}
              value={employee}
              onChange={setPicked}
              required
            />
          }
          after={
            <FormField
              label={t('manage.record.hrNote')}
              description={t('manage.adjust.noteHint', {
                count: note.length,
                max: NOTE_MAX,
                min: NOTE_MIN,
              })}
              error={noteError}
              required
            >
              <Textarea
                rows={3}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(event) => {
                  setNote(event.target.value)
                  setNoteError(undefined)
                }}
                onBlur={() => {
                  if (note.trim().length > 0 && note.trim().length < NOTE_MIN) {
                    setNoteError(t('manage.record.hrNoteTooShort', { min: NOTE_MIN }))
                  }
                }}
              />
            </FormField>
          }
          ready={employee !== null && note.trim().length >= NOTE_MIN}
          submitLabel={t('manage.record.submit')}
          previewFor={employee?.id ?? null}
          skipAttachment
          submit={async (values, idempotencyKey) => {
            return recordEmployeeLeave(
              employee?.id ?? '',
              {
                leaveTypeId: values.type?.id ?? '',
                startDate: values.startDate,
                endDate: values.endDate,
                halfDayPart: values.halfDay ? values.halfDayPart : null,
                reason: values.reason.trim(),
                attachmentFileId: values.attachment?.id ?? null,
                handoverEmployeeId: values.handover?.employeeId ?? null,
                hrNote: note.trim(),
              },
              { headers: { 'Idempotency-Key': idempotencyKey } },
            )
          }}
          onSubmitted={(saved) => {
            toast.success(t('manage.record.recorded', { name: employee?.fullName ?? '' }))
            void invalidateLeave(queryClient)
            void invalidateApprovals(queryClient)
            void navigate({
              to: '/$company/leave/requests/$requestId',
              params: { company: company?.code.toLowerCase() ?? '', requestId: saved.id },
              replace: true,
            })
          }}
        />
      )}
    </QueryStates>
  )
}
