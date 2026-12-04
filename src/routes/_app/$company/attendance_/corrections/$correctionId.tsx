import { createFileRoute } from '@tanstack/react-router'
import { CorrectionDetailPage } from '@/modules/attendance/corrections/correction-page'

/** One attendance correction (ATT-12), a full page outside the Absensi tabs. */
export const Route = createFileRoute('/_app/$company/attendance_/corrections/$correctionId')({
  component: CorrectionRoute,
})

function CorrectionRoute() {
  const { correctionId } = Route.useParams()
  return <CorrectionDetailPage key={correctionId} correctionId={correctionId} />
}
