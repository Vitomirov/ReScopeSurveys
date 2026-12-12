import logoLgUrl from '@/assets/brand/logo-lg.svg'
import { APP_NAME } from '@/constants/ui/branding'
import { MARKETING_CONTACT, MARKETING_FOOTER } from '../content/marketingContent'
import { BrandTagline } from './BrandTagline'

export function Footer({ onNavHash }) {
  return (
    <footer id={MARKETING_FOOTER.id}>
      <div className="wrap footer-layout">
        <div className="footer-brand">
          <button
            type="button"
            className="footer-logo-btn"
            onClick={() => onNavHash('#top')}
            aria-label={`${APP_NAME} home`}
          >
            <img src={logoLgUrl} alt="" className="footer-logo" draggable={false} />
          </button>
          <BrandTagline variant="footer" />
        </div>
        <div className="footer-meta">
          <p className="fnote">
            {MARKETING_FOOTER.line1}
            {' • '}
            <a href={`mailto:${MARKETING_CONTACT.supportEmail}`}>{MARKETING_CONTACT.supportEmail}</a>
          </p>
          <div className="flinks">
            {MARKETING_FOOTER.links.map(link => (
              <a key={link.label} href={link.href} rel="noopener noreferrer">
                {link.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  )
}