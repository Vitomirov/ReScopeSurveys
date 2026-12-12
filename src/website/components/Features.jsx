import { MARKETING_FEATURES } from '../content/marketingContent'
import { SectionHead } from './SectionHead'

export function Features() {
  return (
    <section id={MARKETING_FEATURES.id} className="section-band">
      <div className="wrap">
        <SectionHead
          eyebrow={MARKETING_FEATURES.eyebrow}
          title={MARKETING_FEATURES.title}
          subtitle={MARKETING_FEATURES.subtitle}
        />
        <div className="feat-grid">
          {MARKETING_FEATURES.items.map(feat => (
            <article
              key={feat.title}
              className={`feat-card${feat.highlight ? ' feat-card--highlight' : ''}`}
            >
              <div className="tag">{feat.tag}</div>
              <h3>{feat.title}</h3>
              <p>{feat.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}