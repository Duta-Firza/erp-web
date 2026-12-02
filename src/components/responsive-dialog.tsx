import type { ReactNode } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'

interface ResponsiveDialogProps {
  title: string
  description?: string
  /** The element that opens it, for uncontrolled use. */
  trigger?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  children?: ReactNode
  /** Actions. Stacked full width on mobile, right-aligned on larger screens. */
  footer?: ReactNode
}

/** A bottom sheet on mobile and a centred dialog from 768px (see components/ui/dialog.tsx). */
export function ResponsiveDialog({
  title,
  description,
  trigger,
  open,
  onOpenChange,
  children,
  footer,
}: ResponsiveDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent {...(description ? {} : { 'aria-describedby': undefined })}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
        {footer && <DialogFooter>{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  )
}
