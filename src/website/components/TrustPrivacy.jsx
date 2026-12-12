import { MARKETING_TRUST } from '../content/marketingContent'
import { SectionHead } from './SectionHead'

export function TrustPrivacy() {
  return (
    <section className="trust-strip" aria-labelledby="trust-strip-heading">
      <div className="wrap">
        <SectionHead
          align="center"
          eyebrow={MARKETING_TRUST.eyebrow}
          title={MARKETING_TRUST.title}
          titleId="trust-strip-heading"
          className="section-head--compact"
        />
        <div className="trust-strip__grid">
          {MARKETING_TRUST.items.map(item => (
            <article key={item.title} className="trust-card">
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}