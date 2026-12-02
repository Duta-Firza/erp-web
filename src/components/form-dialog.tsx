import type { ReactNode } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface FormDialogProps {
  title: string
  description?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The form fields. The form element itself goes here, with an `id` the footer buttons use. */
  children: ReactNode
  /** Usually Cancel and Save (`<Button type="submit" form="…">`). Always visible. */
  footer: ReactNode
}

/**
 * A form in a dialog: a full-screen form with the actions pinned at the bottom on mobile, and a
 * centred dialog from 768px (docs/03-design/responsive-layout.md, "Inline form in panel").
 * The fields scroll; the title and the actions stay in place.
 */
export function FormDialog({
  title,
  description,
  open,
  onOpenChange,
  children,
  footer,
}: FormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        {...(description ? {} : { 'aria-describedby': undefined })}
        className="flex flex-col gap-0 overflow-hidden p-0 max-md:h-dvh max-md:max-h-dvh max-md:rounded-none max-md:pt-(--safe-top) md:p-0"
      >
        <DialogHeader className="px-4 pt-5 pb-4 md:px-6 md:pt-6">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-1 pb-6 md:px-6">{children}</div>
        <DialogFooter className="border-t px-4 pt-3 pb-[max(--spacing(3),var(--safe-bottom))] md:px-6 md:pb-4">
          {footer}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
