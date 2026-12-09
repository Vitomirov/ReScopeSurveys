import { MARKETING_STEPS } from '../content/marketingContent'
import { SectionHead } from './SectionHead'

export function Steps() {
  return (
    <section
      id={MARKETING_STEPS.id}
      className={MARKETING_STEPS.dimBackground ? 'section-dim' : undefined}
    >
      <div className="wrap">
        <SectionHead
          eyebrow={MARKETING_STEPS.eyebrow}
          title={MARKETING_STEPS.title}
          subtitle={MARKETING_STEPS.subtitle}
        />
        <ol className="steps">
          {MARKETING_STEPS.steps.map(step => (
            <li key={step.num} className="step-card">
              <div className="num" aria-hidden>
                {step.num}
              </div>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}