import { MARKETING_FINAL_CTA } from '../content/marketingContent'
import { Button } from './Button'

export function FinalCta({ isAuthenticated }) {
  const { primaryCta, secondaryCta } = MARKETING_FINAL_CTA

  return (
    <section className="cta-final" id={MARKETING_FINAL_CTA.id}>
      <div className="wrap">
        <div className="cta-final__copy">
          <div className="cta-final__eyebrow">{MARKETING_FINAL_CTA.eyebrow}</div>
          <h2>{MARKETING_FINAL_CTA.title}</h2>
          <p>{MARKETING_FINAL_CTA.body}</p>
        </div>
        <div className="cta-final__actions">
          <Button
            ctaId={primaryCta.ctaId}
            label={primaryCta.label}
            variant="on-dark"
            className="cta-final__btn-primary"
            isAuthenticated={isAuthenticated}
          />
          <Button
            ctaId={secondaryCta.ctaId}
            label={secondaryCta.label}
            variant="ghost"
            className="cta-final__btn-secondary"
            isAuthenticated={isAuthenticated}
          />
        </div>
      </div>
    </section>
  )
}
