import { MARKETING_TAGLINE, marketingTaglineParts } from '../content/marketingContent'

/**
 * Brand signature — only on bottom CTA band and footer (never in the nav logo).
 * @param {'cta' | 'footer'} variant
 */
export function BrandTagline({ variant }) {
  const parts = marketingTaglineParts()

  return (
    <p
      className={`brand-tagline brand-tagline--${variant}`}
      aria-label={`${MARKETING_TAGLINE}`}
    >
      {variant === 'cta' ? (
        <>
          <span className="brand-tagline__rule" aria-hidden />
          <span className="brand-tagline__parts">
            {parts.map((part, index) => (
              <span key={part} className="brand-tagline__part">
                {index > 0 ? <span className="brand-tagline__sep" aria-hidden> · </span> : null}
                {part}
              </span>
            ))}
          </span>
        </>
      ) : (
        <span className="brand-tagline__parts">
          {parts.map((part, index) => (
            <span key={part}>
              {index > 0 ? <span className="brand-tagline__sep" aria-hidden> · </span> : null}
              {part}
            </span>
          ))}
          <span className="brand-tagline__end" aria-hidden>
            .
          </span>
        </span>
      )}
    </p>
  )
}