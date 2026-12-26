type Props = { compact?: boolean; inverted?: boolean }

export default function BrandMark({ compact = false, inverted = false }: Props) {
  return (
    <span className="gf-brand" aria-label="GLOW FOREVER">
      <span className={`gf-symbol ${inverted ? 'gf-symbol-inverted' : ''}`} aria-hidden="true">
        <svg viewBox="0 0 44 44" fill="none">
          <circle cx="22" cy="22" r="20" stroke="currentColor" strokeWidth="1" />
          <path d="M22 8C22 8 13.8 17.8 13.8 25.1C13.8 30 17.5 34 22 34C26.5 34 30.2 30 30.2 25.1C30.2 17.8 22 8 22 8Z" stroke="currentColor" strokeWidth="1.4" />
          <path d="M18 24.8C18.7 27.8 20.2 29.4 22.9 30" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
        </svg>
      </span>
      {!compact && <span className="gf-wordmark">GLOW FOREVER</span>}
      {compact && <span className="gf-wordmark gf-wordmark-compact">GLOW FOREVER</span>}
    </span>
  )
}
