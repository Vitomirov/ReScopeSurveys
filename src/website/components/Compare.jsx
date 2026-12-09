import { MARKETING_COMPARE } from '../content/marketingContent'
import { SectionHead } from './SectionHead'

function CompareColumn({ title, items, variant }) {
  const mark = variant === 'generic' ? '–' : '✓'

  return (
    <article className={`compare-card compare-card--${variant}`}>
      <h3 className="compare-card__head">{title}</h3>
      <ul>
        {items.map(item => (
          <li key={item}>
            <span className="mark" aria-hidden>
              {mark}
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </article>
  )
}

export function Compare() {
  const { generic, rescope, id } = MARKETING_COMPARE

  return (
    <section className="split" id={id}>
      <div className="wrap">
        <SectionHead
          className="section-head--on-dark"
          eyebrow={MARKETING_COMPARE.eyebrow}
          title={MARKETING_COMPARE.title}
          subtitle={MARKETING_COMPARE.subtitle}
        />
        <div className="compare">
          <CompareColumn title={generic.title} items={generic.items} variant="generic" />
          <CompareColumn title={rescope.title} items={rescope.items} variant="brand" />
        </div>
      </div>
    </section>
  )
}