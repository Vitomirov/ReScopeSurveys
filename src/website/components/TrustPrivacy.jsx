import { MARKETING_TRUST } from '../content/marketingContent'

export function TrustPrivacy() {
  return (
    <section className="trust-strip" aria-labelledby="trust-strip-heading">
      <div className="wrap">
        <h2 id="trust-strip-heading" className="visually-hidden">
          Trust and privacy
        </h2>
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