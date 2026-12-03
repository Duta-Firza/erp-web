import { useTranslation } from 'react-i18next'
import { type EmployeeImport, ImportColumn, type ImportRowError } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { formatMegabytes, uploadRules } from '@/modules/platform/files/upload-rules'

function isColumn(value: unknown): value is ImportColumn {
  return Object.values(ImportColumn).some((column) => column === value)
}

/** The columns named in `errorDetail.missingColumns` (IMPORT_MISSING_COLUMNS). */
export function missingColumnsOf(item: Pick<EmployeeImport, 'errorDetail'>): ImportColumn[] {
  const missing = item.errorDetail?.missingColumns
  return Array.isArray(missing) ? missing.filter(isColumn) : []
}

/**
 * The import's messages (PPL-04): the API sends codes only, so every row error, file failure and
 * upload problem is translated here.
 */
export function useImportMessages() {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const column = (field: ImportColumn) => t(`import.columns.${field}`)
  return {
    /** "Email: alamat email tidak valid." */
    rowError: (error: ImportRowError) =>
      t(`import.rowErrors.${error.code}`, { field: column(error.field) }),
    /** Why a whole file failed. */
    fileError: (item: Pick<EmployeeImport, 'errorCode' | 'errorDetail'>) => {
      switch (item.errorCode) {
        case 'IMPORT_MISSING_COLUMNS': {
          const missing = missingColumnsOf(item)
          return missing.length > 0
            ? t('import.missingColumns', { columns: missing.join(', ') })
            : t('import.fileErrors.IMPORT_MISSING_COLUMNS')
        }
        case 'IMPORT_FILE_INVALID':
        case 'IMPORT_EMPTY':
        case 'IMPORT_TOO_MANY_ROWS':
        case 'IMPORT_FAILED':
        case 'IMPORT_STALLED':
          return t(`import.fileErrors.${item.errorCode}`)
        default:
          return t('import.failedDescription')
      }
    },
    /** A failed upload or start. */
    startError: (error: unknown) => {
      if (!isApiProblem(error)) return problemMessage(tc, error)
      switch (error.code) {
        case 'FILE_TYPE_NOT_ALLOWED':
          return t('import.upload.typeNotAllowed')
        case 'FILE_TOO_LARGE':
          return t('import.upload.tooLarge', {
            size: formatMegabytes(uploadRules.import.maxBytes),
          })
        case 'FILE_EMPTY':
          return t('import.upload.empty')
        case 'FILE_CONTENT_MISMATCH':
          return t('import.upload.contentMismatch')
        case 'UPLOAD_FAILED':
          return t('import.upload.uploadFailed')
        case 'IMPORT_IN_PROGRESS':
          return t('import.inProgress')
        default:
          return problemMessage(tc, error)
      }
    },
  }
}
