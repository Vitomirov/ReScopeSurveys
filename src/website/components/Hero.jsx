import { MARKETING_HERO } from '../content/marketingContent'
import { Button } from './Button'

export function Hero({ isAuthenticated, onNavHash }) {
  const { canvas } = MARKETING_HERO

  return (
    <section className="hero" id="top">
      <div className="wrap hero__grid">
        <div className="hero__copy">
          <div className="eyebrow">{MARKETING_HERO.eyebrow}</div>
          <h1>{MARKETING_HERO.title}</h1>
          <p className="lede">{MARKETING_HERO.lede}</p>
          <div className="ctas">
            <Button
              ctaId={MARKETING_HERO.primaryCta.ctaId}
              label={MARKETING_HERO.primaryCta.label}
              variant="primary"
              className="btn-dominant"
              isAuthenticated={isAuthenticated}
            />
            <Button
              ctaId={MARKETING_HERO.secondaryCta.ctaId}
              label={MARKETING_HERO.secondaryCta.label}
              variant="ghost"
              isAuthenticated={isAuthenticated}
            />
          </div>
          <p className="fine">{MARKETING_HERO.fine}</p>
          {MARKETING_HERO.jumps?.length ? (
            <nav className="hero-jumps" aria-label="Jump to section">
              <span className="hero-jumps__label">Explore</span>
              <ul>
                {MARKETING_HERO.jumps.map(link => (
                  <li key={link.hash}>
                    <button type="button" onClick={() => onNavHash?.(link.hash)}>
                      {link.label}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </div>
        <div className="product-demo" aria-hidden={false}>
          <div className="canvas">
            <div className="canvas-workflow" aria-label="Screener import status">
              <span className="canvas-workflow__text">{canvas.workflow.text}</span>
              <span className="canvas-workflow__badge">{canvas.workflow.status}</span>
            </div>
            <div className="canvas-top">
              <span className="label">{canvas.label}</span>
              <div className="dots">
                <span />
                <span />
                <span />
              </div>
            </div>
            {canvas.blocks.map(block => (
              <div key={block.qtype} className={`qblock${block.variant === 'excl' ? ' excl' : ''}`}>
                <div className="qtype">{block.qtype}</div>
                <div className="qtext">{block.qtext}</div>
                {block.opts && (
                  <div className="opts">
                    {block.opts.map(opt => (
                      <span key={opt}>{opt}</span>
                    ))}
                  </div>
                )}
                {block.pipeLine && (
                  <div className="pipe-line">
                    {block.pipeLine.from}
                    <div className="pipe-dash" />
                    {block.pipeLine.note}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}