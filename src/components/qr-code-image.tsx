import { cn } from '@/lib/utils'

interface QrCodeImageProps {
  /** The QR code as a `data:image/svg+xml;base64,…` URL, drawn by the API (OPS-05, ADR 0016). */
  src: string
  /** What it is for, for example "Kode QR untuk aplikasi autentikator". */
  alt: string
  className?: string
}

/**
 * A QR code from the API, 200 px, always dark on white with a quiet zone, so authenticator apps
 * read it in the dark theme too. The web draws nothing itself: no QR library in the bundle.
 */
export function QrCodeImage({ src, alt, className }: QrCodeImageProps) {
  return (
    <div className={cn('w-fit rounded-xl bg-white p-3 ring-1 ring-foreground/10', className)}>
      <img src={src} alt={alt} width={200} height={200} className="size-50" />
    </div>
  )
}
