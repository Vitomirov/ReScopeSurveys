import { MARKETING_TAGLINE, marketingTaglineParts } from '../content/marketingContent'

/**
 * Brand signature — bottom CTA band and footer (never in the nav logo).
 * @param {'cta' | 'footer'} variant
 */
export function BrandTagline({ variant }) {
  const parts = marketingTaglineParts()
  const isCta = variant === 'cta'

  return (
    <p
      className={`brand-tagline brand-tagline--${variant}`}
      aria-label={`${MARKETING_TAGLINE}`}
    >
      {isCta ? <span className="brand-tagline__rule" aria-hidden /> : null}
      <span className="brand-tagline__parts">
        {parts.map((part, index) => (
          <span key={part}>
            {index > 0 ? <span className="brand-tagline__sep" aria-hidden> · </span> : null}
            {part}
          </span>
        ))}
        {!isCta ? (
          <span className="brand-tagline__end" aria-hidden>
            .
          </span>
        ) : null}
      </span>
    </p>
  )
}