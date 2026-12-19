import { Flower2 } from 'lucide-react'

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <a className={`brand${light ? ' brand-light' : ''}`} href="/" aria-label="Samanvaya home">
      <span className="brand-mark" aria-hidden="true">
        <Flower2 size={26} strokeWidth={1.35} />
      </span>
      <span className="brand-name">samanvaya</span>
    </a>
  )
}
