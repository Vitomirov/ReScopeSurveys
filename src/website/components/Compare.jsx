import { MARKETING_COMPARE } from '../content/marketingContent'

function CompareColumn({ title, items, variant }) {
  const mark = variant === 'generic' ? '–' : '✓'

  return (
    <article className={`compare-card compare-card--${variant}`}>
      <h3 className="compare-card__head">{title}</h3>
      <ul>
        {items.map(item => (
          <li key={item}>
            <span className="mark">{mark}</span>
            {item}
          </li>
        ))}
      </ul>
    </article>
  )
}

export function Compare() {
  const { generic, rescope } = MARKETING_COMPARE

  return (
    <section className="split">
      <div className="wrap">
        <div className="section-head">
          <div className="eyebrow">{MARKETING_COMPARE.eyebrow}</div>
          <h2>{MARKETING_COMPARE.title}</h2>
          <p>{MARKETING_COMPARE.subtitle}</p>
        </div>
        <div className="compare">
          <CompareColumn title={generic.title} items={generic.items} variant="generic" />
          <CompareColumn title={rescope.title} items={rescope.items} variant="brand" />
        </div>
      </div>
    </section>
  )
}